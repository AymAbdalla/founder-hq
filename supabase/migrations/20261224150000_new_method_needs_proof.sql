-- Plan slice 38: adding a sign-in method needs the same proof as setting a password.
--
-- Supabase's own account address lets any open sign-in add a provider (its own GitHub, say)
-- with no questions asked. That hands back a fresh sign-in, which could then set a password,
-- and the added provider keeps opening the account after the owner resets the password.
--
-- 1. A new sign-in method is refused unless one of these holds:
--    - it is the account's first method (a first sign-in with GitHub, Claude or Google);
--    - the provider says it has verified the same email address the account has (spec P2:
--      accounts join on a verified email);
--    - the account signed in within the last ten minutes. HQ's Settings page asks for the
--      current password or a fresh emailed code first, and either one is such a sign-in.
create function private.new_method_needs_fresh_sign_in()
returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  account_email text;
begin
  if not exists (select 1 from auth.identities i where i.user_id = new.user_id) then
    return new;
  end if;
  select u.email into account_email from auth.users u where u.id = new.user_id;
  if coalesce(account_email, '') <> ''
     and new.identity_data->>'email_verified' = 'true'
     and lower(new.identity_data->>'email') = lower(account_email) then
    return new;
  end if;
  if exists (
    select 1 from auth.sessions s
    where s.user_id = new.user_id and s.created_at > now() - interval '10 minutes'
  ) then
    return new;
  end if;
  raise exception 'Founder HQ adds a sign-in method only right after a sign-in'
    using errcode = 'check_violation';
end;
$$;
revoke execute on function private.new_method_needs_fresh_sign_in() from public, anon, authenticated, service_role;

create trigger new_method_needs_fresh_sign_in
  before insert on auth.identities
  for each row
  execute function private.new_method_needs_fresh_sign_in();

-- 2. HQ's pages ask this before they start adding a method: did this very sign-in begin in the
--    last five minutes? Five, not ten, so there is time left to say yes at the provider.
create function public.signed_in_recently()
returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions s
    where s.id = nullif(auth.jwt()->>'session_id', '')::uuid
      and s.user_id = (select auth.uid())
      and s.created_at > now() - interval '5 minutes'
  );
$$;
revoke execute on function public.signed_in_recently() from public, anon;
grant execute on function public.signed_in_recently() to authenticated;

-- 3. One email change is allowed after all. When the method an account's address came from is
--    removed, Supabase moves the account to the address of a method it still has. That is now
--    let through when the provider has verified that address, so the person is not stuck with
--    a method they can't remove. Every other change is refused as before: asking for a change
--    (email_change), a demo account gaining an address, and any address no remaining provider
--    has verified.
create or replace function private.refuse_email_change()
returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if coalesce(old.email, '') <> ''
     and coalesce(new.email, '') <> ''
     and coalesce(new.email_change, '') = coalesce(old.email_change, '')
     and exists (
       select 1 from auth.identities i
       where i.user_id = new.id
         and i.provider <> 'email'
         and i.identity_data->>'email_verified' = 'true'
         and lower(i.identity_data->>'email') = lower(new.email)
     ) then
    return new;
  end if;
  raise exception 'Founder HQ does not allow an account''s email address to be changed'
    using errcode = 'check_violation';
end;
$$;
