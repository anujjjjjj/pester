-- Pester — free-tier limit (spec §5): free tier = 1 active pair; is_pro unlocks
-- unlimited. Enforced here server-side; the app ALSO enforces it client-side
-- (S5 "+ Add someone" -> Pro paywall) but the DB is the source of truth.
--
-- "Active" for the creator means: any pair they created/belong to that is not
-- torn down. A user waiting for their first invite still counts as their 1 pair,
-- so we count both 'waiting' and 'active' rows the creator is a member of.

create or replace function public.enforce_free_tier_pair_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  creator_is_pro boolean;
  existing_pairs  integer;
begin
  select is_pro into creator_is_pro from public.users where id = new.created_by;

  -- Pro (or unknown/service-role seeding) => no limit.
  if coalesce(creator_is_pro, false) then
    return new;
  end if;

  -- Count pairs the creator already participates in (as either member).
  select count(*) into existing_pairs
  from public.pairs
  where new.created_by in (member_a, member_b);

  if existing_pairs >= 1 then
    raise exception
      'Free tier is limited to 1 pair. Upgrade to Pro for unlimited pairs.'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_free_tier_pair_limit on public.pairs;
create trigger trg_free_tier_pair_limit
  before insert on public.pairs
  for each row execute function public.enforce_free_tier_pair_limit();
