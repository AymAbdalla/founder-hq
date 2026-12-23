-- Plan slice 32: a colour for each project, so the Today cards and the calendar can show which
-- project a task belongs to. Additive: one new column on projects; no row is removed and no
-- item is touched. The projects table's row-level security already covers every column.

alter table public.projects
  add column color text
  constraint projects_color_known check (color in ('blue', 'violet', 'pink', 'orange', 'teal', 'gold', 'brown', 'slate'));

-- Existing projects get a colour by the order they were created in, per account, going round
-- the eight. The "updated" time is a fact about the person's own edits, so the trigger that
-- moves it is switched off for this one statement and back on straight after.
alter table public.projects disable trigger projects_set_updated_at;

with numbered as (
  select id, (row_number() over (partition by account_id order by created_at, id) - 1) % 8 as n
  from public.projects
)
update public.projects p
   set color = (array['blue', 'violet', 'pink', 'orange', 'teal', 'gold', 'brown', 'slate'])[numbered.n + 1]
  from numbered
 where numbered.id = p.id;

alter table public.projects enable trigger projects_set_updated_at;
