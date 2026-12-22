-- Plan slice 30: ticking items when a GitHub pull request merges.
-- There is no GitHub App yet, so each account makes its own webhook in HQ: HQ makes an id and a
-- random secret, and the person adds a webhook on their repository by hand. The secret proves
-- that a delivery belongs to that account. Each delivery is logged, and a delivery id can be
-- used once per webhook, so a replay does nothing.

-- A webhook. The account can list it and delete it; the secret is NOT in this table.
create table public.github_hooks (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 80 and label !~ '[[:cntrl:]]'),
  created_at timestamptz not null default now(),
  last_delivery_at timestamptz
);
create index github_hooks_account_idx on public.github_hooks (account_id);

alter table public.github_hooks enable row level security;
revoke all on public.github_hooks from anon, public, authenticated;
grant select, delete on public.github_hooks to authenticated;
create policy "own rows: read" on public.github_hooks
  for select to authenticated using (account_id = (select auth.uid()));
create policy "own rows: delete" on public.github_hooks
  for delete to authenticated using (account_id = (select auth.uid()));
-- Demo (anonymous) accounts can never add one, even if an insert right were granted later.
create policy "no demo accounts" on public.github_hooks
  as restrictive for insert to authenticated
  with check (coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false) = false);

-- The secrets. In the private schema: nobody signed in can reach it through the API.
create table private.github_hook_secrets (
  hook_id uuid primary key references public.github_hooks (id) on delete cascade,
  secret text not null check (char_length(secret) >= 32)
);
revoke all on private.github_hook_secrets from public, anon, authenticated;

-- Adds a webhook for the signed-in account and returns its id and secret, the only time the
-- secret leaves the database for the account. At most 10 per account; not for demo accounts.
create function public.create_github_hook(p_label text) returns table (id uuid, secret text)
  language plpgsql
  security definer
  set search_path = ''
as $$
#variable_conflict use_column
declare
  v_account uuid := auth.uid();
  v_label text := btrim(coalesce(p_label, ''));
  v_id uuid;
  v_secret text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if v_account is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'not for demo accounts' using errcode = '42501';
  end if;
  if char_length(v_label) not between 1 and 80 or v_label ~ '[[:cntrl:]]' then
    raise exception 'bad_label' using errcode = 'P0001';
  end if;
  -- One decision at a time per account, so two quick taps can't pass the limit together.
  perform pg_advisory_xact_lock(hashtextextended('github_hook:' || v_account::text, 0));
  if (select count(*) from public.github_hooks h where h.account_id = v_account) >= 10 then
    raise exception 'too_many' using errcode = 'P0001';
  end if;
  insert into public.github_hooks (account_id, label) values (v_account, v_label) returning github_hooks.id into v_id;
  insert into private.github_hook_secrets (hook_id, secret) values (v_id, v_secret);
  return query select v_id, v_secret;
end;
$$;
revoke execute on function public.create_github_hook(text) from public, anon;
grant execute on function public.create_github_hook(text) to authenticated;

-- The delivery log: what each pull request did. An account can read its own rows. Nothing but
-- HQ's server (through record_github_delivery) can write.
create table public.github_deliveries (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users (id) on delete cascade,
  hook_id uuid not null references public.github_hooks (id) on delete cascade,
  delivery_id text not null check (char_length(delivery_id) between 1 and 100),
  event text not null check (char_length(event) <= 50),
  action text check (char_length(action) <= 50),
  repository text check (char_length(repository) <= 140),
  pr_number integer,
  pr_title text check (char_length(pr_title) <= 300),
  outcome text not null check (outcome in ('ticked', 'already_done', 'no_match', 'ambiguous', 'ignored')),
  matched_item_id uuid references public.items (id) on delete set null,
  matched_count integer not null default 0,
  received_at timestamptz not null default now(),
  -- A delivery id is used once per webhook: a replay is refused here, not by a read first.
  constraint github_deliveries_once unique (hook_id, delivery_id)
);
create index github_deliveries_account_received_idx on public.github_deliveries (account_id, received_at desc);

alter table public.github_deliveries enable row level security;
revoke all on public.github_deliveries from anon, public, authenticated;
grant select on public.github_deliveries to authenticated;
create policy "own rows: read" on public.github_deliveries
  for select to authenticated using (account_id = (select auth.uid()));

-- For HQ's server only. Finds a webhook by the id in its address, before anyone is known, and
-- returns the account and the secret to check the signature with.
create function public.github_hook_for_delivery(p_hook_id uuid) returns table (account_id uuid, secret text)
  language sql
  security definer
  set search_path = ''
as $$
  select h.account_id, s.secret
    from public.github_hooks h
    join private.github_hook_secrets s on s.hook_id = h.id
   where h.id = p_hook_id;
$$;
revoke execute on function public.github_hook_for_delivery(uuid) from public, anon, authenticated;
grant execute on function public.github_hook_for_delivery(uuid) to service_role;

-- For HQ's server only. The items of one account that a pull request could mean: those whose
-- reference number is named, and the open ones whose title equals p_title (already lower-cased
-- and with whitespace collapsed by the caller; the same steps are applied here to the items).
create function public.github_match_candidates(p_account uuid, p_refs integer[], p_title text)
returns table (id uuid, ref_number integer, title text, done boolean, archived boolean)
  language sql
  security definer
  set search_path = ''
as $$
  select i.id, i.ref_number, i.title, i.done_at is not null, coalesce(p.status = 'archived', false)
    from public.items i
    left join public.projects p on p.id = i.project_id
   where i.account_id = p_account
     and (
       i.ref_number = any (coalesce(p_refs, '{}'))
       or (coalesce(p_title, '') <> '' and i.done_at is null
           and btrim(regexp_replace(lower(i.title), '[ \t\r\n\f\v]+', ' ', 'g'), ' ') = p_title)
     )
   order by i.ref_number
   limit 100;
$$;
revoke execute on function public.github_match_candidates(uuid, integer[], text) from public, anon, authenticated;
grant execute on function public.github_match_candidates(uuid, integer[], text) to service_role;

-- For HQ's server only. In one step: stores the delivery (a repeat of the same delivery id for
-- the webhook does nothing and answers 'duplicate'), ticks the named items that are still open
-- and not in an archived project, fixes the outcome to what really happened, notes the time on
-- the webhook, and keeps only the newest 500 deliveries of the account. Every statement names
-- the account. Returns the outcome stored.
create function public.record_github_delivery(
  p_account uuid, p_hook uuid, p_delivery text, p_event text, p_action text, p_repo text,
  p_number integer, p_title text, p_outcome text, p_item_ids uuid[]
) returns text
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_row uuid;
  v_outcome text := p_outcome;
  v_ticked uuid[];
  v_first uuid;
begin
  if not exists (select 1 from public.github_hooks h where h.id = p_hook and h.account_id = p_account) then
    raise exception 'unknown webhook' using errcode = '42501';
  end if;

  insert into public.github_deliveries (account_id, hook_id, delivery_id, event, action, repository, pr_number, pr_title, outcome)
    values (p_account, p_hook, p_delivery, left(p_event, 50), left(p_action, 50), left(p_repo, 140), p_number, left(p_title, 300), p_outcome)
    on conflict on constraint github_deliveries_once do nothing
    returning id into v_row;
  if v_row is null then
    return 'duplicate';
  end if;

  if p_outcome = 'ticked' then
    with ticked as (
      update public.items i
         set done_at = now()
       where i.account_id = p_account
         and i.id = any ((coalesce(p_item_ids, '{}'))[1:20])
         and i.done_at is null
         and not exists (select 1 from public.projects pr where pr.id = i.project_id and pr.status = 'archived')
      returning i.id
    )
    select coalesce(array_agg(t.id), '{}') into v_ticked from ticked t;
    if cardinality(v_ticked) = 0 then
      v_outcome := 'already_done';
    else
      select u.id into v_first from unnest(p_item_ids) with ordinality u (id, n) where u.id = any (v_ticked) order by u.n limit 1;
    end if;
    update public.github_deliveries d
       set outcome = v_outcome, matched_item_id = v_first, matched_count = coalesce(cardinality(v_ticked), 0)
     where d.id = v_row and d.account_id = p_account;
  end if;

  update public.github_hooks h set last_delivery_at = now() where h.id = p_hook and h.account_id = p_account;

  delete from public.github_deliveries d
   where d.account_id = p_account
     and d.id in (select k.id from public.github_deliveries k where k.account_id = p_account order by k.received_at desc, k.id desc offset 500);

  return v_outcome;
end;
$$;
revoke execute on function public.record_github_delivery(uuid, uuid, text, text, text, text, integer, text, text, uuid[]) from public, anon, authenticated;
grant execute on function public.record_github_delivery(uuid, uuid, text, text, text, text, integer, text, text, uuid[]) to service_role;
