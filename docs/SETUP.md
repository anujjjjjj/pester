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
migrations 0001–0008 applied, edge functions deployed, and `.env` wired with the
URL + anon key so the app runs on the real provider. See `supabase/README.md` →
"Live project". The rows below marked ⏳ are the remaining gates (each needs a
credential or dashboard toggle).

| Service | Status | Needed for | Notes |
|---|---|---|---|
| **Supabase project** | ✅ live | auth, Postgres, realtime | Provisioned; schema/RLS/functions deployed; `.env` set. |
| **Auth method** | ⚠️ code done | S2 sign-in / any live session | Client wired: native Apple + browser Google (`src/lib/auth.ts`). **Needs provider credentials** — see "OAuth setup" below. Anonymous sign-ins can stay enabled for dev. |
| **OpenAI API key** | ⚠️ | voice pipeline | Key is set, but the account is **out of quota** — `parse-voice` returns 429 `insufficient_quota`. Add OpenAI billing/credits (or swap the LLM). App falls back to a canned parse meanwhile (no crash). Whisper + one LLM call → `{task, assignee, due, priority}`. |
| **Nag cron** | ✅ live | escalation engine | `pester-nag-scheduler` scheduled every 15 min (Vault-backed bearer). Verify with `select * from cron.job_run_details order by start_time desc`. |
| **Expo Push / EAS** | ⚠️ code done | nag delivery, dev builds, TestFlight | Client wired (`src/lib/notifications.ts`). Needs `eas init` (sets `extra.eas.projectId`) + a dev build on a real device to mint a token; scheduler no-ops delivery without one. |
| **Paywall (RevenueCat)** | ⚠️ code done | Pro (unlimited pairs) | Client (`react-native-purchases`) + webhook (`revenuecat-webhook`, deployed) done. Needs RC account/keys + store products + `REVENUECAT_WEBHOOK_SECRET`. See "Paywall (RevenueCat)" below. |

## OAuth setup (Apple native + Google browser)

The client code is done (`src/lib/auth.ts`, wired into `app/signin.tsx`). Sign-in
stays mocked/walkable until the provider credentials below exist. Bundle id is
`com.pester.app` (app.json) — change it everywhere below if you own a different
reverse-domain. Redirect deep link is `pester://auth-callback`.

### Apple (native — `signInWithIdToken`)
1. **Apple Developer Program** membership ($99/yr).
2. Developer portal → **Identifiers → App ID** for `com.pester.app`, enable the
   **Sign in with Apple** capability.
3. Supabase → **Authentication → Providers → Apple** → enable, add `com.pester.app`
   to **Authorized Client IDs**. (Native token validation needs no client secret —
   Supabase checks the identity token's audience against that list.)
4. Only runs on a **real iOS device via a dev build** (not Expo Go / simulator).

### Google (browser — `signInWithOAuth`)
1. **Google Cloud** project → configure the **OAuth consent screen**.
2. **Credentials → Create OAuth client ID → Web application**. Authorized redirect
   URI: `https://hjcubnfwmcmanqvluxjy.supabase.co/auth/v1/callback`.
3. Supabase → **Authentication → Providers → Google** → enable, paste the Web
   client ID + secret.
4. Supabase → **Authentication → URL Configuration → Redirect URLs** → add
   `pester://auth-callback` (and, for Expo Go dev, the `exp://…` URL Metro prints).

### Verify
Sign in on the device → a row appears in `auth.users` (`provider` = apple/google,
not anonymous) and `public.users` is provisioned by the `handle_new_user` trigger.

## Paywall (RevenueCat)

Code is done: client `src/lib/purchases.ts` drives the branded `paywall.tsx`
(Go Pro + Restore); `revenuecat-webhook` edge function (deployed, `verify_jwt`
off) is server-authoritative for `users.is_pro`. One entitlement: **`pro`**.
Without an RC key the paywall unlocks locally (dev/mock), so nothing breaks pre-setup.

1. **RevenueCat account** → create the project; add **App Store** (and Play) apps.
2. **App Store Connect**: create the auto-renewing subscription product(s); link
   them in RC under an **Offering** whose current package is the Pro sub. Create an
   **Entitlement** `pro` attached to those products.
3. **API keys** → RC → API keys → copy the **public** app-specific keys into `.env`:
   `EXPO_PUBLIC_REVENUECAT_IOS_KEY`, `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`.
4. **Webhook** → RC → Integrations → Webhooks →
   URL `https://hjcubnfwmcmanqvluxjy.supabase.co/functions/v1/revenuecat-webhook`,
   set an **Authorization** header value, and store the same value server-side:
   `supabase secrets set REVENUECAT_WEBHOOK_SECRET=<that-value>`.
   (Until set, the webhook returns 500 "not configured" — verified.)
5. Needs a **dev build** on a real device to test purchases (StoreKit; sandbox account).

Client sets RevenueCat's `app_user_id` = Supabase uid, so the webhook flips the
right `users` row with no extra mapping. `setPro` stays as the dev/mock toggle.

## Data model (target, from spec §5 — not built yet)
```
users(id, name, avatar_url, expo_push_token, is_pro, created_at)
pairs(id, code, created_by, member_a, member_b, tone='playful',
      magnet_color, quiet_hours_start, quiet_hours_end,
      status: waiting|active|ended)   -- 'ended' = unpaired; history is kept
tasks(id, pair_id, assigner_id, assignee_id, text_as_spoken, parsed_title,
      due_at, priority, status: open|done|cancelled, done_at, created_at)
nags(id, task_id, step: nudge|firm|overdue|voice, scheduled_at, sent_at, tone)
deadline_proposals(id, task_id, proposed_by, new_due_at, status: pending|approved|declined)
voice_notes(id, pair_id, recorded_by, audio_url)   -- paid feature
```
A user may belong to MANY pairs. Realtime subscription on `tasks` per pair.
