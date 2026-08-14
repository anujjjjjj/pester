# Build status

Snapshot of what's done and what's pending. Update this as you go — it's the
handoff doc between sessions.

Build order reference (spec §6):
1. Shell + fonts + tokens + core components
2. Auth (Apple/Google via Supabase) + pairing S1–S3 incl. waiting state
3. Task CRUD + Home + Detail (typed input first)
4. Voice capture → Whisper → parse → ParsedChips confirm
5. Nag engine: scheduled pushes, escalation, done-loop, renegotiation
6. Tone system + settings; polish
7. TestFlight with one real pair

---

## 🧾 Changelog / audit log

Newest first. Each entry = one commit on `main`; ✅ = verified this session, ⚠️ =
code complete but blocked on external credential/build to run live.

### 2026-08-08 — Unpair is a soft delete (`0008_soft_unpair`)
- **What:** unpair used to `DELETE` the `pairs` row, which cascaded through
  `tasks.pair_id` and wiped the shared history — and was dead code anyway (no
  `pairs_delete` RLS policy exists, so it silently hit 0 rows). Now `PairStatus`
  gains `'ended'` and unpair does `UPDATE pairs SET status='ended'`, which the
  existing `pairs_update` policy already permits. Both members keep read access,
  so the history survives.
- **Everything that had to follow the status change:**
  - `activePairs()` already hid ended pairs from the lists, but tasks were keyed
    only on `status='open'` — new selector `tasksInActivePairs()` (AppStore) is
    now the base for both Home tabs, so an ended pair's tasks leave the fridge.
  - `nag-scheduler` joined `pairs` without reading its status → it would have
    nagged forever after an unpair. Now selects `pairs.status` and skips
    non-active pairs (new `skipped_ended` counter in the run summary).
  - Free-tier count excludes `'ended'`, so unpairing frees the slot instead of
    permanently consuming it.
  - New trigger `trg_pair_end_is_final`: `'ended'` is one-way from the client.
    Without it a free user could end a pair and flip it back to `'active'`,
    never passing the INSERT-time free-tier trigger → 2 live pairs for free.
    service_role/admin connections keep an escape hatch.
  - New trigger `trg_task_pair_active`: no new tasks in an ended pair.
    `tasks_insert` only checks membership, and membership survives the soft
    delete, so the DB (not just the client filter) has to say no.
- **Verified:** typecheck ✅, bundle export ✅, migration applied live ✅.
  Exercised against the live DB as a real member (rolled back after): member can
  end ✅, reopen blocked ✅, task insert into ended pair blocked ✅, pair + task
  history still readable ✅, free user refused a 2nd pair while one is active ✅
  and allowed a fresh invite after ending ✅. `nag-scheduler` redeployed (v3,
  ACTIVE) and invoked — returns `skipped_ended` ✅.
- ⚠️ **Known limit:** the *counterpart's* app doesn't learn about the unpair
  until it reloads — AppStore has no global realtime subscription (it reloads on
  mount + auth change only), so this is the same staleness as any other
  cross-device change, not new to this work.

### 2026-07-17 — Paywall = RevenueCat
- **What:** `src/lib/purchases.ts` (configure with Supabase uid, purchase/restore,
  graceful no-op without key); `store.goPro`/`restorePurchases`; `paywall.tsx` runs the
  real purchase with a local-unlock fallback + Restore link; edge function
  `revenuecat-webhook` flips `users.is_pro` (event-type → on/off, keyed by app_user_id);
  `.env.example` gains the RC public keys. Installed `react-native-purchases` (autolinks).
- **Verified:** typecheck ✅, bundle export ✅, webhook deployed + reachable (returns the
  auth guard until `REVENUECAT_WEBHOOK_SECRET` is set) ✅.
- ⚠️ **Blocked on:** RC account + public keys, store products/offering + `pro` entitlement,
  `REVENUECAT_WEBHOOK_SECRET`, dev build. Checklist in SETUP.md → "Paywall (RevenueCat)".

### 2026-07-17 — OAuth sign-in (`060f6de`)
- **What:** native Apple (`expo-apple-authentication` → `signInWithIdToken`) +
  browser Google (`signInWithOAuth` + `expo-web-browser` → `pester://auth-callback`)
  in `src/lib/auth.ts`; `signin.tsx` calls the real flows; `app.json` gains
  `usesAppleSignIn`, the plugins, and bundle id `com.pester.app`.
- **Verified:** typecheck ✅, bundle export ✅.
- ⚠️ **Blocked on:** Apple Developer + Google Cloud credentials → Supabase providers
  (checklist in SETUP.md → "OAuth setup"); Apple needs a real-device dev build.

### 2026-07-17 — Push notifications (`e264e65`)
- **What:** `src/lib/notifications.ts` (permission + Expo-token fetch, projectId-guarded,
  never throws); `provider.setPushToken` / `store.registerPush` persist to
  `users.expo_push_token`; S4 ALLOW card + Settings toggle wired; `expo-notifications`
  plugin + `expo-notifications`/`expo-device` installed.
- **Verified:** typecheck ✅, bundle export ✅, RLS write to `expo_push_token` live ✅
  (test token cleaned up).
- ⚠️ **Blocked on:** `eas init` (projectId) + real-device dev build to mint a token.

### 2026-07-16 — Session persistence + nag cron prep (`96681ef`, `021ac28`)
- **What:** AsyncStorage wired as `auth.storage` (`persistSession:true`) in
  `src/lib/supabase.ts`; `pg_cron.sql` reworked to read the service_role bearer from
  Vault (no secret inlined) with the real project ref.
- **Verified:** typecheck ✅, bundle export ✅; Vault/pg_cron/pg_net extensions enabled ✅.
- **Follow-up (done since):** operator ran the Vault + schedule steps →
  `pester-nag-scheduler` active every 15 min ✅ (confirmed via `cron.job`).

### 2026-07-16 — Host invite path + live voice-parse fix (`3ce211a`)
- **What:** migration `0007_host_invite` (`create_invite`/`discard_invite` + `pairs`
  realtime); `createInvite`/`discardInvite`/`reload` through provider + store;
  `pair.tsx` mints a real code, shares it, flips live on join. `home.tsx` `capture()`
  passes transcript + pair id to `parseVoice` (was empty `{}` → live 400) with a
  local fallback.
- **Verified:** typecheck ✅, bundle export ✅, **two-simulator live pair** (`JKT-215`
  minted → joined → `active` with both members) ✅.
- ⚠️ **Note:** live voice parse blocked by OpenAI 429 `insufficient_quota` (parked).

---

## ✅ Done

### Step 1 — shell + components (complete)
- Expo Router shell, Figtree fonts loaded in `app/_layout.tsx`, splash gated on fonts.
- `src/theme/tokens.ts` — every locked design token from spec §1.
- `src/hooks/useReduceMotion.ts` — accessibility hook.
- **All components** in `src/components/` (see ARCHITECTURE.md for the list):
  StickyTask, PatienceMeter, BigButton, MicButton, ParsedChip, ToneSelector,
  NagLadder, Tabs, CodeSticky, CodeInput, VoiceSheet, ProgressDots, Caret.
- Dev gallery at `app/dev/components.tsx` (route `/dev/components`) renders every
  component in every state.

### Step 2 (UI only) — onboarding S1–S4 (complete, mocked)
- `app/index.tsx` — **S1 Welcome** (hero sticky, two CTAs; "invite code" → `pair?mode=code`).
- `app/signin.tsx` — **S2 Sign in** (Apple dark button + Google white pill; OAuth-only, mocked → advances to pair).
- `app/pair.tsx` — **S3 Pair up** (CodeSticky, WhatsApp share, CodeInput, waiting state). Live: mints the host's real code via `createInvite` on mount, shares it, and a `pairs` realtime sub flips to first-task when member_b joins; joining "theirs" fires `join_pair` + discards the host's own invite. Mock: any 6 chars → paired with "Aisha".
- `app/first-task.tsx` — **S4 First task** (transcript+caret, ParsedChips, mic reveals task on release, notif card gated to after-task). Has a `demo=1` param that starts in the populated state for previewing.

### Step 3 — domain + store + data layer (complete)
- `src/domain/` — `types.ts` (schema-mirroring model, the frontend↔backend contract),
  `format.ts` (relative time / due labels), `heat.ts` (task heat, days-overdue,
  nag-ladder projection of spec §4), `tone.ts` (3 tones × each step notification copy).
- `src/data/` — `DataProvider` interface + `mockProvider` (seeded multi-pair Pro
  account, walkable today) + `supabaseProvider` (real, dormant until env is set) +
  `index.ts` picker. `src/lib/supabase.ts` loads the client via an obfuscated require
  so the bundle never hard-depends on the not-yet-installed package.
- `src/store/AppStore.tsx` — Context + actions (create/done/cancel task, propose &
  resolve deadline, add/update/unpair, toggle Pro, parseVoice) + pure selectors
  (`counterpartId`, `canAddPair`, `sortByUrgency`). Wrapped around the router in `_layout.tsx`.

### Step 4 — screens S5–S8 + paywall (complete, mock-backed)
- `app/home.tsx` — **S5 Home "The Fridge"**: For me / By me `Tabs` with live counts,
  per-pair filter chips (magnet dots, only at 2+ pairs), overdue-first sort, dynamic
  count kicker, empty state, "+ Add someone" (paywall-gated), mic → VoiceSheet.
- **S7 VoiceSheet** wired inside Home (`VoiceFlow`): hold-to-capture → parse → editable
  ParsedChips, unresolved WHO opens `PersonPicker` (never guesses), typing fallback,
  "Put it on the fridge" creates the task.
- `app/task/[id].tsx` — **S6 Task detail "The Nag Ladder"**: 21px spoken note (overdue
  variant + stamp), `NagLadder` from `buildNagLadder`, `ToneSelector` (writes pair tone),
  "Done — tell X ✓" (mint, fires the done-loop copy), "Ask for more time" → deadline
  proposal, assigner-side approve/decline card, cancel.
- `app/settings/index.tsx` + `app/settings/[pairId].tsx` — **S8 Settings**: account
  (name, notifications, Pro toggle, sign out, delete) + per-pair (tone, magnet,
  quiet-hours presets, record-my-voice [Pro-gated], unpair).
- `app/paywall.tsx` — **Pro paywall**: reached when a free user adds a 2nd pair;
  "Go Pro" flips `is_pro` and continues to pairing.
- New components: `PersonPicker`; `VoiceSheet` gained additive `overlay`/`footer` slots.

### Step 5 — Supabase backend (LIVE — provisioned + deployed)
Hosted project `hjcubnfwmcmanqvluxjy` (`https://hjcubnfwmcmanqvluxjy.supabase.co`,
org `anuj.kabra2506's Org`, ap-southeast-1). See `supabase/README.md` → "Live project".
- `supabase/migrations/` **applied 0001–0008**: `0001_init` (schema §5, FKs, indexes,
  realtime on `tasks`+`deadline_proposals`), `0002_rls` (members-only RLS via
  `is_pair_member()`, task-transition + proposal authority, `join_pair(code)` RPC),
  `0003_free_tier` (1-active-pair trigger for non-Pro), **`0004_auth_trigger`**
  (`handle_new_user` provisions `public.users` on OAuth/anon sign-up — this closed a
  gap: nothing populated the profile row before), **`0005_hardening`** + **`0006`**
  (advisor fixes: locked-down function EXECUTE grants, `(select auth.uid())` RLS,
  covering FK indexes), **`0008_soft_unpair`** (pairs gain an `'ended'` status so
  unpair keeps task history; end-is-final + no-tasks-in-ended-pair triggers;
  free-tier count skips ended), **`0007_host_invite`** (`create_invite()` get-or-creates the
  host's waiting pair with a minted unique code + magnet color; `discard_invite()`
  drops it if the host joins someone else's code instead; `pairs` added to realtime so
  S3 flips live when member_b joins). Verified live end-to-end across two simulators —
  host minted `JKT-215`, joiner entered it, pair flipped `active`.
- `supabase/functions/` **deployed ACTIVE**: `parse-voice`, `nag-scheduler`, `send-nag`,
  `revenuecat-webhook` (verify_jwt off — RevenueCat authenticates via the shared secret).
  Extracted the Expo sender into `_shared/push.ts` (was imported from
  `send-nag/index.ts`, which double-invoked `Deno.serve` in the scheduler isolate — a
  latent bug, now fixed). `_shared/tone.ts` stays a verbatim port of `src/domain/tone.ts`.
- **Client wired live**: `@supabase/supabase-js` installed; `src/lib/supabase.ts` now
  imports it statically (the old obfuscated `require` kept Metro from bundling it, so the
  client would never have constructed); `src/data/database.types.ts` generated from the
  live schema; `.env` holds URL + anon key so `src/data/index.ts` selects the Supabase
  provider. `supabaseProvider.load()` tolerates no-session (empty snapshot, no boot hang);
  `AppStore` reloads on `onAuthStateChange`; `app/signin.tsx` establishes a real session
  via `signInAnonymously()` when configured.
- Security advisors: all anon/trigger-function exposures revoked; the 3 remaining WARNs
  (`is_pair_member`/`shares_pair_with`/`join_pair` executable by `authenticated`, `pg_net`
  in `public`) are intentional (see supabase/README.md follow-ups). Typecheck + `expo export` green.

---

## 🔌 Pending — remaining activation gates (need credentials/toggles)
The backend is live but a few steps need secrets/toggles I can't set:
1. **OAuth** — client wired ✅: native Apple (`expo-apple-authentication` →
   `signInWithIdToken`) + browser Google (`signInWithOAuth` + `expo-web-browser`) in
   `src/lib/auth.ts`, hooked into `app/signin.tsx`; app.json has `usesAppleSignIn`, the
   plugins, and bundle id `com.pester.app`. **Needs provider credentials** (Apple Developer +
   Google Cloud → Supabase providers) — full checklist in `docs/SETUP.md` → "OAuth setup".
   Anonymous sign-in still works as the dev bootstrap until then.
2. **`OPENAI_API_KEY`** — set, but the OpenAI account is **out of quota** (`parse-voice`
   returns 429 `insufficient_quota`). Add billing/credits on the OpenAI side, or swap the
   LLM call to another provider. Until then `home.tsx` `capture()` falls back to a local
   canned parse so the flow stays walkable (no crash).
3. ~~Schedule the nag cron~~ ✅ done — `pester-nag-scheduler` is scheduled every 15 min
   (`cron.job` active=true), service_role bearer stored in Vault, `nag-scheduler` reached via
   `pg_net`. Verify fires with `select * from cron.job_run_details order by start_time desc`.
   (Delivery still needs push tokens — see #4.)
4. **Push** — client wired ✅: `expo-notifications`+`expo-device` installed, `expo-notifications`
   config plugin added, `src/lib/notifications.ts` requests permission + fetches the Expo
   token, `provider.setPushToken`/`store.registerPush` persist it to `users.expo_push_token`
   (RLS write verified live), hooked to the S4 ALLOW card + Settings toggle. **Blocked on an
   EAS projectId** — `getExpoPushTokenAsync` returns `no_project` until `eas init` sets
   `extra.eas.projectId`; also needs a dev build on a real device (no token on simulator/Expo
   Go). Still TODO: `expo-audio` recording for the voice pipeline & paid voice notes (parked
   with voice — OpenAI quota).
5. ~~Wire `join_pair` client-side~~ ✅ done — `supabaseProvider.joinPair()` + store
   action + `app/pair.tsx` call `rpc('join_pair')` (live only). ~~Mint a real host invite
   code in onboarding~~ ✅ done (`0007_host_invite` + `createInvite`/`discardInvite`;
   `pair.tsx` mints on mount, shares it, and flips live via a `pairs` realtime sub).
6. ~~Persist sessions~~ ✅ done — `@react-native-async-storage/async-storage` installed and
   wired as `auth.storage` (`persistSession:true`) in `src/lib/supabase.ts`; sessions now
   survive app restarts (needs a dev build / device to observe — native module).
7. Consider `pairs.timezone` (scheduler treats 9am/quiet-hours as UTC — see supabase/README.md).
8. **Paywall = RevenueCat** (decided). Single `pro` entitlement → webhook edge function
   flips `users.is_pro` (existing free-tier trigger + UI unchanged). Client via
   `react-native-purchases` driving the existing branded `paywall.tsx` (not RC's prebuilt
   UI). Blocked on: RC account + API keys, store products (App Store Connect / Play), and a
   dev build. See SETUP.md → "Paywall (RevenueCat)".

## 📱 Pending — delivery
- Development build for physical devices (SDK 57 not on public Expo Go — see SETUP.md).
- TestFlight with one real pair (step 7).

---

## Decisions still needed from the product owner
- ~~Pro/paywall provider~~ ✅ **RevenueCat** (2026-07-17).
- Confirm OAuth providers final (Apple + Google assumed).

## Notes / tech debt
- **MicButton** mic glyph is drawn from Views (dependency-free). For pixel-faithful
  icons, add `react-native-svg` + the spec's path later.
- **StickyTask** gained `showMeta` (hide due+meter, for the Welcome hero) and
  `rotate` (override rotation) props — backward compatible.
- `app/first-task.tsx` `demo=1` param is a dev preview hook; remove or keep as you like.
- **`app/home.tsx` is now the full S5** (the old stub is gone). Onboarding's
  `first-task` still `router.replace('/home')`s onto it; the fridge is pre-seeded
  by the mock provider so it's never empty (the S4 task isn't persisted into the
  store yet — wire `app.createTask` into first-task if you want continuity).
- **Mock seed** (`src/data/mockProvider.ts`) is a **Pro** account with 3 pairs so the
  multi-pair fridge shows by default. Flip Pro off in Settings to exercise the
  free-tier + paywall path (1-pair limit is enforced by `canAddPair`).
- **Renegotiation** approve/decline is implemented on both sides, but the full loop
  needs two accounts (a single mock user can't act as the counterpart). The
  assignee→propose→pending path is fully walkable solo.
- Scheduler timing in `heat.ts::nagSchedule` and `supabase/functions/nag-scheduler`
  are intentionally parallel — change both if you change the ladder.
