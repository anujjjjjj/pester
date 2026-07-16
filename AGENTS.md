# Pester — agent guide

Pester is a React Native + Expo app: people pair 1-to-1 via invite codes, one
assigns tasks (voice/text), and the app nags the assignee with escalating
reminders until done. A user can be in many pairs (mum, sister, partner), each
with its own tone and magnet color. Free tier = 1 pair; Pro = unlimited.

**`spec.md` is the product + design source of truth. Read it before building any
screen or component.** `design.html` and `onboarding.html` are the visual
reference mockups the build must match.

## Read these before starting
- **`docs/STATUS.md`** — what's built, what's pending, build-order progress. Start here.
- **`docs/ARCHITECTURE.md`** — how the code is organized (tokens, components, routing).
- **`docs/SETUP.md`** — external services still needed + how to run/test (important gotchas).

## Expo HAS CHANGED
This is **Expo SDK 57 / React 19 / React Native 0.86**. APIs differ from older
Expo. Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/
before writing any code that touches Expo/RN APIs.

## Non-negotiable conventions
1. **All style values come from `src/theme/tokens.ts`.** No hardcoded hex, font
   size, radius, border width, rotation, or spacing anywhere else. A literal
   style value in a component/screen is a bug. Add a token instead.
2. **Red = urgency only.** `color.tomato` / `color.tomatoDeep` may appear only
   where nag-heat exists (mic, overdue, escalation, progress dots, primary CTA).
   Red anywhere else is a bug. Assigner identity is `cobalt`; done is `mint`.
3. **Spoken text is verbatim.** Task text the user spoke is rendered exactly,
   in Figtree 600 italic wrapped in curly quotes (`curlyQuote()`), punctuation
   preserved ("!!" stays). Never paraphrase it.
4. **Every looping animation respects reduce-motion** via `useReduceMotion()` —
   render a static frame when it returns true (see PatienceMeter/MicButton).
5. **Every screen has at least one imperfect element** (rotation, stamp, quote).
   Perfectly aligned = off-brand.
6. **Never guess the assignee.** In multi-pair accounts, an ambiguous/missing
   WHO renders as an unresolved (dashed) ParsedChip that opens a picker.

## Current stage
UI-first. **There is no backend yet** — auth, pairing, voice, and tasks are all
mocked with local state so flows are walkable. Don't assume Supabase/Whisper/
push exist; see `docs/SETUP.md` for what's blocked on external setup.

## Verify your work
- Typecheck: `npx tsc --noEmit`
- Bundle check (catches bad imports): `npx expo export --platform ios --output-dir /tmp/pester-export`
- Run it: see `docs/SETUP.md` (simulator works; physical iPhone needs a dev build on SDK 57).
