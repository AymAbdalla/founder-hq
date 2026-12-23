-- Slice 35: Daily. Challenges with daily must-dos that are ticked off, pauses, and standing
-- rules. Additive only: five new tables, no change to any existing table or row.
--
-- The day number of a challenge is never stored. It is worked out by the app from the start
-- date, the must-dos, the ticks and the pauses. Which days may still be ticked (today and
-- yesterday in the challenge's own time zone) is enforced by HQ's server, not here, because the
-- demo sample has to write a made-up history.

-- A challenge: a name, a length, a start date, and the time zone its days turn over in.
-- tracked_from is the later of the start date and the day the challenge was added.
create table public.daily_challenges (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  length_days integer not null check (length_days between 1 and 365),
  start_date date not null,
  tracked_from date not null,
  time_zone text not null check (char_length(time_zone) between 1 and 64),
  ended_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint daily_challenges_tracked_from_after_start check (tracked_from >= start_date)
);

create index daily_challenges_account_id_idx on public.daily_challenges (account_id);

create trigger daily_challenges_set_updated_at
  before update on public.daily_challenges
  for each row execute function public.set_updated_at();

alter table public.daily_challenges enable row level security;
revoke all on public.daily_challenges from anon, public;
grant select, insert, update, delete on public.daily_challenges to authenticated;

create policy "own rows: read" on public.daily_challenges
  for select to authenticated using (account_id = (select auth.uid()));
create policy "own rows: add" on public.daily_challenges
  for insert to authenticated with check (account_id = (select auth.uid()));
create policy "own rows: change" on public.daily_challenges
  for update to authenticated
  using (account_id = (select auth.uid()))
  with check (account_id = (select auth.uid()));
create policy "own rows: delete" on public.daily_challenges
  for delete to authenticated using (account_id = (select auth.uid()));

-- A must-do of a challenge. removed_on keeps past days judged by what was required then.
create table public.daily_must_dos (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  challenge_id uuid not null references public.daily_challenges (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  area text check (area in ('work', 'fitness', 'character', 'lifestyle')),
  link text check (char_length(link) <= 500 and link ~ '^https?://'),
  position integer not null default 0,
  added_on date not null,
  removed_on date,
  created_at timestamptz not null default now(),
  constraint daily_must_dos_removed_after_added check (removed_on is null or removed_on >= added_on)
);

create index daily_must_dos_account_id_idx on public.daily_must_dos (account_id);
create index daily_must_dos_challenge_id_idx on public.daily_must_dos (challenge_id);

alter table public.daily_must_dos enable row level security;
revoke all on public.daily_must_dos from anon, public;
grant select, insert, update, delete on public.daily_must_dos to authenticated;

create policy "own rows: read" on public.daily_must_dos
  for select to authenticated using (account_id = (select auth.uid()));
-- The challenge must be one the account can see, so a must-do can never point at another
-- account's challenge.
create policy "own rows: add" on public.daily_must_dos
  for insert to authenticated
  with check (
    account_id = (select auth.uid())
    and exists (select 1 from public.daily_challenges c where c.id = challenge_id)
  );
create policy "own rows: change" on public.daily_must_dos
  for update to authenticated
  using (account_id = (select auth.uid()))
  with check (
    account_id = (select auth.uid())
    and exists (select 1 from public.daily_challenges c where c.id = challenge_id)
  );
create policy "own rows: delete" on public.daily_must_dos
  for delete to authenticated using (account_id = (select auth.uid()));

-- One tick: this must-do was done on this day. Added and removed, never edited.
create table public.daily_ticks (
  must_do_id uuid not null references public.daily_must_dos (id) on delete cascade,
  day date not null,
  account_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (must_do_id, day)
);

create index daily_ticks_account_id_idx on public.daily_ticks (account_id);

alter table public.daily_ticks enable row level security;
revoke all on public.daily_ticks from anon, public;
grant select, insert, delete on public.daily_ticks to authenticated;

create policy "own rows: read" on public.daily_ticks
  for select to authenticated using (account_id = (select auth.uid()));
create policy "own rows: add" on public.daily_ticks
  for insert to authenticated
  with check (
    account_id = (select auth.uid())
    and exists (select 1 from public.daily_must_dos m where m.id = must_do_id)
  );
create policy "own rows: delete" on public.daily_ticks
  for delete to authenticated using (account_id = (select auth.uid()));

-- A pause for real illness or injury. Paused days neither count nor reset. end_day is empty
-- while the pause is still going.
create table public.daily_pauses (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  challenge_id uuid not null references public.daily_challenges (id) on delete cascade,
  start_day date not null,
  end_day date,
  reason text not null check (reason in ('illness', 'injury', 'other')),
  created_at timestamptz not null default now(),
  constraint daily_pauses_end_after_start check (end_day is null or end_day >= start_day)
);

create index daily_pauses_account_id_idx on public.daily_pauses (account_id);
create index daily_pauses_challenge_id_idx on public.daily_pauses (challenge_id);

alter table public.daily_pauses enable row level security;
revoke all on public.daily_pauses from anon, public;
grant select, insert, update, delete on public.daily_pauses to authenticated;

create policy "own rows: read" on public.daily_pauses
  for select to authenticated using (account_id = (select auth.uid()));
create policy "own rows: add" on public.daily_pauses
  for insert to authenticated
  with check (
    account_id = (select auth.uid())
    and exists (select 1 from public.daily_challenges c where c.id = challenge_id)
  );
create policy "own rows: change" on public.daily_pauses
  for update to authenticated
  using (account_id = (select auth.uid()))
  with check (
    account_id = (select auth.uid())
    and exists (select 1 from public.daily_challenges c where c.id = challenge_id)
  );
create policy "own rows: delete" on public.daily_pauses
  for delete to authenticated using (account_id = (select auth.uid()));

-- A standing rule the person lives by. Not ticked daily.
create table public.daily_rules (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  area text not null check (area in ('work', 'fitness', 'character', 'lifestyle')),
  body text not null check (char_length(btrim(body)) between 1 and 200),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index daily_rules_account_id_idx on public.daily_rules (account_id);

create trigger daily_rules_set_updated_at
  before update on public.daily_rules
  for each row execute function public.set_updated_at();

alter table public.daily_rules enable row level security;
revoke all on public.daily_rules from anon, public;
grant select, insert, update, delete on public.daily_rules to authenticated;

create policy "own rows: read" on public.daily_rules
  for select to authenticated using (account_id = (select auth.uid()));
create policy "own rows: add" on public.daily_rules
  for insert to authenticated with check (account_id = (select auth.uid()));
create policy "own rows: change" on public.daily_rules
  for update to authenticated
  using (account_id = (select auth.uid()))
  with check (account_id = (select auth.uid()));
create policy "own rows: delete" on public.daily_rules
  for delete to authenticated using (account_id = (select auth.uid()));

-- A demo account can only hold a small amount here, like items and projects (the sample is
-- one challenge, four must-dos, a handful of ticks and a few rules). Real accounts are not limited.
create trigger daily_challenges_demo_row_limit
  after insert on public.daily_challenges
  for each statement execute function public.demo_row_limit('10');
create trigger daily_must_dos_demo_row_limit
  after insert on public.daily_must_dos
  for each statement execute function public.demo_row_limit('100');
create trigger daily_ticks_demo_row_limit
  after insert on public.daily_ticks
  for each statement execute function public.demo_row_limit('5000');
create trigger daily_pauses_demo_row_limit
  after insert on public.daily_pauses
  for each statement execute function public.demo_row_limit('100');
create trigger daily_rules_demo_row_limit
  after insert on public.daily_rules
  for each statement execute function public.demo_row_limit('100');
