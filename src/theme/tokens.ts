/**
 * Pester design tokens — the single source of truth.
 *
 * Every value in spec.md section 1 ("DESIGN TOKENS (locked — do not improvise)")
 * lives here. No component may hardcode a hex value, font size, radius, or
 * rotation — everything imports from this file. A literal style value anywhere
 * else in the app is a bug.
 *
 * RULE (spec): red = urgency only. `color.tomato` / `color.tomatoDeep` may only
 * appear where nag-heat exists (mic, overdue, escalation, progress dots,
 * primary CTA). Anywhere else it is a bug.
 */

import type { TextStyle, ViewStyle } from 'react-native';

/* ------------------------------------------------------------------ *
 * COLORS
 * ------------------------------------------------------------------ */

export const color = {
  ink: '#2B1B12', // All text, borders, icons
  paper: '#FBF1DA', // App background (all screens)
  paperDeep: '#F3E3BF', // Recessed surfaces, disabled
  tomato: '#E23B27', // NAG HEAT ONLY: mic, overdue, escalation, progress dots, primary CTA
  tomatoDeep: '#B2261A', // Overdue stamp text/border
  cobalt: '#2C49D8', // Assigner identity: magnets, links, "who" chips
  mint: '#2E9E63', // Done states only
  note: '#FFE066', // Sticky-note task cards
  noteEdge: '#E8C33F', // Sticky-note bottom border (3px)
  overdueNote: '#FFD1C7', // Overdue sticky-note background
  overdueEdge: '#E8A090', // Overdue note bottom border
  white: '#FFFFFF', // Input fields, notification cards

  /** Parsed "who"/"due" chip background (from design ref). Not a nag color. */
  chipBlue: '#D4DBFF',
  /** Translucent white wash behind the overdue stamp. */
  whiteWash: 'rgba(255,255,255,0.5)',
  /** Warming patience cells (spec §3). Distinct from the amber magnet color. */
  warmingCell: '#E8A13C',
  /** Hairline / recessed strokes: inactive patience cells, timeline rail. */
  inkFaint: 'rgba(43,27,18,0.14)',
} as const;

/**
 * Translucent ink tints — every text/border opacity used in the design ref,
 * named so components never inline an rgba().
 */
export const inkAlpha = {
  a72: 'rgba(43,27,18,0.72)',
  a60: 'rgba(43,27,18,0.60)',
  a55: 'rgba(43,27,18,0.55)',
  a50: 'rgba(43,27,18,0.50)',
  a45: 'rgba(43,27,18,0.45)',
  a40: 'rgba(43,27,18,0.40)',
  a35: 'rgba(43,27,18,0.35)', // dimmed voice-sheet backdrop
  a25: 'rgba(43,27,18,0.25)',
  a20: 'rgba(43,27,18,0.20)',
  a14: 'rgba(43,27,18,0.14)',
} as const;

/* ------------------------------------------------------------------ *
 * MAGNET PALETTE — per-pair identity, assigned in order at pairing.
 * Appears on: task-card magnet, pair filter chip, who-label dot, assigner
 * name in Task Detail. NEVER on buttons.
 * ------------------------------------------------------------------ */

export const magnetPalette = [
  { name: 'cobalt', hex: '#2C49D8' },
  { name: 'teal', hex: '#0E8A8A' },
  { name: 'coral', hex: '#E86A5B' },
  { name: 'plum', hex: '#7A3FA6' },
  { name: 'forest', hex: '#3E7C3A' },
  { name: 'amber', hex: '#C97F10' },
] as const;

export type MagnetName = (typeof magnetPalette)[number]['name'];

/** Resolve a magnet color by palette name, falling back to the first (cobalt). */
export function magnetColor(name?: MagnetName): string {
  return magnetPalette.find((m) => m.name === name)?.hex ?? magnetPalette[0].hex;
}

/** Assign the Nth pair its palette color, in order, wrapping if > 6 pairs. */
export function magnetByIndex(index: number): { name: MagnetName; hex: string } {
  return magnetPalette[index % magnetPalette.length];
}

/* ------------------------------------------------------------------ *
 * TYPOGRAPHY — single family: Figtree.
 * Font family strings match the @expo-google-fonts/figtree export names
 * loaded in app/_layout.tsx.
 * ------------------------------------------------------------------ */

export const fontFamily = {
  regular: 'Figtree_400Regular',
  medium: 'Figtree_500Medium',
  semibold: 'Figtree_600SemiBold',
  extrabold: 'Figtree_800ExtraBold',
  mediumItalic: 'Figtree_500Medium_Italic',
  semiboldItalic: 'Figtree_600SemiBold_Italic',
} as const;

/**
 * Minimum sizes are contractual (spec §1): body >= 15px, spoken >= 16px.
 * Exposed so components/tests can assert against them.
 */
export const minSize = {
  body: 15,
  spoken: 16,
} as const;

/**
 * Type roles from spec §1. RN needs absolute lineHeight (px) and absolute
 * letterSpacing (px) rather than CSS em/multipliers, so these are pre-computed.
 * Line-height kept within the spec's 1.3–1.5 band.
 */
export const type: Record<string, TextStyle> = {
  /** Display — 800 UPPERCASE, 28–34. Screen titles, big buttons. */
  display: {
    fontFamily: fontFamily.extrabold,
    fontSize: 30,
    lineHeight: 32,
    letterSpacing: -0.3,
    textTransform: 'uppercase',
    color: color.ink,
  },
  /** Button — 800 UPPERCASE, 15–16. */
  button: {
    fontFamily: fontFamily.extrabold,
    fontSize: 16,
    lineHeight: 20,
    letterSpacing: 0.96, // ~0.06em
    textTransform: 'uppercase',
    color: color.ink,
  },
  /** Body — 400–500, 14–15 (min 15). Paragraphs, metadata. */
  body: {
    fontFamily: fontFamily.regular,
    fontSize: 15,
    lineHeight: 22,
    color: color.ink,
  },
  /** Emphasis — 600, 14–15. Labels, names, chips. */
  emphasis: {
    fontFamily: fontFamily.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: color.ink,
  },
  /** Spoken (card) — 600 italic + curly quotes, 16.5. Their words, verbatim. */
  spokenCard: {
    fontFamily: fontFamily.semiboldItalic,
    fontStyle: 'italic',
    fontSize: 16.5,
    lineHeight: 22,
    color: color.ink,
  },
  /** Spoken (detail) — 600 italic + curly quotes, 21. */
  spokenDetail: {
    fontFamily: fontFamily.semiboldItalic,
    fontStyle: 'italic',
    fontSize: 21,
    lineHeight: 27,
    color: color.ink,
  },
  /** Micro label — 600 UPPERCASE, letter-spacing 0.16em, 10–11. */
  micro: {
    fontFamily: fontFamily.semibold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.76, // 0.16em * 11px
    textTransform: 'uppercase',
    color: color.ink,
  },
  /** Micro label, small — 10px end of the micro range (who-label, meter caption). */
  microSm: {
    fontFamily: fontFamily.semibold,
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: 1.6, // 0.16em * 10px
    textTransform: 'uppercase',
    color: color.ink,
  },
  /** Card meta / due line — 600, 11.5. */
  metaDue: {
    fontFamily: fontFamily.semibold,
    fontSize: 11.5,
    lineHeight: 15,
    color: color.ink,
  },
  /** Overdue stamp — 800 UPPERCASE, 11, letter-spacing 0.08em, tomatoDeep. */
  stamp: {
    fontFamily: fontFamily.extrabold,
    fontSize: 11,
    lineHeight: 13,
    letterSpacing: 0.88, // 0.08em * 11px
    textTransform: 'uppercase',
    color: color.tomatoDeep,
  },
  /** Ghost/secondary button label — 600, 13, sentence case. */
  buttonLine: {
    fontFamily: fontFamily.semibold,
    fontSize: 13,
    lineHeight: 17,
    color: color.ink,
  },
  /** Welcome wordmark — 800 UPPERCASE, 46. */
  logo: {
    fontFamily: fontFamily.extrabold,
    fontSize: 46,
    lineHeight: 46,
    letterSpacing: -0.9,
    textTransform: 'uppercase',
    color: color.ink,
  },
} as const;

/** Curly quotes that always wrap spoken text (punctuation preserved verbatim). */
export const quote = { open: '“', close: '”' } as const;

/** Wrap task text exactly as spoken in curly quotes. Never paraphrase the inner text. */
export function curlyQuote(text: string): string {
  return `${quote.open}${text}${quote.close}`;
}

/* ------------------------------------------------------------------ *
 * SHAPE & DEPTH
 * ------------------------------------------------------------------ */

/** Border radii. Sticky/detail-note radii are asymmetric = hand-placed feel. */
export const radius = {
  /** Sticky note task card: 6 18 6 16 (TL TR BR BL). */
  sticky: { borderTopLeftRadius: 6, borderTopRightRadius: 18, borderBottomRightRadius: 6, borderBottomLeftRadius: 16 },
  /** Task-detail note: 8 20 8 18 (TL TR BR BL). */
  detailNote: { borderTopLeftRadius: 8, borderTopRightRadius: 20, borderBottomRightRadius: 8, borderBottomLeftRadius: 18 },
  button: 14,
  magnet: 7,
  detailMagnet: 8,
  sheet: 30, // VoiceSheet top corners
  codeBox: 10, // CodeInput box
  chip: 999, // pill
  cell: 2, // patience cell
  card: 14, // notification / oauth cards
  stamp: 4, // overdue stamp border radius
} as const;

/** Border widths used across components. */
export const border = {
  hairline: 1.5,
  button: 3, // buttons: 3px ink
  mic: 3,
  codeBox: 2.5,
  chip: 2,
  card: 2,
  noteEdge: 3, // sticky bottom border
  detailNoteEdge: 4, // detail note bottom border
  stamp: 2,
  dot: 2.5,
} as const;

/** Magnet pill dimensions (the blue "magnet" centered on a card's top edge). */
export const magnetPill = {
  card: { width: 38, height: 14, radius: radius.magnet },
  detail: { width: 44, height: 15, radius: radius.detailMagnet },
} as const;

/**
 * Rotations (deg). Every screen must contain at least one imperfect element.
 * Overdue wobbles ±wobbleDelta around its base angle (respect reduce-motion).
 */
export const rotation = {
  calm: -1.2,
  warming: 0.8,
  overdue: -2.4,
  wobbleDelta: 1.2, // overdue wobbles between -2.4° and -1.2°
  codeSticky: -1.5,
  detailNote: -1.6,
  welcomeSticky: -2,
  stamp: 10,
  bang: 8, // the tilted "!" in the wordmark
} as const;

/**
 * Shadows as ready-to-spread RN style objects (iOS shadow* + Android elevation).
 * Hard offset shadows (buttons, mic) use shadowRadius 0 for a crisp edge; on
 * Android they approximate via elevation. BigButton also renders a solid offset
 * layer so the hard bottom edge + pressed translate reads exactly like the ref.
 */
export const shadow: Record<string, ViewStyle> = {
  /** Sticky note: 0 6px 14px rgba(ink,.18). */
  sticky: {
    shadowColor: color.ink,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 5,
  },
  /** Detail note: 0 8px 18px rgba(ink,.2). */
  detailNote: {
    shadowColor: color.ink,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 18,
    elevation: 7,
  },
  /** Button hard offset: 0 5px 0 ink. */
  buttonHard: {
    shadowColor: color.ink,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 6,
  },
  /** Button pressed: 0 2px 0 ink (paired with translateY(3)). */
  buttonPressed: {
    shadowColor: color.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  /** Mic: 0 6px 0 ink. */
  micHard: {
    shadowColor: color.ink,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 6,
  },
  /** Magnet pill: 0 2px 4px rgba(0,0,0,.25). */
  magnet: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  /** Notification card: 0 4px 0 rgba(ink,.2). */
  card: {
    shadowColor: color.ink,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 0,
    elevation: 3,
  },
  /** OAuth button: 0 4px 0 rgba(ink,.25). */
  oauth: {
    shadowColor: color.ink,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 0,
    elevation: 3,
  },
} as const;

/** How far a pressed BigButton / mic sinks (paired with buttonPressed shadow). */
export const pressTranslateY = 3;

/* ------------------------------------------------------------------ *
 * PATIENCE METER — the signature component. 5 cells, 9×9, radius 2, gap 3.
 * ------------------------------------------------------------------ */

export type PatienceState = 'calm' | 'warming' | 'volcanic';

export const patience = {
  cellSize: 9,
  cellRadius: radius.cell,
  gap: 3,
  count: 5,
  /** Off/inactive cell fill. */
  emptyColor: color.inkFaint,
  states: {
    calm: { active: 1, color: color.mint, label: 'CALM', pulse: false },
    warming: { active: 3, color: color.warmingCell, label: 'WARMING', pulse: false },
    /** Volcanic (overdue): all 5 cells tomato and pulsing. */
    volcanic: { active: 5, color: color.tomato, label: 'VOLCANIC', pulse: true },
  },
} as const satisfies {
  cellSize: number;
  cellRadius: number;
  gap: number;
  count: number;
  emptyColor: string;
  states: Record<PatienceState, { active: number; color: string; label: string; pulse: boolean }>;
};

/* ------------------------------------------------------------------ *
 * TASK STATE → visual mapping (used by StickyTask & the nag engine UI).
 * ------------------------------------------------------------------ */

export type TaskHeat = 'calm' | 'warming' | 'overdue';

/**
 * Rotation, patience state, and note palette for each task heat level.
 * The magnet keeps its per-pair identity color at every heat (spec S5:
 * "teal magnet = Aisha" even when overdue) — heat lives in the note bg,
 * wobble, stamp, and volcanic meter, never in the magnet color.
 */
export const taskHeat: Record<
  TaskHeat,
  { rotation: number; patience: PatienceState; noteBg: string; noteEdge: string }
> = {
  calm: { rotation: rotation.calm, patience: 'calm', noteBg: color.note, noteEdge: color.noteEdge },
  warming: { rotation: rotation.warming, patience: 'warming', noteBg: color.note, noteEdge: color.noteEdge },
  overdue: { rotation: rotation.overdue, patience: 'volcanic', noteBg: color.overdueNote, noteEdge: color.overdueEdge },
} as const;

/* ------------------------------------------------------------------ *
 * MOTION — durations in ms. All looping motion must respect reduce-motion.
 * ------------------------------------------------------------------ */

export const motion = {
  ring: 2200, // mic expanding pulse ring
  wobble: 2600, // overdue card wobble loop
  heat: 1000, // volcanic cell / "now" dot pulse (one direction)
  blink: 1000, // transcript caret blink
  press: 90, // button press feedback
} as const;

/* ------------------------------------------------------------------ *
 * SPACING — 4px base scale used for padding/gaps so screens don't inline numbers.
 * ------------------------------------------------------------------ */

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

/* ------------------------------------------------------------------ *
 * CODE INPUT — 6 boxes, 40×50.
 * ------------------------------------------------------------------ */

export const codeInput = {
  boxes: 6,
  boxWidth: 40,
  boxHeight: 50,
  gap: space.sm,
} as const;

/** Mic button diameters (spec §2): 64 on home, 78–84 on sheets. */
export const micSize = {
  home: 64,
  firstTask: 78,
  sheet: 84,
} as const;

/** Onboarding progress bar dims (spec §2): 22×4 bars, active = tomato. */
export const progressDot = { width: 22, height: 4, radius: 2 } as const;

const tokens = {
  color,
  inkAlpha,
  magnetPalette,
  magnetColor,
  magnetByIndex,
  fontFamily,
  minSize,
  type,
  quote,
  curlyQuote,
  radius,
  border,
  magnetPill,
  rotation,
  shadow,
  pressTranslateY,
  patience,
  taskHeat,
  motion,
  space,
  codeInput,
  micSize,
  progressDot,
};

export default tokens;
