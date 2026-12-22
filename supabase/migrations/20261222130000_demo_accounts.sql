-- Plan slice 31: the demo. "Try the demo" opens a throwaway account for each visitor (a Supabase
-- anonymous user: its own row in auth.users, no email, held apart from real accounts by the same
-- row-level security). This migration adds the clean-up, a cap on new demo accounts, and the
-- rule that a demo account cannot sign a device up for notifications.

-- 1. Clean-up. Deletes demo accounts older than 24 hours; their projects, items and everything
--    else they own go with them through the existing "on delete cascade". It only ever deletes
--    rows where is_anonymous is true, so a real account can never be removed by it.
--    Not reachable through the API (private schema). Returns how many accounts it deleted.
create function private.delete_old_demo_accounts(p_older_than interval default interval '24 hours')
returns integer
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_deleted integer;
begin
  if p_older_than < interval '1 hour' then
    raise exception 'demo accounts are kept at least an hour';
  end if;
  delete from auth.users
   where is_anonymous is true
     and created_at < now() - p_older_than;
  get diagnostics v_deleted = row_count;
  delete from private.demo_starts where at < now() - interval '1 day';
  return v_deleted;
end;
$$;
revoke execute on function private.delete_old_demo_accounts(interval) from public, anon, authenticated, service_role;

-- 2. Cap. At most p_limit (60) new demo accounts an hour for the whole site, so the button
--    cannot be used to fill the database. HQ's server asks before it signs anyone in; a start
--    that is refused is not recorded. One decision at a time, so two quick visitors cannot both
--    take the last place.
create table private.demo_starts (
  id bigint generated always as identity primary key,
  at timestamptz not null default now()
);
create index demo_starts_at_idx on private.demo_starts (at desc);

create function public.allow_demo_start(p_limit integer default 60) returns text
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('demo_start', 0));
  if (select count(*) from private.demo_starts where at > now() - interval '1 hour') >= p_limit then
    return 'busy';
  end if;
  insert into private.demo_starts default values;
  return 'ok';
end;
$$;
revoke execute on function public.allow_demo_start(integer) from public, anon, authenticated;
grant execute on function public.allow_demo_start(integer) to service_role;

-- 3. Notifications. A demo account cannot sign a device up. Two layers: a restrictive
--    row-level-security rule on the table's inserts, and the same refusal inside the function
--    that writes the sign-up (it runs with its owner's rights, which skip row-level security,
--    so the rule alone would not stop it). The signed-in account's own claims are checked, never
--    anything the browser sends along.
create policy "no demo accounts: add" on public.push_subscriptions
  as restrictive
  for insert to authenticated
  with check (coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false) = false);

create or replace function public.register_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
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
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'demo accounts cannot turn on notifications' using errcode = '42501';
  end if;
  -- One browser, one owner: whoever signed in last on it.
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (account_id, endpoint, p256dh, auth)
    values (v_account, p_endpoint, p_p256dh, p_auth);
end;
$$;

-- 4. Schedule: every hour, at 17 minutes past (pg_cron is already enabled by the notifications
--    migration). To turn it off:  select cron.unschedule('hq-demo-cleanup');
select cron.schedule('hq-demo-cleanup', '17 * * * *', 'select private.delete_old_demo_accounts()');
