-- Plan slice 38: Settings > Sign-in methods shows whether the account has a password.
--
-- Supabase's own record can't answer that: an account made by emailed code or by a provider
-- still gets a random password hash that nobody knows. So HQ notes, per account, when a
-- password was really chosen. HQ's server writes the note right after Supabase accepts a new
-- password. The note is only used to show "On" or "Not added"; it lets nobody sign in, and
-- an account can only ever write or read its own.
create table private.account_passwords (
  account_id uuid primary key references auth.users (id) on delete cascade,
  set_at timestamptz not null default now()
);

create function public.note_password_set()
returns void
  language sql
  security definer
  set search_path = ''
as $$
  insert into private.account_passwords (account_id)
  select (select auth.uid()) where (select auth.uid()) is not null
  on conflict (account_id) do update set set_at = now();
$$;

create function public.has_password()
returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $$
  select exists (select 1 from private.account_passwords p where p.account_id = (select auth.uid()));
$$;

revoke execute on function public.note_password_set() from public, anon;
revoke execute on function public.has_password() from public, anon;
grant execute on function public.note_password_set() to authenticated;
grant execute on function public.has_password() to authenticated;
