-- Stats (spec P75, plan slice 48): how long an item has been in Doing.
-- `doing_since` is the moment the item last entered Doing, and empty in any other state. The
-- database sets it, so every way of changing the state (board, calendar, item page, import,
-- an AI tool later) keeps it right, and a signed-in request cannot write its own value.
alter table public.items add column doing_since timestamptz;

-- Items already in Doing: the best that is known is when they were last changed.
update public.items set doing_since = updated_at where state = 'doing';

create function public.items_set_doing_since() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if new.state <> 'doing' then
    new.doing_since := null;
  elsif tg_op = 'INSERT' or old.state is distinct from 'doing' then
    -- Entering Doing. A signed-in request always gets now; a direct database insert (a seed,
    -- a restore) may bring its own time.
    if (select auth.uid()) is not null or new.doing_since is null then
      new.doing_since := now();
    end if;
  elsif (select auth.uid()) is not null or new.doing_since is null then
    -- Still in Doing: the time it entered does not change.
    new.doing_since := coalesce(old.doing_since, now());
  end if;
  return new;
end;
$$;

revoke execute on function public.items_set_doing_since() from public, anon, authenticated;

-- Runs after items_keep_in_step (triggers fire in name order), which settles the state first.
create trigger items_set_doing_since
  before insert or update on public.items
  for each row execute function public.items_set_doing_since();
