-- Plan slice 40b, fix after the recheck of Dec 26 (docs/plans/agent-connection-and-assign.md,
-- "On the live version"): the activity list kept the whole old and new text of every change,
-- for 200 lines a task. One task with full notes edited over and over kept about 4 MB, and a
-- demo account may hold 300 tasks, so one visitor could store far more than the demo's other
-- limits allow.
--
-- From here on:
--   * A line of the person's or of HQ's own keeps a short piece of the old and the new text,
--     200 characters at most. Those lines are only read back as words ("changed the notes").
--   * A tool's line still keeps the whole text, because Undo puts it back. Tools are limited
--     by their own rate limit, and a demo account cannot connect one.
--   * A demo account keeps a task's newest 20 lines, not 200. Older ones are dropped, so an
--     edit in the demo never fails because of the list.

-- The piece of a text a line keeps.
create function private.activity_piece(p_text text) returns text
  language sql
  immutable
  set search_path = ''
as $$
  select case when char_length(p_text) > 200 then left(p_text, 200) else p_text end;
$$;
revoke execute on function private.activity_piece(text) from public, anon, authenticated;

create or replace function public.items_record_activity() returns trigger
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
  v_was text;
  v_now text;
  v_wrote boolean := false;
  v_keep integer := 200;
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
      v_was := v_old ->> v_field;
      v_now := v_new ->> v_field;
      if v_actor <> 'agent' then
        -- The app says "added to the notes" when the new text starts with the old one. Two long
        -- texts can share their first 200 characters without one being added to the other, so
        -- in that case the new piece ends in a mark that keeps the two pieces apart.
        if v_was is not null and v_now is not null
           and left(v_now, char_length(v_was)) is distinct from v_was
           and left(private.activity_piece(v_now), char_length(private.activity_piece(v_was))) = private.activity_piece(v_was) then
          v_now := left(v_now, 199) || case when substr(v_was, 200, 1) = '…' then '.' else '…' end;
        else
          v_now := private.activity_piece(v_now);
        end if;
        v_was := private.activity_piece(v_was);
      end if;
      insert into public.item_activity (account_id, item_id, actor, connection_id, action, field, old_value, new_value)
        values (new.account_id, new.id, v_actor, v_connection, 'changed', v_field, v_was, v_now);
      v_wrote := true;
    end if;
  end loop;
  if v_wrote then
    -- Keep a task's newest 200 lines; 20 for a demo account.
    if coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) then
      v_keep := 20;
    end if;
    delete from public.item_activity a
     where a.item_id = new.id
       and a.seq <= (select b.seq from public.item_activity b where b.item_id = new.id order by b.seq desc offset v_keep limit 1);
  end if;
  return null;
end;
$$;
revoke execute on function public.items_record_activity() from public, anon, authenticated;

-- Lines already written by a person or by HQ are cut to the same short piece.
update public.item_activity
   set old_value = private.activity_piece(old_value),
       new_value = private.activity_piece(new_value)
 where actor <> 'agent'
   and (char_length(old_value) > 200 or char_length(new_value) > 200);
