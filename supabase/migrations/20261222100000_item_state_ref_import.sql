-- Plan slice 26: three additions to items, for the board, pull-request auto-tick and plan import.
-- The table's row-level security and "own rows" policies already cover every column.

-- 1. State: To do, Doing or Done. done_at stays the record of when an item was finished, and a
--    trigger keeps the two in step, so ticking and reopening keep working as before.
alter table public.items
  add column state text not null default 'todo'
  constraint items_state_known check (state in ('todo', 'doing', 'done'));

update public.items set state = 'done' where done_at is not null;

-- 2. A short reference per account (shown as HQ-12), so a pull request can name an item.
--    Numbers count up per account and are never reused.
alter table public.items add column ref_number integer;

with numbered as (
  select id, row_number() over (partition by account_id order by created_at, id) as n
  from public.items
)
update public.items i set ref_number = numbered.n from numbered where numbered.id = i.id;

create table private.item_counters (
  account_id uuid primary key references auth.users (id) on delete cascade,
  last_number integer not null
);

insert into private.item_counters (account_id, last_number)
  select account_id, max(ref_number) from public.items group by account_id;

alter table public.items alter column ref_number set not null;
create unique index items_account_ref_unique on public.items (account_id, ref_number);

-- 3. Import key: a hash of where a plan line was imported to and its text. One per account, so
--    importing the same plan again adds nothing. Empty for items that were not imported.
alter table public.items
  add column import_key text
  constraint items_import_key_shape check (import_key ~ '^[0-9a-f]{64}$');
create unique index items_account_import_key_unique on public.items (account_id, import_key);

-- Runs before every add and change.
-- Add: takes the account's next number (whatever the browser sent), and fills in the done time
--   or the state when only one of them says done.
-- Change: keeps the number, and when the state or the done time changed, moves the other one to
--   match. If both changed, the state wins. Reopening by clearing the done time means To do.
-- It needs security definer to reach the private counter table; it touches nothing but the
-- counter row of the item's own account.
create function public.items_keep_in_step() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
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

create trigger items_keep_in_step
  before insert or update on public.items
  for each row execute function public.items_keep_in_step();

-- The database refuses a row where the two disagree, whatever wrote it.
alter table public.items
  add constraint items_state_matches_done check ((state = 'done') = (done_at is not null));

create index items_account_state_idx on public.items (account_id, state);
