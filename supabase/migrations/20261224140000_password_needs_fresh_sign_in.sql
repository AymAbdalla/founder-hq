-- Plan slice 38: a password can only be set right after proving who you are.
--
-- HQ's pages save a password only straight after a sign-in: with the emailed code when an
-- account is made or a password is reset, and with the current password or a fresh emailed
-- code in Settings. Supabase's own account address asks for nothing: any open sign-in can set
-- a password. A browser left open, or a copied sign-in, could use that to lock the owner out.
--
-- This trigger refuses a new password unless the account has a sign-in made in the last ten
-- minutes. Clearing a password (setting it to empty) is always allowed: the trigger that drops
-- a password planted before the email was verified does that, and so does the go-live clean-up.
create function private.password_needs_fresh_sign_in()
returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if not exists (
    select 1 from auth.sessions s
    where s.user_id = new.id and s.created_at > now() - interval '10 minutes'
  ) then
    raise exception 'Founder HQ sets a password only right after a sign-in'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke execute on function private.password_needs_fresh_sign_in() from public, anon, authenticated, service_role;

create trigger password_needs_fresh_sign_in
  before update of encrypted_password on auth.users
  for each row
  when (coalesce(new.encrypted_password, '') <> '' and new.encrypted_password is distinct from old.encrypted_password)
  execute function private.password_needs_fresh_sign_in();
