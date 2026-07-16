// Mirrors src/domain/tone.ts — keep in sync.
//
// Notification copy — spec §4. Three tones x each escalation step, templated on
// {assigner_name}, {task_text_as_spoken}, {days_overdue}. Pure string builders,
// no dependencies. This is the Deno/edge port used by nag-scheduler + send-nag
// so the pushes read identically to the app's nag-ladder preview.
//
// `task` here is the SHORT parsed noun phrase ("the milk"), not the verbatim
// spoken sentence — the push body is punchy; the verbatim text lives on the card.

export type Tone = "gentle" | "playful" | "full_guilt";
export type NagStepKind = "nudge" | "firm" | "overdue" | "voice";

export type NagCopyContext = {
  /** Who assigned it (the pesterer), e.g. "Aisha". */
  assigner: string;
  /** Short task phrase, e.g. "the milk" / "book the dentist". */
  task: string;
  /** Whole days overdue (0 when not yet overdue). */
  daysOverdue?: number;
};

/** A composed push: title is the app-voice line, body carries the task/guilt. */
export type NagCopy = { title: string; body: string };

const TITLES: Record<NagStepKind, string> = {
  nudge: "Small reminder",
  firm: "Due today",
  overdue: "Still not done",
  voice: "Listen to this",
};

type Builder = (c: NagCopyContext) => string;

/**
 * Body copy per (step, tone). The escalation is emotional, not just louder:
 * gentle stays soft even overdue; full-guilt leans on "{assigner} can see it".
 */
const BODIES: Record<NagStepKind, Record<Tone, Builder>> = {
  nudge: {
    gentle: (c) => `Small reminder: ${c.task}.`,
    playful: (c) => `Psst — ${c.task}. Just planting the seed. 🌱`,
    full_guilt: (c) =>
      `${c.assigner} asked nicely: ${c.task}. Don’t make it weird.`,
  },
  firm: {
    gentle: (c) => `Today’s the day for ${c.task}, when you get a sec.`,
    playful: (c) => `${cap(c.task)} isn’t going to do itself.`,
    full_guilt: (c) =>
      `It’s due today. ${c.assigner} is definitely counting on ${c.task}.`,
  },
  overdue: {
    gentle: (c) => `Whenever you can: ${c.task}. No rush, but it’s waiting.`,
    playful: (c) =>
      `${cap(c.task)}, day ${Math.max(1, c.daysOverdue ?? 1)}. It’s starting to sulk.`,
    full_guilt: (c) =>
      `${c.assigner} can see this isn’t done${
        c.daysOverdue ? ` (${c.daysOverdue} days now)` : ""
      }. Just saying.`,
  },
  voice: {
    gentle: (c) => `${c.assigner} recorded a little reminder about ${c.task}.`,
    playful: (c) =>
      `${c.assigner} left you a voice note. You know what it’s about. (${c.task}.)`,
    full_guilt: (c) => `Tap to hear ${c.assigner} ask — again — about ${c.task}.`,
  },
};

function cap(s: string): string {
  return s.length ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Compose the push for a given escalation step + pair tone. */
export function nagCopy(
  step: NagStepKind,
  tone: Tone,
  ctx: NagCopyContext,
): NagCopy {
  return { title: TITLES[step], body: BODIES[step][tone](ctx) };
}

/**
 * The done-loop notification — spec §4 calls this "the core product": when the
 * assignee marks done, the assigner gets told. Always warm regardless of tone.
 */
export function doneCopy(ctx: { assignee: string; task: string }): NagCopy {
  return {
    title: "✓ Done",
    body: `${ctx.assignee} finished ${ctx.task}. You can stop wondering.`,
  };
}

/** Renegotiation: assignee proposes a new deadline → assigner approves/declines. */
export function proposalCopy(
  ctx: { assignee: string; task: string; when: string },
): NagCopy {
  return {
    title: "More time?",
    body: `${ctx.assignee} wants until ${ctx.when} for ${ctx.task}. Approve or decline.`,
  };
}

/** The assignee's confirmation once the assigner responds to a proposal. */
export function proposalResultCopy(
  ctx: { assigner: string; task: string; approved: boolean; when: string },
): NagCopy {
  return ctx.approved
    ? {
      title: "New deadline",
      body: `${ctx.assigner} gave you until ${ctx.when} for ${ctx.task}.`,
    }
    : {
      title: "Nice try",
      body: `${ctx.assigner} kept the original deadline for ${ctx.task}.`,
    };
}
