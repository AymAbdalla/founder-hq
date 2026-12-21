-- Plan slice 23: keeps the hosted server awake. After several idle minutes the host shuts
-- HQ's server down, and the next visitor waits about 2 seconds while it starts again. Every
-- 4 minutes the database asks for the public sign-in page, which keeps one copy running.
-- It sends no secret, cookie or account data, and changes nothing.
--
-- The site's address comes from the notification job's stored address (Supabase Vault), so
-- there is nothing new to set up. Until that is set, the job does nothing.
-- To turn it off:  select cron.unschedule('hq-keep-awake');
create function private.keep_pages_awake() returns bigint
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_site text;
begin
  select substring(decrypted_secret from '^https?://[^/]+') into v_site
    from vault.decrypted_secrets where name = 'hq_notify_url';
  if v_site is null then
    return null;
  end if;
  -- One request, no retries. The number returned finds its answer in net._http_response.
  return net.http_get(url := v_site || '/sign-in', timeout_milliseconds := 10000);
end;
$$;
revoke execute on function private.keep_pages_awake() from public;

select cron.schedule('hq-keep-awake', '*/4 * * * *', 'select private.keep_pages_awake()');
