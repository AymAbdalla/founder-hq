-- Plan slice 24: the keep-awake job can start its request near the visitors. The host runs a
-- small check in front of every page, in the region where a request arrives, and that copy
-- goes to sleep too. A request from this database only wakes the copy near the database.
--
-- When a wake function is set up, the job calls it, and the function (which can run in a
-- chosen region) asks for the public sign-in page. Two entries in Supabase Vault set it up:
--   hq_wake_url     the function's address, with ?forceFunctionRegion=<region>
--   hq_wake_secret  the secret it shares with the function
-- Without both, the job asks for the page directly, as before. The schedule does not change.
create or replace function private.keep_pages_awake() returns bigint
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_site text;
  v_wake_url text;
  v_wake_secret text;
begin
  select decrypted_secret into v_wake_url from vault.decrypted_secrets where name = 'hq_wake_url';
  select decrypted_secret into v_wake_secret from vault.decrypted_secrets where name = 'hq_wake_secret';
  if v_wake_url is not null and v_wake_secret is not null then
    return net.http_post(
      url := v_wake_url,
      headers := jsonb_build_object('Authorization', 'Bearer ' || v_wake_secret, 'Content-Type', 'application/json'),
      body := '{}'::jsonb,
      timeout_milliseconds := 10000
    );
  end if;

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
