-- Plan slice 38: an account's email address never changes. No exceptions.
--
-- The migration before this one let an address move to the verified address of a method the
-- account still had, so that the method the address came from could be removed. That reopened
-- a takeover: someone with a sign-in a few minutes old could add their own GitHub, remove the
-- emailed-code method, and move the account to their own address; the owner's next code
-- sign-in then made a new, empty account. This puts back the rule from
-- 20261224130000_refuse_email_change: every change is refused. The trigger itself is unchanged.
create or replace function private.refuse_email_change()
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
