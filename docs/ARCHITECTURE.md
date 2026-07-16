# Architecture

## Stack
- **Expo SDK 57**, React 19.2, React Native 0.86, TypeScript.
- **expo-router** (file-based routing). Entry: `expo-router/entry` (see `package.json` main).
- **No state library** — a hand-rolled Context store (`src/store/AppStore.tsx`) over a
  swappable `DataProvider` (mock today, Supabase once configured). No hardcoded backend
  client dependency (the Supabase client is loaded lazily; see `src/lib/supabase.ts`).
- Dependencies are intentionally minimal (see `package.json`): expo-router,
  gesture-handler, safe-area-context, screens, fonts, splash. **No react-native-svg**
  (icons are drawn from Views). **No reanimated** (animation uses RN `Animated`).

## Directory layout
```
app/                       # expo-router routes (every file here is a screen)
  _layout.tsx              # root Stack; loads Figtree; wraps <AppProvider>; paper bg
  index.tsx                # S1 Welcome (app entry)
  signin.tsx               # S2 Sign in
  pair.tsx                 # S3 Pair up
  first-task.tsx           # S4 First task
  home.tsx                 # S5 Home "The Fridge" (full) + S7 VoiceSheet flow
  task/[id].tsx            # S6 Task detail "The Nag Ladder"
  settings/index.tsx       # S8 Settings — account + pairs list
  settings/[pairId].tsx    # S8 per-pair settings
  paywall.tsx              # Pro paywall (free → 2nd pair)
  dev/components.tsx       # /dev/components — component gallery (dev only)
src/
  theme/tokens.ts          # THE design system — all colors/type/shape/motion/spacing
  hooks/useReduceMotion.ts # OS reduce-motion flag
  components/              # reusable design components (barrel export in index.ts)
  domain/                  # types.ts (schema-mirroring model), format.ts, heat.ts, tone.ts
  data/                    # DataProvider interface + mockProvider + supabaseProvider + picker
  lib/supabase.ts          # lazy, env-gated Supabase client (dormant until configured)
  store/AppStore.tsx       # Context store + actions + selectors (the app's single source of truth)
supabase/                  # deploy-ready backend: migrations, edge functions, config (see supabase/README.md)
spec.md                    # product + design source of truth (READ FIRST)
design.html, onboarding.html  # visual reference mockups
```

## Data flow (store + provider)
Screens read from `useApp()` (never a provider directly). The store holds one
`AppSnapshot`, exposes async actions that call the active `DataProvider` and patch
local state, and provides pure selectors (`counterpartId`, `canAddPair`,
`sortByUrgency`). `src/data/index.ts` picks `supabaseProvider` when
`EXPO_PUBLIC_SUPABASE_*` env is set, else the seeded `mockProvider`. Derived
presentation (heat, due labels, nag ladder) is computed at render from `Date.now()`
via `src/domain/*` — never stored. `src/domain/types.ts` and `src/domain/tone.ts`
are the contract shared with the backend (`supabase/functions/_shared/tone.ts` is a
verbatim port — keep them in sync).

## The token system (`src/theme/tokens.ts`)
The single source of truth for every visual value. Key exports:
- `color`, `inkAlpha` (named ink opacities), `magnetPalette` + `magnetColor()`/`magnetByIndex()`
- `fontFamily`, `type` (role→TextStyle: display, button, body, emphasis, spokenCard,
  spokenDetail, micro, microSm, metaDue, stamp, buttonLine, logo), `curlyQuote()`
- `radius`, `border`, `shadow` (ready-to-spread RN style objects), `magnetPill`, `pressTranslateY`
- `patience` (meter config), `taskHeat` (heat→rotation/patience/note colors), `rotation`
- `motion` (ms durations), `space` (4px scale), `codeInput`, `micSize`, `progressDot`
- Types: `PatienceState`, `TaskHeat`, `MagnetName`

**Rule: never inline a style literal in a component. Import a token or add one.**

## Components (`src/components/`, all in `index.ts`)
Each has a JSDoc header citing its spec section. Props are typed; presentational
(state lives in the screen). Animated ones gate loops on `useReduceMotion`.

| Component | Purpose |
|---|---|
| `StickyTask` | The fridge magnet note. Heat calm/warming/overdue → rotation, palette, wobble, overdue stamp, PatienceMeter. Props `showMeta`, `rotate` for the Welcome hero. |
| `PatienceMeter` | Signature 5-cell meter: calm(1 mint)/warming(3 amber)/volcanic(5 tomato, pulsing). |
| `BigButton` | primary(tomato)/dark(ink)/success(mint)/line(ghost). Hard offset edge + press sink. |
| `MicButton` | 64/78/84px. Tomato face, expanding pulse ring. Mic glyph drawn from Views. |
| `ParsedChip` | task(note)/who·due(chip-blue). `unresolved` → dashed "tap to pick". |
| `ToneSelector` | Gentle/Playful/Full-guilt pills. Exports `Tone` type + `TONE_OPTIONS`. |
| `NagLadder` | Vertical escalation timeline: done(mint)/now(pulsing tomato)/upcoming(outline). |
| `Tabs` | Pill tabs; active=ink fill, count flips to note-yellow. |
| `CodeSticky` | Invite code on the brand sticky note. |
| `CodeInput` | 6 boxes; one hidden TextInput drives the keyboard. `onComplete` fires at 6 chars. |
| `VoiceSheet` | Bottom-sheet modal (Modal). Composes MicButton + ParsedChip + Caret. |
| `ProgressDots` | Onboarding 22×4 bars, active=tomato. |
| `Caret` | Blinking tomato transcript caret. |

## Routing & navigation
- File-based. `router.push('/signin')`, params via query (`/pair?mode=code`,
  `/first-task?partner=Aisha`). Read with `useLocalSearchParams`.
- Root layout sets `headerShown: false` and paper `contentStyle` globally — screens
  don't set their own header.
- Onboarding flow: `index → signin → pair → first-task → home` (with S1's "invite
  code" shortcut jumping to `pair`). `first-task` uses `router.replace('/home')` to finish.

## Conventions for new screens
- Wrap in `SafeAreaView` from `react-native-safe-area-context`, `backgroundColor: color.paper`.
- Onboarding screens put `<ProgressDots total={4} current={n} />` at the top.
- Compose from `src/components`; pull all values from tokens.
- Keep components presentational; hold screen state locally (until a store/backend exists).
