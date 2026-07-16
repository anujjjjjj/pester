-- Pester — security & performance hardening (from Supabase advisors).
--
-- 1. Lock down SECURITY DEFINER functions so they aren't callable as RPCs when
--    they shouldn't be. Trigger functions must never be invoked directly; the
--    RLS helpers and join_pair are called only by policies / signed-in users.
-- 2. Wrap auth.uid() in a scalar sub-select inside RLS policies so Postgres
--    evaluates it once per statement instead of once per row (advisor 0003).
-- 3. Add covering indexes for the remaining foreign keys (advisor 0001).

-- ---------------------------------------------------------------------------
-- 1. Function EXECUTE grants.
-- ---------------------------------------------------------------------------
-- Supabase grants EXECUTE to anon + authenticated explicitly (via default
-- privileges), so we must revoke from those roles by name, not just PUBLIC.
--
-- Trigger-only functions: not meant to be called at all. Triggers still fire
-- (they run as the function owner, independent of role EXECUTE grants).
revoke execute on function public.enforce_free_tier_pair_limit() from anon, authenticated, public;
revoke execute on function public.enforce_task_transition()      from anon, authenticated, public;
revoke execute on function public.handle_new_user()              from anon, authenticated, public;

-- RLS helpers: needed by policies evaluated as `authenticated`; never by anon.
revoke execute on function public.is_pair_member(uuid)   from anon, public;
revoke execute on function public.shares_pair_with(uuid) from anon, public;
grant  execute on function public.is_pair_member(uuid)   to authenticated, service_role;
grant  execute on function public.shares_pair_with(uuid) to authenticated, service_role;

-- join_pair: intentionally called by signed-in users joining via invite code.
revoke execute on function public.join_pair(text) from anon, public;
grant  execute on function public.join_pair(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. RLS init-plan: (select auth.uid()) so it's computed once per statement.
--    Semantics are identical to 0002_rls.sql — only the auth.uid() call form
--    changes on the policies the advisor flagged.
-- ---------------------------------------------------------------------------
drop policy if exists users_insert on public.users;
create policy users_insert on public.users
  for insert with check (id = (select auth.uid()));

drop policy if exists users_update on public.users;
create policy users_update on public.users
  for update using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists pairs_select on public.pairs;
create policy pairs_select on public.pairs
  for select using ((select auth.uid()) in (member_a, member_b));

drop policy if exists pairs_insert on public.pairs;
create policy pairs_insert on public.pairs
  for insert with check (created_by = (select auth.uid()) and member_a = (select auth.uid()));

drop policy if exists pairs_update on public.pairs;
create policy pairs_update on public.pairs
  for update
  using ((select auth.uid()) in (member_a, member_b))
  with check ((select auth.uid()) in (member_a, member_b));

drop policy if exists tasks_insert on public.tasks;
create policy tasks_insert on public.tasks
  for insert with check (
    public.is_pair_member(pair_id)
    and assigner_id = (select auth.uid())
  );

drop policy if exists proposals_insert on public.deadline_proposals;
create policy proposals_insert on public.deadline_proposals
  for insert with check (
    proposed_by = (select auth.uid())
    and (select auth.uid()) = (select t.assignee_id from public.tasks t where t.id = task_id)
  );

drop policy if exists proposals_update on public.deadline_proposals;
create policy proposals_update on public.deadline_proposals
  for update
  using ((select auth.uid()) = (select t.assigner_id from public.tasks t where t.id = task_id))
  with check ((select auth.uid()) = (select t.assigner_id from public.tasks t where t.id = task_id));

drop policy if exists voice_notes_insert on public.voice_notes;
create policy voice_notes_insert on public.voice_notes
  for insert with check (
    public.is_pair_member(pair_id) and recorded_by = (select auth.uid())
  );

drop policy if exists voice_notes_delete on public.voice_notes;
create policy voice_notes_delete on public.voice_notes
  for delete using (recorded_by = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 3. Covering indexes for the remaining foreign keys.
-- ---------------------------------------------------------------------------
create index if not exists idx_proposals_proposed_by on public.deadline_proposals (proposed_by);
create index if not exists idx_pairs_created_by       on public.pairs (created_by);
create index if not exists idx_tasks_assigner         on public.tasks (assigner_id);
create index if not exists idx_voice_notes_recorded_by on public.voice_notes (recorded_by);
