-- Pester — host invite path (spec §3 "your invite code"). Onboarding's first
-- mover has no code to enter: they ARE the host. The app mints them a unique
-- code and opens a `waiting` pair to share; a joiner flips it to `active` via
-- join_pair (0002_rls.sql). Before this migration nothing created that row, so
-- the host code on S3 was a hardcoded facade that no one could actually join.

-- ---------------------------------------------------------------------------
-- create_invite — get-or-create the caller's open invite. Idempotent: returns
-- the existing waiting pair they host if any, else mints one. SECURITY DEFINER
-- so it may bypass the pairs INSERT policy, but auth.uid() still identifies the
-- caller and the free-tier trigger (0003) still fires on the insert.
-- ---------------------------------------------------------------------------
create or replace function public.create_invite()
returns public.pairs
language plpgsql
security definer
set search_path = public
as $$
declare
  uid      uuid := auth.uid();
  invite   public.pairs;
  new_code text;
  -- Ambiguous glyphs (I, O, 0, 1) omitted so a shared code is unmistakable.
  letters  text := 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  n_pairs  integer;
  -- Magnet palette in src/theme/tokens.ts order — per-pair identity color.
  palette  text[] := array['cobalt','teal','coral','plum','forest','amber'];
  i        integer;
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;

  -- Reuse an open invite the caller already hosts — never mint duplicates.
  select * into invite
  from public.pairs
  where created_by = uid and status = 'waiting' and member_b is null
  order by created_at
  limit 1;
  if found then
    return invite;
  end if;

  -- Next magnet color in palette order (by how many pairs they're already in).
  select count(*) into n_pairs
  from public.pairs
  where uid in (member_a, member_b);

  -- Mint a unique 6-char code: 3 letters + 3 digits, retry on collision.
  loop
    new_code := '';
    for i in 1..3 loop
      new_code := new_code || substr(letters, 1 + floor(random() * length(letters))::int, 1);
    end loop;
    new_code := new_code || lpad(floor(random() * 1000)::int::text, 3, '0');
    exit when not exists (select 1 from public.pairs where code = new_code);
  end loop;

  insert into public.pairs (code, created_by, member_a, member_b, magnet_color, status)
  values (new_code, uid, uid, null, palette[(n_pairs % 6) + 1], 'waiting')
  returning * into invite;   -- free-tier trigger may raise here for non-Pro users
  return invite;
end;
$$;

-- ---------------------------------------------------------------------------
-- discard_invite — remove an unused invite the caller hosts (e.g. they entered
-- someone else's code instead, so their own waiting pair is now dead weight and
-- would otherwise count against the free-tier 1-pair limit). There is no client
-- DELETE policy on pairs, so this SECURITY DEFINER path is the only way to drop
-- it. Scoped so a caller can only ever delete their OWN still-waiting invite.
-- ---------------------------------------------------------------------------
create or replace function public.discard_invite(pair_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;
  delete from public.pairs
  where id = pair_id
    and created_by = uid
    and status = 'waiting'
    and member_b is null;
end;
$$;

-- Callable by signed-in users only (same posture as join_pair, 0005/0006).
revoke execute on function public.create_invite()        from anon, public;
revoke execute on function public.discard_invite(uuid)   from anon, public;
grant  execute on function public.create_invite()        to authenticated, service_role;
grant  execute on function public.discard_invite(uuid)   to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Realtime — the host waits on S3 for member_b to join. Publish `pairs` so the
-- host's screen flips from "waiting" to the first-task hand-off the instant
-- join_pair sets status = 'active'. (tasks + proposals were already published
-- in 0001_init.sql.) REPLICA IDENTITY FULL so the UPDATE payload carries the
-- columns the client filters on.
-- ---------------------------------------------------------------------------
alter table public.pairs replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pairs'
  ) then
    alter publication supabase_realtime add table public.pairs;
  end if;
end
$$;
