-- Plan slice 38, spec P2: accounts join only on a verified email.
--
-- Supabase's sign-up address accepts a password for an email address before anyone has proved
-- they own it, and keeps that password when the address is verified later (for example when
-- the real owner signs in with an emailed code). That would let a stranger plant a password
-- and then sign in to the owner's account.
--
-- This trigger throws away whatever password an account holds at the moment its email goes
-- from unverified to verified. HQ's own pages only save a password after that moment, so they
-- are not affected. It changes one column of the row being saved and cannot fail.
create function private.drop_password_planted_before_verify()
returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  new.encrypted_password := '';
  return new;
end;
$$;
revoke execute on function private.drop_password_planted_before_verify() from public, anon, authenticated, service_role;

create trigger drop_password_planted_before_verify
  before update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function private.drop_password_planted_before_verify();
