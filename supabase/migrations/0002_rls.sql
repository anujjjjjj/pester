-- Pester — Row Level Security (spec §5: "users only read/write rows where they
-- are a pair member"). RLS is enabled on every table; the auth uid comes from
-- auth.uid(). Policies are dropped-then-created so the file is re-runnable.

-- ---------------------------------------------------------------------------
-- Helper: is the current user a member of `pair`? SECURITY DEFINER so the
-- policy read of public.pairs isn't itself gated by RLS (avoids recursion).
-- STABLE: same result within a statement.
-- ---------------------------------------------------------------------------
create or replace function public.is_pair_member(pair uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.pairs p
    where p.id = pair
      and auth.uid() in (p.member_a, p.member_b)
  );
$$;

comment on function public.is_pair_member(uuid) is
  'True when auth.uid() is member_a or member_b of the given pair. Used by all pair-scoped RLS policies (spec §5).';

-- Helper: the set of user ids the current user shares any pair with (incl. self).
create or replace function public.shares_pair_with(other uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select other = auth.uid() or exists (
    select 1
    from public.pairs p
    where auth.uid() in (p.member_a, p.member_b)
      and other       in (p.member_a, p.member_b)
  );
$$;

-- ===========================================================================
-- Enable RLS on every table.
-- ===========================================================================
alter table public.users              enable row level security;
alter table public.pairs              enable row level security;
alter table public.tasks              enable row level security;
alter table public.nags               enable row level security;
alter table public.deadline_proposals enable row level security;
alter table public.voice_notes        enable row level security;

-- ===========================================================================
-- users — read self + anyone you share a pair with; update only your own row.
-- Insert only your own row (id must equal auth.uid()); no deletes via client
-- (account deletion cascades from auth.users).
-- ===========================================================================
drop policy if exists users_select on public.users;
create policy users_select on public.users
  for select using (public.shares_pair_with(id));

drop policy if exists users_insert on public.users;
create policy users_insert on public.users
  for insert with check (id = auth.uid());

drop policy if exists users_update on public.users;
create policy users_update on public.users
  for update using (id = auth.uid()) with check (id = auth.uid());

-- ===========================================================================
-- pairs — a member can read the pair. Insert: creator must be self and a member.
-- Update: any member (to flip status, set tone/quiet hours, join as member_b).
-- The free-tier 1-active-pair limit is enforced by a trigger (0003_free_tier.sql).
-- No client delete; unpair sets status = 'ended' (0008_soft_unpair.sql) so task
-- history survives instead of being wiped by the tasks.pair_id cascade.
-- ===========================================================================
drop policy if exists pairs_select on public.pairs;
create policy pairs_select on public.pairs
  for select using (auth.uid() in (member_a, member_b));

-- Insert: the creator opens the pair as member_a and is created_by. member_b
-- is null (waiting) at creation. A separate joining member_b uses UPDATE below.
drop policy if exists pairs_insert on public.pairs;
create policy pairs_insert on public.pairs
  for insert with check (created_by = auth.uid() and member_a = auth.uid());

-- Update: any current member. WITH CHECK keeps the actor a member of the row
-- after the change so a joiner can set member_b = auth.uid() (they weren't a
-- member before the update, hence USING allows waiting rows the joiner can see
-- via the invite code lookup path — see note). Joining is done through a
-- SECURITY DEFINER RPC (join_pair) in practice; this policy covers member edits.
drop policy if exists pairs_update on public.pairs;
create policy pairs_update on public.pairs
  for update
  using (auth.uid() in (member_a, member_b))
  with check (auth.uid() in (member_a, member_b));

-- NOTE: joining a waiting pair by code (setting member_b) can't pass the USING
-- clause above because the joiner isn't yet a member. Implement joining as a
-- SECURITY DEFINER function public.join_pair(code text) that validates the code,
-- sets member_b = auth.uid(), and flips status to 'active'. Stubbed here:
create or replace function public.join_pair(invite_code text)
returns public.pairs
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.pairs;
begin
  select * into target from public.pairs
   where code = invite_code and status = 'waiting' and member_b is null
   for update;
  if not found then
    raise exception 'No open pair for that code';
  end if;
  if target.member_a = auth.uid() then
    raise exception 'Cannot pair with yourself';
  end if;
  update public.pairs
     set member_b = auth.uid(), status = 'active'
   where id = target.id
   returning * into target;
  return target;
end;
$$;

-- ===========================================================================
-- tasks — members of the task's pair can read. Insert: only the assigner, and
-- only into a pair they belong to (spec: the assigner creates the task).
-- Update: split into two concerns —
--   * assigner may cancel (status -> 'cancelled')
--   * assignee may mark done (status -> 'done')
-- Postgres RLS can't diff old/new columns in a policy, so both members may
-- UPDATE at the row level and the WHO-can-do-WHAT rule is enforced by a
-- BEFORE UPDATE trigger below (comments cite the intent).
-- ===========================================================================
drop policy if exists tasks_select on public.tasks;
create policy tasks_select on public.tasks
  for select using (public.is_pair_member(pair_id));

drop policy if exists tasks_insert on public.tasks;
create policy tasks_insert on public.tasks
  for insert with check (
    public.is_pair_member(pair_id)
    and assigner_id = auth.uid()          -- only the assigner creates the task
  );

drop policy if exists tasks_update on public.tasks;
create policy tasks_update on public.tasks
  for update
  using (public.is_pair_member(pair_id))
  with check (public.is_pair_member(pair_id));

-- Enforce the done/cancel authority rule (spec §4 stop conditions):
--   assignee may mark done; assigner may cancel; neither may touch the other's.
create or replace function public.enforce_task_transition()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- status change into 'done' must be by the assignee.
  if new.status = 'done' and old.status is distinct from 'done'
     and auth.uid() <> old.assignee_id then
    raise exception 'Only the assignee can mark a task done';
  end if;
  -- status change into 'cancelled' must be by the assigner.
  if new.status = 'cancelled' and old.status is distinct from 'cancelled'
     and auth.uid() <> old.assigner_id then
    raise exception 'Only the assigner can cancel a task';
  end if;
  -- stamp done_at automatically.
  if new.status = 'done' and old.status is distinct from 'done' then
    new.done_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_task_transition on public.tasks;
create trigger trg_enforce_task_transition
  before update on public.tasks
  for each row execute function public.enforce_task_transition();

-- ===========================================================================
-- nags — read-only for members. The scheduler (service role) bypasses RLS and
-- does all inserts/updates. Clients never write nags.
-- ===========================================================================
drop policy if exists nags_select on public.nags;
create policy nags_select on public.nags
  for select using (
    public.is_pair_member((select t.pair_id from public.tasks t where t.id = task_id))
  );
-- (No client insert/update/delete policies -> denied by default; service role
--  bypasses RLS.)

-- ===========================================================================
-- deadline_proposals — members read. Insert: only the assignee may propose,
-- and only for a task in a pair they belong to. Update (approve/decline): only
-- the assigner; enforced by trigger (RLS can't compare to the parent task's
-- assigner without a subquery in WITH CHECK, which we do below).
-- ===========================================================================
drop policy if exists proposals_select on public.deadline_proposals;
create policy proposals_select on public.deadline_proposals
  for select using (
    public.is_pair_member((select t.pair_id from public.tasks t where t.id = task_id))
  );

drop policy if exists proposals_insert on public.deadline_proposals;
create policy proposals_insert on public.deadline_proposals
  for insert with check (
    proposed_by = auth.uid()
    and auth.uid() = (select t.assignee_id from public.tasks t where t.id = task_id)
  );

-- Update: only the task's assigner can approve/decline.
drop policy if exists proposals_update on public.deadline_proposals;
create policy proposals_update on public.deadline_proposals
  for update
  using (
    auth.uid() = (select t.assigner_id from public.tasks t where t.id = task_id)
  )
  with check (
    auth.uid() = (select t.assigner_id from public.tasks t where t.id = task_id)
  );

-- ===========================================================================
-- voice_notes — members read; only a member may record (insert) for the pair;
-- the recorder may delete their own note. (Paid feature; app gates on is_pro.)
-- ===========================================================================
drop policy if exists voice_notes_select on public.voice_notes;
create policy voice_notes_select on public.voice_notes
  for select using (public.is_pair_member(pair_id));

drop policy if exists voice_notes_insert on public.voice_notes;
create policy voice_notes_insert on public.voice_notes
  for insert with check (
    public.is_pair_member(pair_id) and recorded_by = auth.uid()
  );

drop policy if exists voice_notes_delete on public.voice_notes;
create policy voice_notes_delete on public.voice_notes
  for delete using (recorded_by = auth.uid());
