-- The always-there scratch pad (plan slice 60). A note gains an optional title, an optional
-- project, an optional type (idea, note or later), a pin, and the time its words were last
-- edited. It can now hold 10,000 characters, and a title alone is enough to be a note.
alter table public.notes
  add column title text check (char_length(btrim(title)) between 1 and 120),
  add column project_id uuid references public.projects (id) on delete set null,
  add column kind text check (kind in ('idea', 'note', 'later')),
  add column pinned boolean not null default false,
  add column updated_at timestamptz not null default now();

-- Notes that already exist were last edited when they were written.
update public.notes set updated_at = created_at;

alter table public.notes drop constraint notes_body_check;
alter table public.notes
  add constraint notes_body_check check (char_length(body) <= 10000 and (btrim(body) <> '' or title is not null));

create index notes_account_id_updated_at_idx on public.notes (account_id, updated_at desc);
create index notes_project_id_idx on public.notes (project_id);

-- The edited time moves only when the title or the words change. Pinning, tagging, and being
-- made into a task leave it alone, and a caller cannot set it.
create function public.notes_touch() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.updated_at = new.created_at;
  elsif (new.title, new.body) is distinct from (old.title, old.body) then
    new.updated_at = now();
  else
    new.updated_at = old.updated_at;
  end if;
  return new;
end;
$$;
revoke all on function public.notes_touch() from public, anon, authenticated;

create trigger notes_touch
  before insert or update on public.notes
  for each row execute function public.notes_touch();

-- A note can only be tagged with a project the same account owns, like the item mark: the
-- projects table's own rules apply inside the check.
alter policy "own rows: add" on public.notes
  with check (
    account_id = (select auth.uid())
    and (item_id is null or exists (select 1 from public.items i where i.id = item_id and i.account_id = (select auth.uid())))
    and (project_id is null or exists (select 1 from public.projects p where p.id = project_id and p.account_id = (select auth.uid())))
  );
alter policy "own rows: change" on public.notes
  with check (
    account_id = (select auth.uid())
    and (item_id is null or exists (select 1 from public.items i where i.id = item_id and i.account_id = (select auth.uid())))
    and (project_id is null or exists (select 1 from public.projects p where p.id = project_id and p.account_id = (select auth.uid())))
  );
