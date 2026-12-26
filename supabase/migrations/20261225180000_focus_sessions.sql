-- Focus log (plan docs/plans/focus-timer.md, slice 67): one row per round of focus the timer
-- finished or was stopped in. The browser chooses the row's id when the round starts, so the
-- same round sent twice (two tabs, a retry after a lost connection) is stored once.
-- A row is a record of time already spent: it is added and read, never changed or deleted
-- through the app. If its task is later deleted, the row stays without the task.
create table public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id uuid references public.items (id) on delete set null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  -- The focus length that was chosen, and the minutes of focus that were done.
  planned_minutes integer not null check (planned_minutes between 5 and 120),
  focus_minutes integer not null check (focus_minutes between 1 and 600),
  -- How the round ended: a break was taken, it was stopped, or the pop-up went unanswered.
  ended text not null check (ended in ('break', 'stopped', 'no_answer')),
  created_at timestamptz not null default now(),
  check (ended_at > started_at)
);

create index focus_sessions_account_id_ended_at_idx on public.focus_sessions (account_id, ended_at desc);
create index focus_sessions_item_id_idx on public.focus_sessions (item_id);

alter table public.focus_sessions enable row level security;
revoke all on public.focus_sessions from anon, public, authenticated;
grant select, insert on public.focus_sessions to authenticated;

-- Own rows only, like every other account table. A round can only name a task the same
-- account can see: the items table's own rules apply inside the check.
create policy "own rows: read" on public.focus_sessions
  for select to authenticated using (account_id = (select auth.uid()));
create policy "own rows: add" on public.focus_sessions
  for insert to authenticated
  with check (
    account_id = (select auth.uid())
    and (item_id is null or exists (select 1 from public.items i where i.id = item_id and i.account_id = (select auth.uid())))
  );

-- A demo account can only hold a small amount here, like its other tables.
create trigger focus_sessions_demo_row_limit
  after insert on public.focus_sessions
  for each statement execute function public.demo_row_limit('200');
