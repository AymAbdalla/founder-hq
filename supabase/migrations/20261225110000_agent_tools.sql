-- Plan slice 40a (docs/plans/agent-connection-and-assign.md; spec P40 to P42): what a connected
-- AI tool can read and add. Each function is run by HQ's server only, takes the connection,
-- and gets the account from private.agent_gate, which also checks the level and the rate limit.
-- A task is named by its reference number (HQ-12), a project by its id. Nothing here deletes.

-- Which connection added a task. Set only by agent_add_task below. A signed-in request can
-- neither set it nor change it, so the mark "added by" on a task can be trusted.
alter table public.items
  add column added_by_connection uuid references public.agent_connections (id) on delete set null;

create function public.items_guard_added_by() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    if tg_op = 'INSERT' then
      new.added_by_connection := null;
    else
      new.added_by_connection := old.added_by_connection;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.items_guard_added_by() from public, anon, authenticated;

create trigger items_guard_added_by
  before insert or update on public.items
  for each row execute function public.items_guard_added_by();

-- A project named by a tool must be this account's. Returns its status, or refuses.
create function private.agent_project_status(p_account uuid, p_project uuid) returns text
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_status text;
begin
  select p.status into v_status from public.projects p where p.id = p_project and p.account_id = p_account;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  return v_status;
end;
$$;
revoke execute on function private.agent_project_status(uuid, uuid) from public, anon, authenticated;

-- Tool: find tasks. Titles and facts only; notes come from agent_get_task.
create function public.agent_find_tasks(p_connection uuid, p_project uuid, p_state text, p_text text, p_limit integer)
returns table (ref text, title text, kind text, state text, priority text, project text, due_date date)
  language plpgsql
  security definer
  set search_path = ''
as $$
#variable_conflict use_column
declare
  v_account uuid := private.agent_gate(p_connection, 'read', false);
  v_text text := nullif(btrim(coalesce(p_text, '')), '');
begin
  if p_state is null or p_state not in ('open', 'todo', 'doing', 'done', 'all')
     or p_limit is null or p_limit < 1 or p_limit > 100
     or char_length(coalesce(v_text, '')) > 200 then
    raise exception 'bad_input' using errcode = 'P0001';
  end if;
  if p_project is not null then
    perform private.agent_project_status(v_account, p_project);
  end if;
  return query
    select 'HQ-' || i.ref_number, i.title, i.kind, i.state, i.priority, p.name, i.due_date
      from public.items i
      left join public.projects p on p.id = i.project_id and p.account_id = v_account
     where i.account_id = v_account
       and (p_project is null or i.project_id = p_project)
       and (p_state = 'all' or (p_state = 'open' and i.state <> 'done') or i.state = p_state)
       -- strpos, not LIKE: the words are plain text, never a pattern.
       and (v_text is null or strpos(lower(i.title), lower(v_text)) > 0)
     order by i.ref_number desc
     limit p_limit;
end;
$$;

-- Tool: one task in full, by reference number.
create function public.agent_get_task(p_connection uuid, p_ref integer)
returns table (ref text, title text, notes text, kind text, state text, priority text, project text, due_date date, due_time time, created_at timestamptz, added_by text)
  language plpgsql
  security definer
  set search_path = ''
as $$
#variable_conflict use_column
declare
  v_account uuid := private.agent_gate(p_connection, 'read', false);
begin
  return query
    select 'HQ-' || i.ref_number, i.title, i.notes, i.kind, i.state, i.priority, p.name, i.due_date, i.due_time, i.created_at, c.label
      from public.items i
      left join public.projects p on p.id = i.project_id and p.account_id = v_account
      left join public.agent_connections c on c.id = i.added_by_connection and c.account_id = v_account
     where i.account_id = v_account and i.ref_number = p_ref;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
end;
$$;

-- Tool: add a task. Needs the "add" level and counts as a change for the rate limit.
create function public.agent_add_task(p_connection uuid, p_title text, p_notes text, p_project uuid, p_kind text, p_priority text, p_due_date date)
returns table (ref text, title text)
  language plpgsql
  security definer
  set search_path = ''
as $$
#variable_conflict use_column
declare
  v_account uuid := private.agent_gate(p_connection, 'add', true);
  v_title text := btrim(coalesce(p_title, ''));
  v_notes text := nullif(coalesce(p_notes, ''), '');
  v_ref integer;
begin
  if char_length(v_title) not between 1 and 200
     or v_title ~ '[[:cntrl:]]'
     or char_length(coalesce(v_notes, '')) > 2000
     -- Notes may hold line breaks and tabs, no other control characters.
     or coalesce(v_notes, '') ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]'
     or p_kind is null or p_kind not in ('todo', 'reminder', 'idea', 'feature')
     or (p_priority is not null and p_priority not in ('high', 'medium', 'low'))
     or (p_kind = 'reminder' and p_due_date is null) then
    raise exception 'bad_input' using errcode = 'P0001';
  end if;
  if p_project is not null and private.agent_project_status(v_account, p_project) = 'archived' then
    raise exception 'archived_project' using errcode = 'P0001';
  end if;
  insert into public.items (account_id, project_id, kind, title, notes, priority, due_date, added_by_connection)
    values (v_account, p_project, p_kind, v_title, v_notes, p_priority, p_due_date, p_connection)
    returning ref_number into v_ref;
  return query select 'HQ-' || v_ref, v_title;
end;
$$;

revoke execute on function public.agent_find_tasks(uuid, uuid, text, text, integer) from public, anon, authenticated;
revoke execute on function public.agent_get_task(uuid, integer) from public, anon, authenticated;
revoke execute on function public.agent_add_task(uuid, text, text, uuid, text, text, date) from public, anon, authenticated;
grant execute on function public.agent_find_tasks(uuid, uuid, text, text, integer) to service_role;
grant execute on function public.agent_get_task(uuid, integer) to service_role;
grant execute on function public.agent_add_task(uuid, text, text, uuid, text, text, date) to service_role;
