/**
 * Domain model — the shape of the data the app moves around, mirroring the
 * Supabase schema in spec §5. This is the contract shared by the frontend store
 * and the backend (migrations + edge functions). Keep field names in sync with
 * the SQL columns so the Supabase data provider can map 1:1.
 *
 * IDs and timestamps are ISO strings client-side (Supabase returns `timestamptz`
 * as ISO). We keep the model close to the tables and derive presentation (heat,
 * due labels, nag ladder) in `heat.ts` / `format.ts` — never store derived state.
 */

import type { MagnetName } from '../theme/tokens';
import type { Tone } from '../components/ToneSelector';

export type ID = string;

/** Escalation rung — spec §4 nag ladder. */
export type NagStepKind = 'nudge' | 'firm' | 'overdue' | 'voice';

export type TaskStatus = 'open' | 'done' | 'cancelled';
export type PairStatus = 'waiting' | 'active' | 'ended';
export type TaskPriority = 'normal' | 'high';
export type ProposalStatus = 'pending' | 'approved' | 'declined';

export type User = {
  id: ID;
  name: string;
  avatar_url?: string | null;
  /** Expo push token; null until notifications are granted on a device. */
  expo_push_token?: string | null;
  /** Pro unlocks unlimited pairs; free tier = 1 active pair (spec §5). */
  is_pro: boolean;
  created_at: string;
};

export type Pair = {
  id: ID;
  /** Invite code, e.g. "FRJ-482". */
  code: string;
  created_by: ID;
  member_a: ID;
  /** null while status === 'waiting' (the other side hasn't joined yet). */
  member_b: ID | null;
  tone: Tone;
  magnet_color: MagnetName;
  /** Local "HH:mm" quiet-hours window; nags pause inside it. */
  quiet_hours_start: string;
  quiet_hours_end: string;
  status: PairStatus;
  created_at: string;
};

export type Task = {
  id: ID;
  pair_id: ID;
  assigner_id: ID;
  assignee_id: ID;
  /** Verbatim spoken text — rendered exactly, never paraphrased (spec §1). */
  text_as_spoken: string;
  /** Short LLM-parsed title used in chips/lists. */
  parsed_title: string;
  /** ISO datetime the task is due, or null if no deadline was parsed. */
  due_at: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  done_at: string | null;
  created_at: string;
};

export type Nag = {
  id: ID;
  task_id: ID;
  step: NagStepKind;
  scheduled_at: string;
  sent_at: string | null;
  tone: Tone;
};

export type DeadlineProposal = {
  id: ID;
  task_id: ID;
  proposed_by: ID;
  new_due_at: string;
  status: ProposalStatus;
  created_at: string;
};

export type VoiceNote = {
  id: ID;
  pair_id: ID;
  recorded_by: ID;
  audio_url: string;
};

/** The full local snapshot the store holds and the mock provider seeds. */
export type AppSnapshot = {
  me: User;
  /** Everyone the current user shares a pair with, keyed by id (for name lookup). */
  people: Record<ID, User>;
  pairs: Pair[];
  tasks: Task[];
  proposals: DeadlineProposal[];
};

/** What the voice pipeline (Whisper + one LLM call) returns — spec §0 / §4. */
export type ParsedTask = {
  task: string;
  /** Resolved assignee user id, or null when ambiguous/missing (never guess). */
  assignee: ID | null;
  /** ISO datetime, or null. */
  due: string | null;
  priority: TaskPriority;
};
