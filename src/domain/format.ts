/**
 * Human time labels used across cards, chips, and the nag ladder. Pure functions
 * of (date, now) so they're testable and never read the clock implicitly — pass
 * `now` from the caller (the store injects `Date.now()`).
 *
 * The look these produce is the who-label / due line in the spec wireframes:
 * "MUM · YESTERDAY", "Today, 6 pm", "Was due Mon".
 */

const DAY = 86_400_000;

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** Midnight (local) of the day containing `t`. */
function startOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Whole calendar days between two instants (b − a), by local midnight. */
export function dayDelta(a: number, b: number): number {
  return Math.round((startOfDay(b) - startOfDay(a)) / DAY);
}

/** "6 pm" / "6:30 pm" — lowercase am/pm, no leading zero on the hour. */
export function clockLabel(t: number): string {
  const d = new Date(t);
  const h = d.getHours();
  const m = d.getMinutes();
  const suffix = h < 12 ? 'am' : 'pm';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/**
 * Relative day word for a who-label / meta line: "just now", "today",
 * "yesterday", weekday name within a week, else "MMM D".
 */
export function relativeDay(t: number, now: number): string {
  const delta = dayDelta(t, now); // positive = in the past
  if (delta === 0) {
    return now - t < 90 * 60 * 1000 ? 'just now' : 'today';
  }
  if (delta === 1) return 'yesterday';
  if (delta === -1) return 'tomorrow';
  if (delta > 1 && delta < 7) return `${delta} days ago`;
  if (delta < -1 && delta > -7) return WEEKDAY[new Date(t).getDay()];
  const d = new Date(t);
  return `${d.toLocaleString('en', { month: 'short' })} ${d.getDate()}`;
}

/**
 * The due line on a card. `null` due → "no deadline". Past-due reads
 * "Was due Mon"; future reads "Today, 6 pm" / "Fri" / "in 3 days".
 */
export function dueLabel(dueAt: string | null, now: number): string {
  if (!dueAt) return 'No deadline';
  const t = new Date(dueAt).getTime();
  const delta = dayDelta(now, t); // positive = future
  if (delta < 0) {
    const overdue = -delta;
    if (overdue === 1) return 'Was due yesterday';
    if (overdue < 7) return `Was due ${WEEKDAY[new Date(t).getDay()]}`;
    return `Was due ${relativeDay(t, now)}`;
  }
  if (delta === 0) return `Today, ${clockLabel(t)}`;
  if (delta === 1) return `Tomorrow, ${clockLabel(t)}`;
  if (delta < 7) return WEEKDAY[new Date(t).getDay()];
  return relativeDay(t, now);
}

/** Short due chip value for ParsedChips, e.g. "Fri" / "Today". */
export function dueChip(dueAt: string | null, now: number): string {
  if (!dueAt) return '—';
  const t = new Date(dueAt).getTime();
  const delta = dayDelta(now, t);
  if (delta === 0) return 'Today';
  if (delta === 1) return 'Tomorrow';
  if (delta > 1 && delta < 7) return WEEKDAY[new Date(t).getDay()];
  const d = new Date(t);
  return `${d.toLocaleString('en', { month: 'short' })} ${d.getDate()}`;
}

/** "MUM · YESTERDAY" style who-label. Caller passes the counterpart's name. */
export function whoLabel(name: string, sinceAt: string, now: number): string {
  return `${name} · ${relativeDay(new Date(sinceAt).getTime(), now)}`;
}
