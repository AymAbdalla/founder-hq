-- Plan slice 20: item priority (spec P51). Empty means no priority, which is how every
-- existing item starts. The table's row-level security and "own rows" policies already cover
-- every column, so this one is private to the account like the rest of the item.
alter table public.items
  add column priority text
  constraint items_priority_known check (priority in ('high', 'medium', 'low'));
