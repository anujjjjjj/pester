App concept: people connect one-to-one via invite codes. A user can be in
MULTIPLE pairs at once (mum, sister, partner — each its own pair, tone, and
magnet color). One person assigns tasks by voice or text; the app nags the
assignee with escalating reminders until the task is done.
Killing a nag requires "done" or the assigner cancelling. Tone of nagging is a
per-pair setting. Free tier = 1 pair; Pro = unlimited pairs.

Target: React Native + Expo. Backend: Supabase (auth, Postgres, realtime).
Voice: record → Whisper API → one LLM call returning {task, assignee, due, priority}.
Notifications: Expo Push + scheduled escalation jobs (Supabase cron/edge function).


1. DESIGN TOKENS (locked — do not improvise)

Colors

TokenHexUseink#2B1B12All text, borders, iconspaper#FBF1DAApp background (all screens)paperDeep#F3E3BFRecessed surfaces, disabledtomato#E23B27NAG HEAT ONLY: mic button, overdue, escalation, progress dots, primary CTAtomatoDeep#B2261AOverdue stamp text/bordercobalt#2C49D8Assigner identity: magnets, links, "who" chipsmint#2E9E63Done states onlynote#FFE066Sticky-note task cardsnoteEdge#E8C33FSticky-note bottom border (3px)overdueNote#FFD1C7Overdue sticky-note backgroundoverdueEdge#E8A090Overdue note bottom borderwhite#FFFFFFInput fields, notification cards

Magnet palette (per-pair identity — assigned in order at pairing)

cobalt #2C49D8 · teal #0E8A8A · coral #E86A5B · plum #7A3FA6 ·
forest #3E7C3A · amber #C97F10
Magnet color appears on: the task card magnet, the pair's filter chip,
the who-label dot, and the assigner name in Task Detail. NOT on buttons.

RULE: red = urgency only. If red appears anywhere without nag-meaning, it's a bug.

Typography — single family: Figtree (Google Fonts)

RoleWeight/styleSize (px)UseDisplay800, UPPERCASE28–34Screen titles, big buttonsButton800, UPPERCASE15–16Primary/secondary CTAsBody400–50014–15Paragraphs, metadataEmphasis60014–15Labels, names, chipsSpoken text600 ITALIC + "quotes"16.5 (card) / 21 (detail)Task text exactly as spoken — never paraphrased, punctuation preserved ("!!" stays)Micro label600, UPPERCASE, letter-spacing 0.16em10–11"MUM · YESTERDAY", section kickers

Minimum body size 15px. Minimum spoken text 16px. Line-height 1.3–1.5.

Shape & depth


Sticky note card: border-radius 6 18 6 16 (asymmetric = hand-placed feel), bottom border 3px noteEdge, soft shadow, blue "magnet" pill (38×14, radius 7, cobalt) centered on top edge.
Buttons: radius 14, border 3px ink, hard offset shadow 0 5px 0 ink (pressed state: translateY(3px), shadow 0 2px).
Rotation rule: calm task −1.2°, warming +0.8°, overdue −2.4° with slow ±1.2° wobble loop. EVERY screen must contain at least one imperfect element (rotation, stamp, quote). Perfectly aligned = off-brand.
Motion: mic has expanding pulse ring (2.2s). Overdue patience cells pulse. Respect prefers-reduced-motion / RN AccessibilityInfo.isReduceMotionEnabled.


Signature component: PATIENCE METER

5 cells, 9×9, radius 2, gap 3. States:


calm: 1 mint cell, label "CALM"
warming: 3 amber #E8A13C cells, label "WARMING"
volcanic (overdue): 5 tomato cells pulsing, label "VOLCANIC"
Appears on every task card, bottom-right.



2. COMPONENT INVENTORY


StickyTask — magnet, who-label, spoken text, due, PatienceMeter, rotation by state, overdue variant (+ stamp "N DAYS OVERDUE" rotated 10°, top-right, bordered 2px tomatoDeep)
PatienceMeter
BigButton (primary tomato / dark ink / line ghost)
MicButton (64px home, 78–84px sheets; pulse ring)
ParsedChip — task=note bg, who/due=#D4DBFF bg; tiny uppercase key + value
ToneSelector — Gentle / Playful / Full guilt pills (selected = overdueNote bg + tomatoDeep border)
NagLadder — vertical timeline: done (mint dot) / now (pulsing tomato) / upcoming (outline)
Tabs — pill tabs, active = ink bg, count in tomato (note when active)
CodeSticky — invite code on sticky note, 800 weight, letter-spacing 0.12em
CodeInput — 6 boxes 40×50, filled solid border / empty dashed
VoiceSheet — bottom sheet, radius 30 top, grab handle, transcript italic + blinking tomato caret, ParsedChips, MicButton
ProgressDots — onboarding, 22×4 bars, active = tomato



3. SCREENS & WIREFRAMES (8 total)

S1 Welcome

+------------------------------+
|          PESTER!             |
|  +------------------------+  |
|  | [magnet]  MUM · NOW    |  |   <- StickyTask demo, rotated -2°
|  | "Don't forget the milk |  |
|  |  again please"         |  |
|  +------------------------+  |
|   They ask once.             |
|   WE DO THE NAGGING.         |
|                              |
|  [ GET STARTED ]  (tomato)   |
|  [ I have an invite code ]   |   <- ghost, jumps to S3 code entry
+------------------------------+

S2 Sign in

|  TWO TAPS, NO FORMS.         |
|  Just so tasks don't vanish. |
|  [  Continue with Apple ]   |
|  [ G  Continue with Google ] |
|  legal microcopy             |

OAuth only. No email/password in v1.

S3 Pair up

|  WHO'S PESTERING WHO?        |
|  +--------------------+      |
|  |  YOUR INVITE CODE  |      |  <- CodeSticky, rotated -1.5°
|  |     FRJ-482        |      |
|  +--------------------+      |
|  ↗ Share on WhatsApp (cobalt)|  <- prewritten funny share message
|  ------- or enter theirs ----|
|  [K][T][_][_][_][_]          |  <- CodeInput
|  "Waiting for them… we'll    |
|   buzz you." (italic)        |

Unpaired-waiting state must exist (user A arrives before user B).

S4 First task (onboarding finale)

|  PAIRED WITH AISHA ✓ (kicker)|
|  SAY THE FIRST THING.        |
|  "Remind Aisha to book the   |
|   dentist before Friday"|    |  <- live transcript, caret
|  (TASK Book dentist)(WHO     |
|   Aisha)(DUE Fri)            |  <- ParsedChips
|        ( MIC 78px )          |
|  Hold to talk · or type      |
|  +--------------------------+|
|  | Want us to do the        ||  <- notification permission card
|  | pestering?   Later ALLOW ||     shown ONLY after task exists
|  +--------------------------+|

Onboarding exits to S5 with this task already on the board — never to empty state.

S5 Home — "The Fridge"

| kicker: 3 THINGS BEFORE IT   |
|         GETS AWKWARD         |   <- dynamic, count-based
| THE FRIDGE                   |   <- no single name; multi-pair
| [FOR ME 3] [BY ME 1]         |   <- Tabs
| (All)(Mum●)(Aisha●)(Priya●)  |   <- pair filter chips, magnet-color dots
|  StickyTask (calm, -1.2°,    |
|    cobalt magnet = Mum)      |
|  StickyTask (warming, +0.8°, |
|    coral magnet = Priya)     |
|  StickyTask (OVERDUE, -2.4°, |
|    teal magnet = Aisha,      |
|    stamp, volcanic meter)    |
|         ( MIC 64px )         |   <- opens VoiceSheet
|  [+ Add someone] if <2 pairs |   <- quiet link, opens S3

Sort: overdue first, then by due date. Filter chips appear only when user has
2+ pairs. who-label on each card reads "MUM · YESTERDAY" etc.
Empty state: bare fridge + magnet, copy "Nothing on the fridge. Suspicious."


CTA. Adding a 2nd pair when on free tier → Pro paywall (unlimited pairs).


S6 Task detail — "The Nag Ladder"

| ← The fridge                 |
|  Overdue note (rotated) with |
|  spoken text 21px + "from    |
|  Aisha · due Monday"         |
|  HOW THE NAGGING GOES        |
|  ● Gentle nudge      SENT    |
|  ● Firm reminder     SENT    |
|  ◉ Overdue mode — daily, and |
|    Aisha can see it   NOW    |   <- pulsing
|  ○ Her voice — recorded      |
|    reminder      TOMORROW    |
|  NAG TONE (Gentle|Playful|   |
|            FULL GUILT)       |   <- ToneSelector
|  [ DONE — TELL AISHA ✓ ]     |   <- mint BigButton
|  [ Ask for more time → ]     |   <- opens renegotiation

"Ask for more time": assignee proposes new deadline → assigner gets
approve/decline notification. This is required, not optional — it's the
pressure-release valve.

S7 VoiceSheet (modal over S5, not a screen)

Dimmed backdrop 35% ink. Sheet: grab handle, "SAY IT ONCE. WE'LL REPEAT IT.",
transcript italic + caret, ParsedChips (editable on tap), MicButton 84px,
hint "Release to confirm · edits are one tap". Typing fallback toggle.
Multi-pair rule: if the user has 2+ pairs and the spoken WHO is ambiguous or
missing, the WHO ParsedChip renders unresolved (dashed border) and tapping it
opens a person picker (magnet-color dots). Never guess the assignee.

S8 Settings

Per-pair: nag tone default, quiet hours, record-my-voice (paid), unpair.
Account: name, notifications, sign out, delete account.


4. NAG ENGINE (behavioral spec)

Escalation ladder per task (relative to deadline):


Gentle nudge: at creation +2h, then T−2 days
Firm reminder: deadline day, morning
Overdue mode: daily at 9am local, visible to assigner, patience meter → volcanic
Voice note step: only if pair has recorded voice AND tone = Full guilt


Stop conditions: assignee marks done (assigner gets "✓ Done" notification —
this notification is the core product) OR assigner cancels. Snooze = propose
new deadline → assigner approves/declines.

Notification copy — 3 tones × each step. Examples (milk task):


Gentle: "Small reminder: the milk."
Playful: "The milk isn't going to buy itself."
Full guilt: "Aisha can see this isn't done. Just saying."
All copy templated on {assigner_name}, {task_text_as_spoken}, {days_overdue}.



5. DATA MODEL (Supabase)

users(id, name, avatar_url, expo_push_token, created_at)
pairs(id, code, created_by, member_a, member_b, tone default 'playful',
      magnet_color, quiet_hours_start, quiet_hours_end,
      status: waiting|active)
-- A user may belong to MANY pairs. Enforce free-tier limit (1 active pair)
-- in app logic + RLS; is_pro flag on users unlocks unlimited.
tasks(id, pair_id, assigner_id, assignee_id, text_as_spoken, parsed_title,
      due_at, priority, status: open|done|cancelled, done_at, created_at)
nags(id, task_id, step: nudge|firm|overdue|voice, scheduled_at, sent_at, tone)
deadline_proposals(id, task_id, proposed_by, new_due_at,
      status: pending|approved|declined)
voice_notes(id, pair_id, recorded_by, audio_url)   -- paid feature

Realtime subscription on tasks per pair (both clients).
RLS: users only read/write rows where they are a pair member.

6. BUILD ORDER


Expo app shell, fonts, token constants file, core components (StickyTask, PatienceMeter, BigButton)
Auth (Apple/Google via Supabase) + pairing flow S1–S3 incl. waiting state
Task CRUD + Home + Detail (typed input first)
Voice capture → Whisper → parse → ParsedChips confirm
Nag engine: scheduled pushes, escalation, done-loop, renegotiation
Tone system + settings; polish (rotations, wobble, reduced-motion)
TestFlight with one real pair before anything else