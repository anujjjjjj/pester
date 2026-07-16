-- Pester — auto-provision a public.users profile on sign-up.
--
-- public.users is 1:1 with auth.users (spec §5) and every other table FKs to it,
-- so a profile row MUST exist before the app can create pairs/tasks. OAuth
-- sign-in (Apple/Google) creates the auth.users row; this trigger mirrors it into
-- public.users, pulling name/avatar from the provider's identity metadata.
--
-- Idempotent: on conflict we leave the existing row untouched (re-sign-in is a
-- no-op). Runs as SECURITY DEFINER so it can insert past RLS.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, name, avatar_url)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      split_part(new.email, '@', 1)
    ),
    coalesce(
      new.raw_user_meta_data ->> 'avatar_url',
      new.raw_user_meta_data ->> 'picture'
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
