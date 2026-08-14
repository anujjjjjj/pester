-- Pester — soft unpair. `unpair` previously hard-deleted the `pairs` row, which
-- cascaded (tasks.pair_id references pairs(id) on delete cascade) and wiped
-- task history. That delete was also unreachable in practice: no pairs_delete
-- RLS policy was ever added, so the app-level DELETE silently affected 0 rows.
--
-- Fix: add an 'ended' status. Unpair now does UPDATE pairs SET status = 'ended',
-- which the existing pairs_update policy (0002_rls.sql, any member) already
-- allows. Both members keep read access to the pair and its tasks after
-- ending it (is_pair_member/pairs_select don't check status), so history stays.

alter table public.pairs drop constraint if exists pairs_status_check;
alter table public.pairs add constraint pairs_status_check
  check (status in ('waiting', 'active', 'ended'));

-- Free-tier count (spec §5) must exclude 'ended' pairs so ending a pair frees
-- up the free-tier slot instead of permanently consuming it.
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

  -- Count non-ended pairs the creator already participates in (either member).
  select count(*) into existing_pairs
  from public.pairs
  where new.created_by in (member_a, member_b)
    and status <> 'ended';

  if existing_pairs >= 1 then
    raise exception
      'Free tier is limited to 1 pair. Upgrade to Pro for unlimited pairs.'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 'ended' is one-way from the client. pairs_update (0002_rls.sql) lets any
-- member write any column, so without this a free user could end one pair and
-- flip it back to 'active' later — two live pairs, never passing the INSERT
-- trigger above. service_role/admin connections keep an escape hatch for support fixes.
-- ---------------------------------------------------------------------------
create or replace function public.enforce_pair_end_is_final()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  -- SECURITY DEFINER makes current_user the function owner, so the caller's role
  -- has to come from the request JWT. No claims at all = a direct/admin
  -- connection (SQL editor, migrations), which keeps the escape hatch too.
  claim_role text := coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
begin
  if claim_role in ('', 'service_role') then
    return new;
  end if;
  if old.status = 'ended' and new.status <> 'ended' then
    raise exception 'An ended pair cannot be reopened — pair up again with a new invite code.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_pair_end_is_final on public.pairs;
create trigger trg_pair_end_is_final
  before update on public.pairs
  for each row execute function public.enforce_pair_end_is_final();

-- ---------------------------------------------------------------------------
-- No new tasks in an ended pair. tasks_insert (0002_rls.sql) only checks
-- membership, and membership survives the soft delete — so the DB, not just the
-- client's activePairs() filter, has to be the one saying no.
-- ---------------------------------------------------------------------------
create or replace function public.enforce_task_pair_active()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  pair_status text;
begin
  select status into pair_status from public.pairs where id = new.pair_id;
  if pair_status = 'ended' then
    raise exception 'That pair has ended — you can no longer assign tasks in it.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_task_pair_active on public.tasks;
create trigger trg_task_pair_active
  before insert on public.tasks
  for each row execute function public.enforce_task_pair_active();

-- Trigger functions run as their owner; no role needs EXECUTE (0005/0006 posture).
revoke execute on function public.enforce_pair_end_is_final() from anon, authenticated, public;
revoke execute on function public.enforce_task_pair_active()  from anon, authenticated, public;
