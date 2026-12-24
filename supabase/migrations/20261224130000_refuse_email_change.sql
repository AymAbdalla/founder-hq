-- Plan slice 38, spec P2: accounts join only on a verified email.
--
-- Supabase's account address lets any signed-in account, a demo account included, ask to
-- change its email to any address, and mails that address a confirmation link. If the owner
-- of the address clicks it, their address now belongs to an account that a stranger can still
-- get into, and the owner's next sign-in with an emailed code lands them inside it.
--
-- HQ offers no way to change an account's email, so the database refuses every one, at both
-- moments: when a change is asked for (the waiting address is written to email_change) and
-- when an email would actually be replaced. A new account is an insert, so signing up, signing
-- in and adding a provider are not affected. If HQ ever offers an email change, a later
-- migration replaces this with a rule for that one route.
create function private.refuse_email_change()
returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  raise exception 'Founder HQ does not allow an account''s email address to be changed'
    using errcode = 'check_violation';
end;
$$;
revoke execute on function private.refuse_email_change() from public, anon, authenticated, service_role;

create trigger refuse_email_change
  before update of email, email_change on auth.users
  for each row
  when (
    coalesce(new.email, '') is distinct from coalesce(old.email, '')
    or (coalesce(new.email_change, '') <> '' and coalesce(new.email_change, '') is distinct from coalesce(old.email_change, ''))
  )
  execute function private.refuse_email_change();
