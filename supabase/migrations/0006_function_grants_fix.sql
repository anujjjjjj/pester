-- Pester — corrective grants. 0005 revoked EXECUTE from PUBLIC, but Supabase
-- also grants it explicitly to anon/authenticated via default privileges, so
-- those grants survived. Revoke them by role name. (0005 has since been updated
-- to do this directly, so a fresh `db reset` needs neither step twice — these
-- revokes are idempotent.)
revoke execute on function public.enforce_free_tier_pair_limit() from anon, authenticated;
revoke execute on function public.enforce_task_transition()      from anon, authenticated;
revoke execute on function public.handle_new_user()              from anon, authenticated;
revoke execute on function public.is_pair_member(uuid)   from anon;
revoke execute on function public.shares_pair_with(uuid) from anon;
revoke execute on function public.join_pair(text)        from anon;
