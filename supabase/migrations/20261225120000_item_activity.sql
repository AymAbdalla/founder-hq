-- Plan slice 40b (docs/plans/agent-connection-and-assign.md; spec P44, P72): a list of every
-- change to a task and who made it: the person ("me"), a connected AI tool ("agent", with its
-- connection), or HQ's own server ("system", for example a merged pull request ticking a task).
-- The database writes the list from a trigger, so no request can skip it or fake a line.
-- A tool's change can be undone by the person.

create table public.item_activity (
  id uuid primary key default gen_random_uuid(),
  -- The order lines were written in. Several lines can share one moment.
  seq bigint generated always as identity,
  account_id uuid not null references auth.users (id) on delete cascade,
  item_id uuid not null references public.items (id) on delete cascade,
  at timestamptz not null default now(),
  actor text not null check (actor in ('me', 'agent', 'system')),
  connection_id uuid references public.agent_connections (id) on delete set null,
  action text not null check (action in ('added', 'changed')),
  field text check (field in ('title', 'notes', 'kind', 'priority', 'state', 'due_date', 'due_time', 'project_id')),
  old_value text,
  new_value text,
  undone_at timestamptz,
  constraint item_activity_field_with_change check ((action = 'changed') = (field is not null))
);

create index item_activity_item_seq_idx on public.item_activity (item_id, seq desc);
create index item_activity_account_idx on public.item_activity (account_id);

alter table public.item_activity enable row level security;
revoke all on public.item_activity from anon, public, authenticated;
grant select on public.item_activity to authenticated;
create policy "own rows: read" on public.item_activity
  for select to authenticated using (account_id = (select auth.uid()));

-- Writes the list. Who made the change: a signed-in request is always "me", whatever else is
-- set. With nobody signed in, it is a tool when a tool function marked the transaction (or,
-- for a new task, when the task carries the connection that added it), otherwise HQ itself.
create function public.items_record_activity() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_actor text := 'system';
  v_connection uuid;
  v_marker text := nullif(current_setting('hq.agent_connection', true), '');
  v_old jsonb;
  v_new jsonb := to_jsonb(new);
  v_field text;
  v_wrote boolean := false;
begin
  if (select auth.uid()) is not null then
    v_actor := 'me';
  elsif tg_op = 'INSERT' and new.added_by_connection is not null then
    v_actor := 'agent';
    v_connection := new.added_by_connection;
  elsif tg_op = 'UPDATE' and v_marker is not null then
    v_actor := 'agent';
    v_connection := v_marker::uuid;
  end if;

  if tg_op = 'INSERT' then
    insert into public.item_activity (account_id, item_id, actor, connection_id, action)
      values (new.account_id, new.id, v_actor, v_connection, 'added');
    return null;
  end if;

  v_old := to_jsonb(old);
  foreach v_field in array array['title', 'notes', 'kind', 'priority', 'state', 'due_date', 'due_time', 'project_id'] loop
    if (v_old ->> v_field) is distinct from (v_new ->> v_field) then
      insert into public.item_activity (account_id, item_id, actor, connection_id, action, field, old_value, new_value)
        values (new.account_id, new.id, v_actor, v_connection, 'changed', v_field, v_old ->> v_field, v_new ->> v_field);
      v_wrote := true;
    end if;
  end loop;
  if v_wrote then
    -- Keep a task's newest 200 lines.
    delete from public.item_activity a
     where a.item_id = new.id
       and a.seq <= (select b.seq from public.item_activity b where b.item_id = new.id order by b.seq desc offset 200 limit 1);
  end if;
  return null;
end;
$$;
revoke execute on function public.items_record_activity() from public, anon, authenticated;

create trigger items_record_activity
  after insert or update on public.items
  for each row execute function public.items_record_activity();

-- Tool: add a note to a task. The text is added after the notes already there, never in
-- place of them. Needs the "add" level and counts as a change for the rate limit.
create function public.agent_add_note(p_connection uuid, p_ref integer, p_text text)
returns table (ref text)
  language plpgsql
  security definer
  set search_path = ''
as $$
#variable_conflict use_column
declare
  v_account uuid := private.agent_gate(p_connection, 'add', true);
  v_text text := btrim(coalesce(p_text, ''), E' \t\n\r');
  v_id uuid;
  v_notes text;
begin
  if char_length(v_text) not between 1 and 2000 or v_text ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]' then
    raise exception 'bad_input' using errcode = 'P0001';
  end if;
  select i.id, i.notes into v_id, v_notes from public.items i
   where i.account_id = v_account and i.ref_number = p_ref for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  v_notes := case when coalesce(v_notes, '') = '' then v_text else v_notes || E'\n\n' || v_text end;
  if char_length(v_notes) > 10000 then
    raise exception 'bad_input' using errcode = 'P0001';
  end if;
  -- Marks this transaction's change as this tool's, for the activity list.
  perform set_config('hq.agent_connection', p_connection::text, true);
  update public.items set notes = v_notes where id = v_id;
  perform set_config('hq.agent_connection', '', true);
  return query select 'HQ-' || p_ref;
end;
$$;
revoke execute on function public.agent_add_note(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.agent_add_note(uuid, integer, text) to service_role;

-- Undo one line of a tool's doing. Answers in a word:
--   undone         the field is back to what it was before the tool's change
--   removed        the task the tool added is deleted
--   changed_since  the field no longer holds what the tool wrote, so nothing was touched
--   already        this line was undone before
--   not_found      no such line of a tool's in this account
create function public.undo_item_activity(p_id uuid) returns text
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_account uuid := (select auth.uid());
  v_line public.item_activity%rowtype;
  v_now text;
  v_type text;
begin
  if v_account is null then
    return 'not_found';
  end if;
  select * into v_line from public.item_activity a
   where a.id = p_id and a.account_id = v_account and a.actor = 'agent' for update;
  if not found then
    return 'not_found';
  end if;
  if v_line.undone_at is not null then
    return 'already';
  end if;
  if v_line.action = 'added' then
    delete from public.items i where i.id = v_line.item_id and i.account_id = v_account;
    return 'removed';
  end if;

  execute format('select (%I)::text from public.items where id = $1 and account_id = $2 for update', v_line.field)
    into v_now using v_line.item_id, v_account;
  if v_now is distinct from v_line.new_value then
    return 'changed_since';
  end if;
  if v_line.field = 'project_id' and v_line.old_value is not null
     and not exists (select 1 from public.projects p where p.id = v_line.old_value::uuid and p.account_id = v_account) then
    return 'changed_since';
  end if;
  v_type := case v_line.field when 'due_date' then 'date' when 'due_time' then 'time' when 'project_id' then 'uuid' else 'text' end;
  execute format('update public.items set %I = $1::%s where id = $2 and account_id = $3', v_line.field, v_type)
    using v_line.old_value, v_line.item_id, v_account;
  update public.item_activity set undone_at = now() where id = p_id;
  return 'undone';
end;
$$;
revoke execute on function public.undo_item_activity(uuid) from public, anon;
grant execute on function public.undo_item_activity(uuid) to authenticated;
