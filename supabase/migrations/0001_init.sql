-- Pester — initial schema (spec §5 DATA MODEL).
-- A user may belong to MANY pairs. One member assigns tasks; the app nags the
-- assignee with escalating reminders (spec §4) until done/cancelled.
-- Column names mirror src/domain/types.ts 1:1 so the client maps directly.

create extension if not exists "pgcrypto";      -- gen_random_uuid()
create extension if not exists "pg_cron";        -- nag scheduler (see pg_cron.sql)
create extension if not exists "pg_net";         -- cron -> edge function http_post

-- ---------------------------------------------------------------------------
-- users — profile row, 1:1 with auth.users. Populated on first sign-in.
-- ---------------------------------------------------------------------------
create table if not exists public.users (
  id              uuid primary key references auth.users (id) on delete cascade,
  name            text,
  avatar_url      text,
  expo_push_token text,                                  -- null until push granted
  is_pro          boolean     not null default false,    -- Pro unlocks unlimited pairs
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- pairs — a 1-to-1 relationship with its own tone + magnet color.
-- status waiting -> active once member_b joins via the invite code.
-- ---------------------------------------------------------------------------
create table if not exists public.pairs (
  id                uuid        primary key default gen_random_uuid(),
  code              text        not null unique,                 -- invite code, e.g. "FRJ-482"
  created_by        uuid        not null references public.users (id) on delete cascade,
  member_a          uuid        not null references public.users (id) on delete cascade,
  member_b          uuid        references public.users (id) on delete set null,  -- null while waiting
  tone              text        not null default 'playful'
                      check (tone in ('gentle', 'playful', 'full_guilt')),
  magnet_color      text,                                        -- MagnetName (cobalt|teal|coral|plum|forest|amber)
  quiet_hours_start text,                                        -- local "HH:mm"; nags pause inside window
  quiet_hours_end   text,
  status            text        not null default 'waiting'
                      check (status in ('waiting', 'active')),
  created_at        timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- tasks — a single assigned thing. text_as_spoken is verbatim (spec §1);
-- parsed_title is the short LLM noun phrase used in chips/lists.
-- ---------------------------------------------------------------------------
create table if not exists public.tasks (
  id             uuid        primary key default gen_random_uuid(),
  pair_id        uuid        not null references public.pairs (id) on delete cascade,
  assigner_id    uuid        not null references public.users (id) on delete cascade,
  assignee_id    uuid        not null references public.users (id) on delete cascade,
  text_as_spoken text        not null,
  parsed_title   text        not null,
  due_at         timestamptz,                                    -- null if no deadline parsed
  priority       text        not null default 'normal'
                   check (priority in ('normal', 'high')),
  status         text        not null default 'open'
                   check (status in ('open', 'done', 'cancelled')),
  done_at        timestamptz,
  created_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- nags — one row per fired/scheduled escalation rung (spec §4).
-- The scheduler inserts a row (sent_at null), then stamps sent_at on delivery.
-- ---------------------------------------------------------------------------
create table if not exists public.nags (
  id           uuid        primary key default gen_random_uuid(),
  task_id      uuid        not null references public.tasks (id) on delete cascade,
  step         text        not null
                 check (step in ('nudge', 'firm', 'overdue', 'voice')),
  scheduled_at timestamptz not null,
  sent_at      timestamptz,
  tone         text        not null
                 check (tone in ('gentle', 'playful', 'full_guilt'))
);

-- ---------------------------------------------------------------------------
-- deadline_proposals — renegotiation / snooze (spec S6 "Ask for more time").
-- Assignee proposes; assigner approves/declines (pressure-release valve).
-- ---------------------------------------------------------------------------
create table if not exists public.deadline_proposals (
  id          uuid        primary key default gen_random_uuid(),
  task_id     uuid        not null references public.tasks (id) on delete cascade,
  proposed_by uuid        not null references public.users (id) on delete cascade,
  new_due_at  timestamptz not null,
  status      text        not null default 'pending'
                check (status in ('pending', 'approved', 'declined')),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- voice_notes — recorded reminder for the "voice" nag rung. Paid feature;
-- only used when the pair has a note AND tone = full_guilt (spec §4).
-- ---------------------------------------------------------------------------
create table if not exists public.voice_notes (
  id          uuid        primary key default gen_random_uuid(),
  pair_id     uuid        not null references public.pairs (id) on delete cascade,
  recorded_by uuid        not null references public.users (id) on delete cascade,
  audio_url   text        not null,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Indexes — hot query paths.
-- ---------------------------------------------------------------------------
create index if not exists idx_tasks_pair_id       on public.tasks (pair_id);
create index if not exists idx_tasks_assignee      on public.tasks (assignee_id);
create index if not exists idx_tasks_open          on public.tasks (status) where status = 'open';
create index if not exists idx_pairs_code          on public.pairs (code);
create index if not exists idx_pairs_member_a      on public.pairs (member_a);
create index if not exists idx_pairs_member_b      on public.pairs (member_b);
-- Scheduler scan: unsent nags ordered by due time.
create index if not exists idx_nags_due            on public.nags (scheduled_at) where sent_at is null;
create index if not exists idx_nags_task           on public.nags (task_id);
create index if not exists idx_proposals_task       on public.deadline_proposals (task_id);
create index if not exists idx_proposals_pending    on public.deadline_proposals (status) where status = 'pending';
create index if not exists idx_voice_notes_pair    on public.voice_notes (pair_id);

-- ---------------------------------------------------------------------------
-- Realtime — clients subscribe to task changes per pair (spec §5).
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tasks'
  ) then
    alter publication supabase_realtime add table public.tasks;
  end if;
  -- Proposals also drive live UI (approve/decline banners).
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'deadline_proposals'
  ) then
    alter publication supabase_realtime add table public.deadline_proposals;
  end if;
end
$$;
