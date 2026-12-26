-- Two fixes after the independent check of slices 39a, 40a and 40b
-- (docs/plans/agent-connection-and-assign.md).

-- 1. A right key was made to wait. After 20 wrong keys from one place in a minute, every key
--    from that place got 'wait', working ones included, so one dead key on a shared server
--    could lock out its neighbours. Now the key is looked up first. A right key always
--    connects. Only wrong keys are slowed, and while a place is waiting its wrong keys are no
--    longer written down, so the list cannot be grown without end. A key is 256 random bits,
--    so the lookup tells a guesser nothing useful.
create or replace function public.agent_connect(p_key_hash text, p_from text)
returns table (outcome text, connection_id uuid, account_id uuid, label text, agent text, level text, can_tick boolean)
  language plpgsql
  security definer
  set search_path = ''
as $$
#variable_conflict use_column
declare
  v_from text := left(coalesce(p_from, 'unknown'), 64);
  v_row public.agent_connections%rowtype;
begin
  select c.* into v_row
    from private.agent_connection_keys k
    join public.agent_connections c on c.id = k.connection_id
   where k.key_hash = p_key_hash and c.revoked_at is null and c.expires_at > now();
  if found then
    return query select 'ok'::text, v_row.id, v_row.account_id, v_row.label, v_row.agent, v_row.level, v_row.can_tick;
    return;
  end if;
  if (select count(*) from private.agent_misses m where m.subject = v_from and m.at > now() - interval '1 minute') >= 20 then
    return query select 'wait'::text, null::uuid, null::uuid, null::text, null::text, null::text, null::boolean;
    return;
  end if;
  delete from private.agent_misses m where m.at < now() - interval '1 hour';
  insert into private.agent_misses (subject) values (v_from);
  return query select 'no'::text, null::uuid, null::uuid, null::text, null::text, null::text, null::boolean;
end;
$$;
revoke execute on function public.agent_connect(text, text) from public, anon, authenticated;
grant execute on function public.agent_connect(text, text) to service_role;

-- 2. Refused calls did not count toward the minute's limit. A tool function that refuses
--    raises an error, and the error undoes everything the call did, the count included. HQ's
--    server now runs this as a step of its own after any refused call. It writes one count for
--    a live connection, and stops writing once the minute's limit is reached (the gate refuses
--    from there on anyway).
create function public.agent_count_refusal(p_connection uuid, p_is_change boolean) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_recent integer;
begin
  perform 1 from public.agent_connections c
   where c.id = p_connection and c.revoked_at is null and c.expires_at > now() for update;
  if not found then
    return;
  end if;
  select count(*) into v_recent from private.agent_calls a
   where a.connection_id = p_connection and a.is_change = p_is_change and a.at > now() - interval '1 minute';
  if (p_is_change and v_recent >= 20) or (not p_is_change and v_recent >= 120) then
    return;
  end if;
  insert into private.agent_calls (connection_id, is_change) values (p_connection, p_is_change);
end;
$$;
revoke execute on function public.agent_count_refusal(uuid, boolean) from public, anon, authenticated;
grant execute on function public.agent_count_refusal(uuid, boolean) to service_role;
