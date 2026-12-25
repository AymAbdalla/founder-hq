-- Scratch pad (spec P74, plan slice 47): quick notes that are not items yet.
-- A note is plain text of up to 2,000 characters. When it is made into an item, the note stays
-- and remembers which item it became; if that item is later deleted, the mark is cleared.
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  item_id uuid references public.items (id) on delete set null,
  created_at timestamptz not null default now()
);

create index notes_account_id_created_at_idx on public.notes (account_id, created_at desc);
create index notes_item_id_idx on public.notes (item_id);

alter table public.notes enable row level security;
revoke all on public.notes from anon, public;
grant select, insert, update, delete on public.notes to authenticated;

-- Own rows only, like every other account table. A note can only be marked with an item the
-- same account can see: the items table's own rules apply inside the check.
create policy "own rows: read" on public.notes
  for select to authenticated using (account_id = (select auth.uid()));
create policy "own rows: add" on public.notes
  for insert to authenticated
  with check (
    account_id = (select auth.uid())
    and (item_id is null or exists (select 1 from public.items i where i.id = item_id and i.account_id = (select auth.uid())))
  );
create policy "own rows: change" on public.notes
  for update to authenticated
  using (account_id = (select auth.uid()))
  with check (
    account_id = (select auth.uid())
    and (item_id is null or exists (select 1 from public.items i where i.id = item_id and i.account_id = (select auth.uid())))
  );
create policy "own rows: delete" on public.notes
  for delete to authenticated using (account_id = (select auth.uid()));

-- A demo account can only hold a small amount here, like its other tables.
create trigger notes_demo_row_limit
  after insert on public.notes
  for each statement execute function public.demo_row_limit('200');
