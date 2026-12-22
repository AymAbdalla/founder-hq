-- Slices 26 and 31, after review. Two small tightenings.

-- 1. Adding an item for another account. The step that hands out an item's reference number
--    runs before row-level security looks at the row, so an add that named somebody else's
--    account failed in two different ways: one way for a real account, another for an id that
--    belongs to nobody. That let a signed-in account test whether an id is a real account. Now
--    both are refused the same way, before the counter is touched. HQ's own server (no signed-in
--    account) is not affected.
create or replace function public.items_keep_in_step() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if (select auth.uid()) is not null and new.account_id is distinct from (select auth.uid()) then
      raise exception 'new row violates row-level security policy for table "items"' using errcode = '42501';
    end if;
    insert into private.item_counters as c (account_id, last_number)
      values (new.account_id, 1)
      on conflict (account_id) do update set last_number = c.last_number + 1
      returning c.last_number into new.ref_number;
    if new.done_at is not null then
      new.state := 'done';
    elsif new.state = 'done' then
      new.done_at := now();
    end if;
    return new;
  end if;

  new.ref_number := old.ref_number;
  if new.state is distinct from old.state then
    if new.state = 'done' then
      new.done_at := coalesce(new.done_at, now());
    else
      new.done_at := null;
    end if;
  elsif new.done_at is distinct from old.done_at then
    new.state := case when new.done_at is null then 'todo' else 'done' end;
  end if;
  return new;
end;
$$;

revoke execute on function public.items_keep_in_step() from public, anon, authenticated;

-- 2. How much a demo account can hold. The hourly cap on demo starts only counts the button:
--    an anonymous account can also be made straight through the sign-in service, so the cap
--    alone does not stop the database being filled. A demo account is therefore limited to 300
--    items and 20 projects (the sample is 25 and 3). Checked once per statement, after the rows
--    are in, so one big add cannot slip past. Real accounts are not limited here.
create function public.demo_row_limit() returns trigger
  language plpgsql
  set search_path = ''
as $$
declare
  v_limit integer := tg_argv[0]::integer;
  v_count integer;
begin
  if coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false then
    return null;
  end if;
  execute format('select count(*) from %I.%I where account_id = $1', tg_table_schema, tg_table_name)
    into v_count using (select auth.uid());
  if v_count > v_limit then
    raise exception 'a demo account holds at most % rows here', v_limit using errcode = 'P0001';
  end if;
  return null;
end;
$$;

revoke execute on function public.demo_row_limit() from public, anon, authenticated;

create trigger items_demo_row_limit
  after insert on public.items
  for each statement execute function public.demo_row_limit('300');

create trigger projects_demo_row_limit
  after insert on public.projects
  for each statement execute function public.demo_row_limit('20');
