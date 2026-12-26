-- Plan slice 39a (docs/plans/agent-connection-and-assign.md): the agent connection.
-- An AI tool reaches HQ with a connection key that HQ makes. The key is a random string and
-- means nothing to Supabase: it is not a sign-in token. HQ's server hashes it, finds the
-- connection here, and calls functions that only the server can run. The account and the level
-- always come from these tables, never from the tool.

-- A connection. The account can list its own; every change goes through the functions below.
create table public.agent_connections (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 80 and label !~ '[[:cntrl:]]'),
  agent text not null check (agent in ('claude', 'codex', 'other')),
  level text not null default 'add' check (level in ('read', 'add', 'work')),
  can_tick boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_used_at timestamptz,
  calls_day date,
  calls_count integer not null default 0,
  revoked_at timestamptz
);
create index agent_connections_account_idx on public.agent_connections (account_id);

alter table public.agent_connections enable row level security;
revoke all on public.agent_connections from anon, public, authenticated;
grant select on public.agent_connections to authenticated;
create policy "own rows: read" on public.agent_connections
  for select to authenticated using (account_id = (select auth.uid()));

-- The keys, as SHA-256 hashes only. In the private schema: nobody signed in can reach it
-- through the API, and a copy of this table gives nobody a working key.
create table private.agent_connection_keys (
  connection_id uuid primary key references public.agent_connections (id) on delete cascade,
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$')
);
revoke all on private.agent_connection_keys from public, anon, authenticated;

-- One row per call, for the per-minute limits. Rows older than an hour are removed.
create table private.agent_calls (
  id bigint generated always as identity primary key,
  connection_id uuid not null references public.agent_connections (id) on delete cascade,
  is_change boolean not null,
  at timestamptz not null default now()
);
create index agent_calls_lookup on private.agent_calls (connection_id, at desc);
revoke all on private.agent_calls from public, anon, authenticated;

-- Wrong keys, by a hash of where they came from, so guessing gets slow. Removed after an hour.
create table private.agent_misses (
  id bigint generated always as identity primary key,
  subject text not null,
  at timestamptz not null default now()
);
create index agent_misses_lookup on private.agent_misses (subject, at desc);
revoke all on private.agent_misses from public, anon, authenticated;

-- Did this very sign-in begin in the last ten minutes? Making a key, replacing one and raising
-- a level each need it, so an open or copied sign-in cannot hand itself a key. HQ's pages ask
-- for the password or an emailed code first, and either one is such a sign-in.
create function private.fresh_sign_in() returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions s
    where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and s.user_id = (select auth.uid())
      and s.created_at > now() - interval '10 minutes'
  );
$$;
revoke execute on function private.fresh_sign_in() from public, anon, authenticated;

create function private.agent_level_rank(p_level text) returns integer
  language sql
  immutable
  set search_path = ''
as $$
  select case p_level when 'read' then 1 when 'add' then 2 when 'work' then 3 else 0 end;
$$;
revoke execute on function private.agent_level_rank(text) from public, anon, authenticated;

create function private.new_agent_key() returns text
  language sql
  volatile
  set search_path = ''
as $$
  select 'hq_' || encode(extensions.gen_random_bytes(32), 'hex');
$$;
revoke execute on function private.new_agent_key() from public, anon, authenticated;

-- Makes a connection for the signed-in account and returns its id and key, the only time the
-- key exists outside the tool. At most 5 live connections; not for demo accounts; needs a
-- fresh sign-in. The key ends by itself after 90 days.
create function public.create_agent_connection(p_label text, p_agent text, p_level text, p_can_tick boolean)
returns table (id uuid, key text)
  language plpgsql
  security definer
  set search_path = ''
as $$
#variable_conflict use_column
declare
  v_account uuid := auth.uid();
  v_label text := btrim(coalesce(p_label, ''));
  v_id uuid;
  v_key text := private.new_agent_key();
begin
  if v_account is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'not for demo accounts' using errcode = '42501';
  end if;
  if not private.fresh_sign_in() then
    raise exception 'needs_proof' using errcode = 'P0001';
  end if;
  if char_length(v_label) not between 1 and 80 or v_label ~ '[[:cntrl:]]' then
    raise exception 'bad_label' using errcode = 'P0001';
  end if;
  if p_agent is null or p_agent not in ('claude', 'codex', 'other')
     or p_level is null or p_level not in ('read', 'add', 'work') then
    raise exception 'bad_choice' using errcode = 'P0001';
  end if;
  -- One decision at a time per account, so two quick taps can't pass the limit together.
  perform pg_advisory_xact_lock(hashtextextended('agent_connection:' || v_account::text, 0));
  if (select count(*) from public.agent_connections c where c.account_id = v_account and c.revoked_at is null) >= 5 then
    raise exception 'too_many' using errcode = 'P0001';
  end if;
  insert into public.agent_connections (account_id, label, agent, level, can_tick, expires_at)
    values (v_account, v_label, p_agent, p_level, coalesce(p_can_tick, false), now() + interval '90 days')
    returning agent_connections.id into v_id;
  insert into private.agent_connection_keys (connection_id, key_hash)
    values (v_id, encode(extensions.digest(v_key, 'sha256'), 'hex'));
  return query select v_id, v_key;
end;
$$;
revoke execute on function public.create_agent_connection(text, text, text, boolean) from public, anon;
grant execute on function public.create_agent_connection(text, text, text, boolean) to authenticated;

-- A new key for one of the account's live connections. The old key stops working in the same
-- step, and the 90 days start again. Needs a fresh sign-in.
create function public.replace_agent_key(p_id uuid) returns text
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_account uuid := auth.uid();
  v_key text := private.new_agent_key();
begin
  if v_account is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if not private.fresh_sign_in() then
    raise exception 'needs_proof' using errcode = 'P0001';
  end if;
  update public.agent_connections c set expires_at = now() + interval '90 days'
   where c.id = p_id and c.account_id = v_account and c.revoked_at is null;
  if not found then
    raise exception 'unknown_connection' using errcode = 'P0001';
  end if;
  insert into private.agent_connection_keys (connection_id, key_hash)
    values (p_id, encode(extensions.digest(v_key, 'sha256'), 'hex'))
    on conflict (connection_id) do update set key_hash = excluded.key_hash;
  return v_key;
end;
$$;
revoke execute on function public.replace_agent_key(uuid) from public, anon;
grant execute on function public.replace_agent_key(uuid) to authenticated;

-- Disconnects one of the account's connections: marks it and throws its key away, so the very
-- next request with that key is refused. The row stays, so earlier changes keep their name.
create function public.disconnect_agent(p_id uuid) returns boolean
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_account uuid := auth.uid();
begin
  if v_account is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  update public.agent_connections c set revoked_at = now()
   where c.id = p_id and c.account_id = v_account and c.revoked_at is null;
  if not found then
    return false;
  end if;
  delete from private.agent_connection_keys k where k.connection_id = p_id;
  return true;
end;
$$;
revoke execute on function public.disconnect_agent(uuid) from public, anon;
grant execute on function public.disconnect_agent(uuid) to authenticated;

-- Changes what one of the account's connections may do. Lowering is immediate. Raising the
-- level, or switching "can tick done" on, needs a fresh sign-in.
create function public.set_agent_level(p_id uuid, p_level text, p_can_tick boolean) returns boolean
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_account uuid := auth.uid();
  v_old public.agent_connections%rowtype;
begin
  if v_account is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_level is null or p_level not in ('read', 'add', 'work') or p_can_tick is null then
    raise exception 'bad_choice' using errcode = 'P0001';
  end if;
  select * into v_old from public.agent_connections c
   where c.id = p_id and c.account_id = v_account and c.revoked_at is null for update;
  if not found then
    return false;
  end if;
  if (private.agent_level_rank(p_level) > private.agent_level_rank(v_old.level) or (p_can_tick and not v_old.can_tick))
     and not private.fresh_sign_in() then
    raise exception 'needs_proof' using errcode = 'P0001';
  end if;
  update public.agent_connections c set level = p_level, can_tick = p_can_tick
   where c.id = p_id and c.account_id = v_account;
  return true;
end;
$$;
revoke execute on function public.set_agent_level(uuid, text, boolean) from public, anon;
grant execute on function public.set_agent_level(uuid, text, boolean) to authenticated;

-- For HQ's server only. Finds the live connection a key's hash belongs to. p_from is a hash of
-- where the request came from: after 20 wrong keys from one place in a minute, that place
-- waits. Answers 'ok' with the connection, 'no', or 'wait'.
create function public.agent_connect(p_key_hash text, p_from text)
returns table (outcome text, connection_id uuid, account_id uuid, label text, agent text, level text, can_tick boolean)
  language plpgsql
  security definer
  set search_path = ''
as $$
#variable_conflict use_column
declare
  v_from text := left(coalesce(p_from, 'unknown'), 64);
  v_row public.agent_connections%rowtype;
begin
  if (select count(*) from private.agent_misses m where m.subject = v_from and m.at > now() - interval '1 minute') >= 20 then
    return query select 'wait'::text, null::uuid, null::uuid, null::text, null::text, null::text, null::boolean;
    return;
  end if;
  select c.* into v_row
    from private.agent_connection_keys k
    join public.agent_connections c on c.id = k.connection_id
   where k.key_hash = p_key_hash and c.revoked_at is null and c.expires_at > now();
  if not found then
    delete from private.agent_misses m where m.at < now() - interval '1 hour';
    insert into private.agent_misses (subject) values (v_from);
    return query select 'no'::text, null::uuid, null::uuid, null::text, null::text, null::text, null::boolean;
    return;
  end if;
  return query select 'ok'::text, v_row.id, v_row.account_id, v_row.label, v_row.agent, v_row.level, v_row.can_tick;
end;
$$;
revoke execute on function public.agent_connect(text, text) from public, anon, authenticated;
grant execute on function public.agent_connect(text, text) to service_role;

-- The gate every tool passes first. Looks the connection up again (so a disconnect between two
-- calls counts), checks the level HQ recorded, applies the limits (20 changes and 120 reads a
-- minute), notes the use, and returns the account the tool works for. Refusals are raised:
-- 'not_connected', 'level_too_low', 'slow_down'.
create function private.agent_gate(p_connection uuid, p_need text, p_is_change boolean) returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_row public.agent_connections%rowtype;
  v_recent integer;
begin
  select * into v_row from public.agent_connections c
   where c.id = p_connection and c.revoked_at is null and c.expires_at > now() for update;
  if not found then
    raise exception 'not_connected' using errcode = 'P0001';
  end if;
  if private.agent_level_rank(v_row.level) < private.agent_level_rank(p_need) then
    raise exception 'level_too_low' using errcode = 'P0001';
  end if;
  select count(*) into v_recent from private.agent_calls a
   where a.connection_id = p_connection and a.is_change = p_is_change and a.at > now() - interval '1 minute';
  if (p_is_change and v_recent >= 20) or (not p_is_change and v_recent >= 120) then
    raise exception 'slow_down' using errcode = 'P0001';
  end if;
  delete from private.agent_calls a where a.connection_id = p_connection and a.at < now() - interval '1 hour';
  insert into private.agent_calls (connection_id, is_change) values (p_connection, p_is_change);
  update public.agent_connections c
     set last_used_at = now(),
         calls_count = case when c.calls_day = current_date then c.calls_count + 1 else 1 end,
         calls_day = current_date
   where c.id = p_connection;
  return v_row.account_id;
end;
$$;
revoke execute on function private.agent_gate(uuid, text, boolean) from public, anon, authenticated;

-- Tool: the account's projects, with how many open tasks each has.
create function public.agent_list_projects(p_connection uuid)
returns table (id uuid, name text, status text, open_tasks bigint)
  language plpgsql
  security definer
  set search_path = ''
as $$
#variable_conflict use_column
declare
  v_account uuid := private.agent_gate(p_connection, 'read', false);
begin
  return query
    select p.id, p.name, p.status,
           (select count(*) from public.items i where i.account_id = v_account and i.project_id = p.id and i.done_at is null)
      from public.projects p
     where p.account_id = v_account
     order by lower(p.name)
     limit 200;
end;
$$;
revoke execute on function public.agent_list_projects(uuid) from public, anon, authenticated;
grant execute on function public.agent_list_projects(uuid) to service_role;
