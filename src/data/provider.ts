/**
 * DataProvider — the single seam between the app and its backend. The store
 * talks only to this interface, so the UI is identical whether it's backed by
 * the in-memory mock (today) or Supabase (once configured). Every method returns
 * the rows it changed so the store can patch its local snapshot without a reload.
 *
 * Swap implementations in `src/data/index.ts` based on whether Supabase env is set.
 */

import type {
  AppSnapshot,
  DeadlineProposal,
  ID,
  Pair,
  ParsedTask,
  Task,
  TaskPriority,
  User,
} from '../domain/types';
import type { Tone } from '../components/ToneSelector';
import type { MagnetName } from '../theme/tokens';

export type CreateTaskInput = {
  pair_id: ID;
  assignee_id: ID;
  text_as_spoken: string;
  parsed_title: string;
  due_at: string | null;
  priority?: TaskPriority;
};

export type AddPairInput = {
  /** Their invite code (or ours, when we minted it and they'll join). */
  code: string;
  /** Display name for the counterpart (mock: derived from the code flow). */
  counterpartName: string;
  magnet_color: MagnetName;
  tone?: Tone;
};

export type PairPatch = Partial<
  Pick<Pair, 'tone' | 'quiet_hours_start' | 'quiet_hours_end' | 'magnet_color'>
>;

export interface DataProvider {
  /** Full snapshot for the signed-in user (their pairs, people, tasks, proposals). */
  load(): Promise<AppSnapshot>;

  createTask(input: CreateTaskInput): Promise<Task>;
  /** Mark done (sets done_at + fires the done-loop notification) or cancel. */
  setTaskStatus(taskId: ID, status: 'done' | 'cancelled', now: string): Promise<Task>;

  /** Assignee asks for more time → a pending proposal the assigner resolves. */
  proposeDeadline(taskId: ID, newDueAt: string): Promise<DeadlineProposal>;
  resolveProposal(
    proposalId: ID,
    approved: boolean,
  ): Promise<{ proposal: DeadlineProposal; task: Task }>;

  addPair(input: AddPairInput): Promise<{ pair: Pair; counterpart: User }>;

  /**
   * Get-or-create the caller's own invite: a `waiting` pair they host, with a
   * freshly minted unique code (spec S3 "your invite code"). Idempotent — safe
   * to call on every S3 mount; returns the existing open invite if one exists.
   * The host shares `pair.code`; a joiner flips it to `active` via joinPair.
   */
  createInvite(): Promise<Pair>;

  /**
   * Drop an unused invite the caller hosts (they joined someone else's code
   * instead, so their own waiting pair would otherwise linger and count against
   * the free-tier limit). No-op unless the pair is theirs and still waiting.
   */
  discardInvite(pairId: ID): Promise<void>;

  /**
   * Join an existing waiting pair by the host's invite code (spec S3 "enter
   * theirs"). Sets member_b = me and flips the pair to `active` — backed by the
   * `join_pair(code)` SECURITY DEFINER RPC (a not-yet-member can't pass the pair
   * UPDATE policy directly). Returns the now-active pair and the host as the
   * counterpart. Throws if no open pair matches the code.
   */
  joinPair(code: string): Promise<{ pair: Pair; counterpart: User }>;

  updatePair(pairId: ID, patch: PairPatch): Promise<Pair>;
  /** Soft-delete: flips the pair's status to 'ended'. Tasks (and their history) are kept. */
  unpair(pairId: ID): Promise<ID>;

  /** Toggle Pro (paywall / dev). Free tier = 1 active pair. */
  setPro(isPro: boolean): Promise<User>;

  /** Store my Expo push token so nag-scheduler can reach this device (spec §4). */
  setPushToken(token: string): Promise<void>;

  /**
   * Voice → parsed task. Backed by Whisper + one LLM call in production
   * (spec §0); the mock returns a canned parse. `assignee` is null when the
   * WHO is ambiguous in a multi-pair account — never guessed.
   */
  parseVoice(input: { transcript?: string; pairId?: ID }): Promise<ParsedTask>;
}
