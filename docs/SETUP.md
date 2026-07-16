# Setup, running & testing

## Install
```
npm install
```

## Running the app

### iOS simulator (works today, no extra setup)
```
npx expo start        # then press i
# or
npx expo start --ios  # boots a simulator + installs the matching Expo Go
```
The Expo CLI side-loads an SDK-57 build of Expo Go into the simulator, so it runs
even though public Expo Go doesn't support SDK 57 yet.

### Physical iPhone — Expo Go does NOT work
The public App Store Expo Go is behind SDK 57, so scanning the QR gives
**"project is incompatible with this version of Expo Go"** even when Expo Go is
fully updated. Two options:
- **Development build** (recommended, and required later for auth/push/voice):
  ```
  npx expo run:ios --device
  ```
  Needs: iPhone plugged into the Mac, Developer Mode enabled
  (Settings → Privacy & Security → Developer Mode), and an Apple ID for signing
  (a free personal team gives 7-day provisioning — fine for testing).
- Or just use the simulator for UI work.

### Tunnel mode (needed on restricted / corporate Wi-Fi)
On networks with client isolation (e.g. office Wi-Fi), a phone can't reach Metro
over the LAN → **"you are not connected to the internet"** in Expo Go. Use the
tunnel, which relays over the internet:
```
npx expo start --tunnel
```
`@expo/ngrok` is required and is installed **globally** (a project-level install
hits an ERESOLVE peer conflict with React 19 — don't add it to package.json).
The tunnel subdomain changes every run.

## Verifying changes without a device
- Typecheck: `npx tsc --noEmit`
- Bundle/import check: `npx expo export --platform ios --output-dir /tmp/pester-export`
- **Driving the running app headlessly:** there's no `idb`/`cliclick` and Terminal
  lacks macOS accessibility permission, so taps can't be automated. Navigate via
  expo-router deep links instead:
  ```
  xcrun simctl openurl <UDID> "exp://<host>:8081/--/pair"
  xcrun simctl io <UDID> screenshot out.png
  ```
  New route files are only picked up by a fresh Metro started **without** `CI=1`
  (CI mode disables file watching). Cold-launch Expo Go (terminate + openurl) to
  force a fresh bundle after adding a route.

---

## External services

The **Supabase project is now provisioned and live** (`hjcubnfwmcmanqvluxjy`):
migrations 0001–0006 applied, edge functions deployed, and `.env` wired with the
URL + anon key so the app runs on the real provider. See `supabase/README.md` →
"Live project". The rows below marked ⏳ are the remaining gates (each needs a
credential or dashboard toggle).

| Service | Status | Needed for | Notes |
|---|---|---|---|
| **Supabase project** | ✅ live | auth, Postgres, realtime | Provisioned; schema/RLS/functions deployed; `.env` set. |
| **Auth method** | ⏳ | S2 sign-in / any live session | Fastest: enable **Anonymous sign-ins** (signin.tsx already calls it). Or wire Apple + Google (OAuth-only, no email/password in v1). |
| **OpenAI API key** | ⚠️ | voice pipeline | Key is set, but the account is **out of quota** — `parse-voice` returns 429 `insufficient_quota`. Add OpenAI billing/credits (or swap the LLM). App falls back to a canned parse meanwhile (no crash). Whisper + one LLM call → `{task, assignee, due, priority}`. |
| **Nag cron** | ⏳ | escalation engine | Run `supabase/functions/pg_cron.sql` (project ref + service-role key) to start the 15-min schedule. |
| **Expo Push / EAS** | ⏳ | nag delivery, dev builds, TestFlight | `expo-notifications` → `users.expo_push_token`. Scheduler no-ops delivery without a token. |
| **Paywall (RevenueCat/StoreKit?)** | ⏳ | Pro (unlimited pairs) | Decision pending. `is_pro` is the flag it flips. Free tier = 1 pair (DB-enforced). |

## Data model (target, from spec §5 — not built yet)
```
users(id, name, avatar_url, expo_push_token, is_pro, created_at)
pairs(id, code, created_by, member_a, member_b, tone='playful',
      magnet_color, quiet_hours_start, quiet_hours_end, status: waiting|active)
tasks(id, pair_id, assigner_id, assignee_id, text_as_spoken, parsed_title,
      due_at, priority, status: open|done|cancelled, done_at, created_at)
nags(id, task_id, step: nudge|firm|overdue|voice, scheduled_at, sent_at, tone)
deadline_proposals(id, task_id, proposed_by, new_due_at, status: pending|approved|declined)
voice_notes(id, pair_id, recorded_by, audio_url)   -- paid feature
```
A user may belong to MANY pairs. Realtime subscription on `tasks` per pair.
