// nag-scheduler — the escalation engine (spec §4). Meant to run on a cron every
// ~15 min (see supabase/functions/pg_cron.sql). It:
//   1. scans open tasks,
//   2. computes which escalation rungs are now due (mirrors
//      src/domain/heat.ts::nagSchedule so the app's ladder and the real pushes
//      agree),
//   3. inserts a `nags` row for each due rung not already sent (deduped per
//      step + calendar day), respecting the pair's quiet hours,
//   4. sends the Expo push using _shared/tone.ts copy for the pair's tone,
//   5. stamps nags.sent_at.
//
// Stop conditions (assignee marks done / assigner cancels) are handled by the
// task status: this only ever looks at status = 'open' tasks.
//
// TIMEZONE ASSUMPTION: there is no per-pair timezone column yet, so "9am local"
// and quiet-hours are evaluated in UTC. Add pairs.timezone and pass it here to
// make these truly local. (Documented in supabase/README.md follow-ups.)

import { corsHeaders, json, serviceClient } from "../_shared/supabase.ts";
import { nagCopy, type NagStepKind, type Tone } from "../_shared/tone.ts";
import { sendExpoPush } from "../_shared/push.ts";

const HOUR = 3_600_000;
const DAY = 86_400_000;
const WARMING_WINDOW_DAYS = 2; // second nudge lands T−2 days (heat.ts)

type Rung = { step: NagStepKind; at: number };

/** 9am on the calendar day containing epoch `t` (UTC — see timezone note). */
function morningOf(t: number): number {
  const d = new Date(t);
  d.setUTCHours(9, 0, 0, 0);
  return d.getTime();
}

/** Whole-day delta, ceil (matches format.ts dayDelta semantics). */
function dayDelta(from: number, to: number): number {
  return Math.ceil((to - from) / DAY);
}

/**
 * The escalation schedule for a task as absolute instants, extended so the
 * "overdue" rung repeats every morning (spec §4: "daily at 9am local"). Only
 * rungs at or before `now` can fire; future rungs are ignored this run.
 */
function dueRungs(
  task: { created_at: string; due_at: string | null },
  pair: { tone: Tone },
  now: number,
  hasVoice: boolean,
): Rung[] {
  const created = new Date(task.created_at).getTime();
  const due = task.due_at ? new Date(task.due_at).getTime() : created + 2 * DAY;

  const rungs: Rung[] = [
    { step: "nudge", at: created + 2 * HOUR },           // gentle nudge, creation +2h
    { step: "nudge", at: due - WARMING_WINDOW_DAYS * DAY }, // second nudge, T−2 days
    { step: "firm", at: morningOf(due) },                 // firm reminder, due morning
  ];

  // Overdue mode: daily at 9am from the first morning after the due day, up to now.
  const firstOverdue = morningOf(due + DAY);
  for (let m = firstOverdue; m <= now; m += DAY) {
    rungs.push({ step: "overdue", at: m });
  }

  // Voice rung: only when the pair recorded a voice AND tone = full_guilt.
  if (hasVoice && pair.tone === "full_guilt") {
    rungs.push({ step: "voice", at: due + 2 * DAY });
  }

  // Only rungs that are due and not before the task existed.
  return rungs
    .filter((r) => r.at >= created && r.at <= now)
    .sort((a, b) => a.at - b.at);
}

/** Local "HH:mm" → minutes since midnight, or null if unset/malformed. */
function toMinutes(hhmm?: string | null): number | null {
  if (!hhmm) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

/**
 * Is `now` inside the pair's quiet-hours window? Handles windows that wrap past
 * midnight (e.g. 22:00 → 07:00). UTC minutes-of-day (see timezone note).
 */
function inQuietHours(now: number, start?: string | null, end?: string | null): boolean {
  const s = toMinutes(start);
  const e = toMinutes(end);
  if (s === null || e === null) return false;
  const d = new Date(now);
  const cur = d.getUTCHours() * 60 + d.getUTCMinutes();
  if (s === e) return false;
  return s < e ? cur >= s && cur < e : cur >= s || cur < e; // wrap-around
}

/** UTC calendar-day key "YYYY-MM-DD" for dedup. */
function dayKey(t: number): string {
  return new Date(t).toISOString().slice(0, 10);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const now = Date.now();
  const supabase = serviceClient();
  const summary = { scanned: 0, inserted: 0, sent: 0, skipped_quiet: 0, skipped_ended: 0, errors: [] as string[] };

  try {
    // Open tasks + their pair. (Realtime-heavy table, but the open subset is small.)
    const { data: tasks, error: tErr } = await supabase
      .from("tasks")
      .select(
        "id, pair_id, assigner_id, assignee_id, parsed_title, due_at, created_at, status, " +
          "pair:pairs(id, status, tone, quiet_hours_start, quiet_hours_end)",
      )
      .eq("status", "open");
    if (tErr) throw tErr;

    for (const task of tasks ?? []) {
      summary.scanned++;
      const pair = (task as { pair: { id: string; status: string; tone: Tone; quiet_hours_start: string | null; quiet_hours_end: string | null } }).pair;
      if (!pair) continue;
      // Unpairing is a soft delete (pairs.status = 'ended', 0008_soft_unpair.sql):
      // the tasks survive as history but must never nag anyone again.
      if (pair.status !== "active") {
        summary.skipped_ended++;
        continue;
      }

      // Does this pair have a recorded voice note? (voice rung gate)
      const { count: voiceCount } = await supabase
        .from("voice_notes")
        .select("id", { count: "exact", head: true })
        .eq("pair_id", pair.id);
      const hasVoice = (voiceCount ?? 0) > 0;

      const rungs = dueRungs(task, pair, now, hasVoice);
      if (rungs.length === 0) continue;

      // Respect quiet hours — skip this task's sends until the window closes.
      if (inQuietHours(now, pair.quiet_hours_start, pair.quiet_hours_end)) {
        summary.skipped_quiet++;
        continue;
      }

      // Already-fired nags for this task (dedup by step + calendar day).
      const { data: existing } = await supabase
        .from("nags")
        .select("step, scheduled_at")
        .eq("task_id", task.id);
      const fired = new Set(
        (existing ?? []).map((n) => `${n.step}:${dayKey(new Date(n.scheduled_at).getTime())}`),
      );

      // Fire only the most recent due rung of each (step, day) — no backlog spam.
      // Pick the latest due rung overall so a long-dormant task sends one push, not many.
      const latest = rungs[rungs.length - 1];
      const key = `${latest.step}:${dayKey(latest.at)}`;
      if (fired.has(key)) continue;

      // Names + push token for the copy + delivery.
      const { data: people } = await supabase
        .from("users")
        .select("id, name, expo_push_token")
        .in("id", [task.assigner_id, task.assignee_id]);
      const assigner = people?.find((p) => p.id === task.assigner_id);
      const assignee = people?.find((p) => p.id === task.assignee_id);
      const pushToken = assignee?.expo_push_token ?? null;

      const daysOverdue = task.due_at
        ? Math.max(0, dayDelta(new Date(task.due_at).getTime(), now))
        : 0;
      const copy = nagCopy(latest.step, pair.tone, {
        assigner: assigner?.name ?? "They",
        task: task.parsed_title,
        daysOverdue,
      });

      // Insert the nag row first (record of intent), then send, then stamp.
      const { data: nagRow, error: nErr } = await supabase
        .from("nags")
        .insert({
          task_id: task.id,
          step: latest.step,
          scheduled_at: new Date(latest.at).toISOString(),
          tone: pair.tone,
        })
        .select("id")
        .single();
      if (nErr) {
        summary.errors.push(`insert nag task ${task.id}: ${nErr.message}`);
        continue;
      }
      summary.inserted++;

      if (pushToken) {
        const result = await sendExpoPush({
          to: pushToken,
          title: copy.title,
          body: copy.body,
          data: { taskId: task.id, pairId: pair.id, step: latest.step, kind: "nag" },
        });
        if (result.ok) {
          await supabase
            .from("nags")
            .update({ sent_at: new Date().toISOString() })
            .eq("id", nagRow.id);
          summary.sent++;
        } else {
          summary.errors.push(`push task ${task.id}: ${JSON.stringify(result.response)}`);
        }
      }
      // No push token → the nag row stands as scheduled/unsent; app shows the ladder.
    }

    return json({ ok: true, at: new Date(now).toISOString(), ...summary });
  } catch (err) {
    return json({ ok: false, error: String(err), ...summary }, 500);
  }
});
