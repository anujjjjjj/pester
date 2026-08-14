# Pester — Supabase backend

The auth + Postgres + realtime + edge-functions backend for Pester (spec §5 data
model, §4 nag engine). This directory is self-contained; the React Native/Expo
client lives outside it and maps 1:1 onto these tables (see
`src/domain/types.ts`).

## Layout

```
supabase/
├── config.toml                     # CLI project config (auth providers, functions, realtime)
├── migrations/
│   ├── 0001_init.sql               # schema (spec §5) + indexes + realtime publication
│   ├── 0002_rls.sql                # RLS: members-only access; is_pair_member() helper; transition triggers
│   ├── 0003_free_tier.sql          # free tier = 1 pair; is_pro unlocks unlimited (BEFORE INSERT trigger)
│   ├── 0004_auth_trigger.sql       # provision public.users on auth sign-up (handle_new_user)
│   ├── 0005_hardening.sql          # advisor fixes: function grants, (select auth.uid()) RLS, FK indexes
│   ├── 0006_function_grants_fix.sql# revoke EXECUTE from anon/authenticated by name (default-privilege grants)
│   ├── 0007_host_invite.sql        # create_invite()/discard_invite() + pairs in the realtime publication
│   └── 0008_soft_unpair.sql        # pairs.status gains 'ended' (unpair keeps history); end-is-final + no-tasks-in-ended triggers
├── functions/
│   ├── _shared/
│   │   ├── supabase.ts             # service-role client + CORS/json helpers
│   │   ├── push.ts                 # Expo push sender (shared by send-nag + nag-scheduler)
│   │   └── tone.ts                 # port of src/domain/tone.ts (nag copy) — keep in sync
│   ├── parse-voice/index.ts        # audio/text → Whisper → one LLM call → {task, assignee, due, priority}
│   ├── nag-scheduler/index.ts      # cron every ~15m: escalation ladder → nags rows → Expo push
│   ├── send-nag/index.ts           # thin HTTP wrapper over _shared/push.ts (done-loop, proposals)
│   └── pg_cron.sql                 # cron.schedule() → net.http_post → nag-scheduler
└── README.md
```

## Live project (provisioned)

A hosted project is up and all migrations + functions are deployed:

| | |
|---|---|
| **Project ref** | `hjcubnfwmcmanqvluxjy` (org `anuj.kabra2506's Org`, region ap-southeast-1) |
| **URL** | `https://hjcubnfwmcmanqvluxjy.supabase.co` |
| **Migrations** | `0001`–`0006` applied |
| **Edge functions** | `parse-voice`, `send-nag`, `nag-scheduler` — all ACTIVE (verify_jwt on) |
| **Client env** | `.env` holds the URL + anon key → app runs on the live provider |

**Remaining manual gates (need credentials/toggles I can't set):**
1. **Enable an auth method** — Dashboard → Authentication → Providers: turn on
   *Anonymous sign-ins* (fastest; `app/signin.tsx` already calls
   `signInAnonymously()`), or wire Apple/Google. Until then the live app boots to
   Welcome but can't establish a session.
2. **`OPENAI_API_KEY`** — `supabase secrets set OPENAI_API_KEY=…` so `parse-voice`
   can transcribe/parse. Without it the function returns a 500.
3. **Schedule the nag cron** — run `functions/pg_cron.sql` in the SQL editor with
   the real project ref + service-role key. (Not scheduled yet.)
4. **Push tokens** — add `expo-notifications` on the client and write
   `users.expo_push_token`; the scheduler no-ops delivery without a token.

## Run locally

```bash
supabase start                 # boots Postgres + Studio + edge runtime (Docker)
supabase db reset              # re-applies all migrations from scratch (seeds a clean DB)
supabase functions serve       # serves edge functions with hot reload
# serve a single one:
supabase functions serve nag-scheduler --no-verify-jwt
```

Studio: http://localhost:54323 · API: http://localhost:54321

Invoke a function locally:

```bash
curl -i -X POST http://localhost:54321/functions/v1/parse-voice \
  -H "Authorization: Bearer $SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"transcript":"remind Aisha to book the dentist before Friday","pair_id":"<uuid>"}'
```

## Deploy

```bash
supabase link --project-ref <PROJECT_REF>
supabase db push                       # apply migrations to the hosted DB
supabase functions deploy parse-voice
supabase functions deploy nag-scheduler
supabase functions deploy send-nag
```

Then run `functions/pg_cron.sql` once in the SQL editor (fill in the project ref
+ service-role key placeholders) to start the 15-minute nag cron.

## Secrets & env vars

Set with `supabase secrets set KEY=value` (hosted) or a local `.env` /
`supabase/.env` for `functions serve`. `SUPABASE_URL` and
`SUPABASE_SERVICE_ROLE_KEY` are injected automatically in the hosted edge
runtime.

| Var | Used by | Purpose | Source (see docs/SETUP.md external-services table) |
|---|---|---|---|
| `OPENAI_API_KEY` | parse-voice | Whisper transcription + gpt-4o-mini parse | OpenAI API key |
| `SUPABASE_URL` | all functions | project URL | auto in prod; local stack URL otherwise |
| `SUPABASE_SERVICE_ROLE_KEY` | all functions, pg_cron | RLS-bypass server client | Settings → API |
| `SUPABASE_AUTH_APPLE_CLIENT_ID` / `SUPABASE_AUTH_APPLE_SECRET` | auth (config.toml) | Apple sign-in (S2) | Apple Developer account |
| `SUPABASE_AUTH_GOOGLE_CLIENT_ID` / `SUPABASE_AUTH_GOOGLE_SECRET` | auth (config.toml) | Google sign-in (S2) | Google OAuth client |

Expo Push needs no server key — messages POST to `https://exp.host/--/api/v2/push/send`
with the recipient's `users.expo_push_token`. (EAS project + dev build are needed
on the client side for tokens; see docs/SETUP.md.)

## Design notes

- **RLS core rule (spec §5):** every table has RLS; pair-scoped tables gate on
  `is_pair_member(pair uuid)` (SECURITY DEFINER, STABLE) so a user only sees rows
  for pairs they're `member_a`/`member_b` of. `users` is visible to people you
  share a pair with via `shares_pair_with()`.
- **Who-can-do-what:** RLS can't diff old/new columns, so authority rules are
  triggers: `enforce_task_transition` (only assignee marks done → stamps
  `done_at`; only assigner cancels) and proposal insert/update policies (only the
  assignee proposes; only the assigner approves/declines). Joining a waiting pair
  by code uses the `join_pair(code)` SECURITY DEFINER RPC.
- **Free tier (spec §5):** `enforce_free_tier_pair_limit` BEFORE INSERT on
  `pairs` rejects a 2nd pair for a non-Pro creator. Mirrored client-side (S5 → Pro
  paywall); DB is source of truth.
- **Nag timing (spec §4):** `nag-scheduler` mirrors
  `src/domain/heat.ts::nagSchedule` — nudge at creation+2h and T−2 days, firm on
  the due morning, overdue daily at 9am, voice only when the pair has a recorded
  note AND tone = full_guilt. Deduped per (step, calendar day); quiet hours skip
  the send until the window closes.
- **Never guess the assignee (spec S7):** `parse-voice` returns `assignee: null`
  when the WHO is ambiguous/missing and validates any id against the pair roster,
  so the app renders an unresolved (dashed) chip → person picker.

## Follow-ups / assumptions

- **Timezone:** "9am local" and quiet-hours are evaluated in **UTC** — there is no
  per-pair timezone column yet. Add `pairs.timezone` and thread it through
  `nag-scheduler` (`morningOf`, `inQuietHours`) for true local behavior.
- **join_pair vs. RLS:** joining a waiting pair is done through the `join_pair`
  RPC because a not-yet-member can't pass the `pairs` UPDATE `USING` clause.
- **Voice storage:** `voice_notes.audio_url` assumes a Storage bucket; create one
  (e.g. `voice-notes`) with member-scoped access when the paid feature ships.
- **Done-loop / proposal pushes:** these are triggered by the app after it writes
  the status/proposal change, calling `send-nag` (or a DB trigger could enqueue
  them). Kept app-driven for now to keep write authority in one place.
- **Stale push tokens:** on `DeviceNotRegistered` from Expo, clear
  `users.expo_push_token`. Not yet automated in `send-nag`.
- **`join_pair` is wired:** `supabaseProvider.joinPair(code)` calls
  `rpc('join_pair', { invite_code })`, and `app/pair.tsx`'s "enter their code"
  path uses it (live only; the mock keeps the walkable "Aisha" flow). `addPair()`
  still handles the host/mint side (creating a waiting pair) — minting a real
  invite code for the host in onboarding is the remaining pairing follow-up.
- **Remaining advisor WARNs are intentional:** `is_pair_member` /
  `shares_pair_with` must be `EXECUTE`-able by `authenticated` (RLS policies call
  them); `join_pair` is a deliberate RPC. `pg_net` sitting in `public` is a
  namespace-hygiene note only (used by the service-role cron) — left in place to
  avoid a risky `alter extension … set schema`.
- **Session persistence:** the client keeps the auth session in memory
  (`persistSession: false`) to avoid an AsyncStorage native dep. Add
  `@react-native-async-storage/async-storage` as `auth.storage` to persist across
  app restarts (otherwise anonymous sign-in mints a fresh user each launch).
```
