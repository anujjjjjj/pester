/**
 * Derived task state — heat level, days overdue, and the escalation ladder.
 * All derived from (task, now); never stored. The nag ladder here is the UI
 * projection of spec §4's schedule and must stay in step with the backend
 * scheduler that actually enqueues the pushes (`supabase/functions/nag-scheduler`).
 */

import type { NagStep } from '../components/NagLadder';
import type { TaskHeat } from '../theme/tokens';
import { clockLabel, dayDelta } from './format';
import type { Pair, Task } from './types';

const HOUR = 3_600_000;
const DAY = 86_400_000;

/** Warming once the deadline is within this window. */
const WARMING_WINDOW_DAYS = 2;

/** Heat for a task's card: overdue → warming → calm. Done/cancelled read calm. */
export function heatOf(task: Task, now: number): TaskHeat {
  if (task.status !== 'open' || !task.due_at) return 'calm';
  const due = new Date(task.due_at).getTime();
  if (due < now) return 'overdue';
  if (dayDelta(now, due) <= WARMING_WINDOW_DAYS) return 'warming';
  return 'calm';
}

/** Whole days a task is past its deadline (0 if not overdue). */
export function daysOverdue(task: Task, now: number): number {
  if (!task.due_at) return 0;
  const due = new Date(task.due_at).getTime();
  return due < now ? Math.max(1, dayDelta(due, now)) : 0;
}

/** 9am local on the calendar day containing `t`. */
function morningOf(t: number): number {
  const d = new Date(t);
  d.setHours(9, 0, 0, 0);
  return d.getTime();
}

type Rung = { kind: string; title: string; detail?: string; at: number };

/**
 * The escalation schedule for a task (spec §4), as absolute instants. Used both
 * to render the S6 ladder and (conceptually) mirrored by the backend scheduler.
 * The voice rung only exists when the pair recorded a voice AND tone is full-guilt.
 */
export function nagSchedule(
  task: Task,
  pair: Pair,
  now: number,
  opts: { assignerName: string; hasVoice?: boolean } = { assignerName: 'them' },
): Rung[] {
  const created = new Date(task.created_at).getTime();
  const due = task.due_at ? new Date(task.due_at).getTime() : created + 2 * DAY;
  const assigner = opts.assignerName;

  const rungs: Rung[] = [
    { kind: 'nudge', title: 'Gentle nudge', detail: 'a soft first reminder', at: created + 2 * HOUR },
    { kind: 'nudge2', title: 'Second nudge', detail: 'two days before it’s due', at: due - 2 * DAY },
    { kind: 'firm', title: 'Firm reminder', detail: 'the morning it’s due', at: morningOf(due) },
    {
      kind: 'overdue',
      title: 'Overdue mode',
      detail: `daily, and ${assigner} can see it`,
      at: due + DAY,
    },
  ];
  if (opts.hasVoice && pair.tone === 'full_guilt') {
    rungs.push({
      kind: 'voice',
      title: 'Their voice',
      detail: 'a recorded reminder in their own words',
      at: due + 2 * DAY,
    });
  }
  // Keep chronological and drop rungs scheduled before creation (e.g. a due date
  // less than 2 days out makes the "second nudge" land before the task existed).
  return rungs.filter((r) => r.at >= created).sort((a, b) => a.at - b.at);
}

/** When a scheduled rung reads on the ladder: "SENT" / "NOW" / weekday / "TOMORROW". */
function rungWhen(at: number, now: number, status: NagStep['status']): string {
  if (status === 'done') return 'SENT';
  if (status === 'now') return 'NOW';
  const delta = dayDelta(now, at);
  if (delta <= 0) return 'SOON';
  if (delta === 1) return 'TOMORROW';
  if (delta < 7) return new Date(at).toLocaleString('en', { weekday: 'short' }).toUpperCase();
  return clockLabel(at).toUpperCase();
}

/**
 * The nag ladder for S6: past rungs are `done`, the most recent passed rung is
 * `now` (the active escalation), future rungs are `upcoming`. A done/cancelled
 * task shows every fired rung as done and nothing as `now`.
 */
export function buildNagLadder(
  task: Task,
  pair: Pair,
  now: number,
  opts: { assignerName: string; hasVoice?: boolean },
): NagStep[] {
  const rungs = nagSchedule(task, pair, now, opts);
  const active = task.status === 'open';
  // Index of the last rung whose time has passed.
  let lastPassed = -1;
  rungs.forEach((r, i) => {
    if (r.at <= now) lastPassed = i;
  });

  return rungs.map((r, i) => {
    let status: NagStep['status'];
    if (i < lastPassed) status = 'done';
    else if (i === lastPassed) status = active ? 'now' : 'done';
    else status = 'upcoming';
    return { title: r.title, detail: r.detail, when: rungWhen(r.at, now, status), status };
  });
}
