/**
 * In-memory DataProvider — the walkable backend for UI-first development
 * (spec: "There is no backend yet"). Seeds a realistic multi-pair Pro account so
 * the Fridge (S5), detail (S6), and settings (S8) are rich on first launch, then
 * mutates that snapshot as the user acts. All timings are relative to load time
 * so heat/overdue derive correctly against `Date.now()`.
 *
 * Everything is Promise-wrapped and clones on read so the store treats it exactly
 * like the async Supabase provider — the only difference is the import in index.ts.
 */

import type { AppSnapshot, DeadlineProposal, ID, Pair, ParsedTask, Task, User } from '../domain/types';
import { magnetByIndex } from '../theme/tokens';
import type { AddPairInput, CreateTaskInput, DataProvider, PairPatch } from './provider';

const HOUR = 3_600_000;
const DAY = 86_400_000;

let counter = 1000;
function nextId(prefix: string): string {
  counter += 1;
  return `${prefix}_${counter}`;
}

/** Build the seed snapshot fresh each load so timings track the current clock. */
function seed(): AppSnapshot {
  const now = Date.now();
  const iso = (t: number) => new Date(t).toISOString();

  const me: User = {
    id: 'me',
    name: 'You',
    is_pro: true,
    expo_push_token: null,
    created_at: iso(now - 40 * DAY),
  };
  const mum: User = { id: 'mum', name: 'Mum', is_pro: false, created_at: iso(now - 30 * DAY) };
  const aisha: User = { id: 'aisha', name: 'Aisha', is_pro: false, created_at: iso(now - 20 * DAY) };
  const priya: User = { id: 'priya', name: 'Priya', is_pro: false, created_at: iso(now - 10 * DAY) };

  const pairMum: Pair = {
    id: 'pair_mum',
    code: 'MUM-114',
    created_by: 'mum',
    member_a: 'mum',
    member_b: 'me',
    tone: 'playful',
    magnet_color: 'cobalt',
    quiet_hours_start: '22:00',
    quiet_hours_end: '08:00',
    status: 'active',
    created_at: iso(now - 30 * DAY),
  };
  const pairAisha: Pair = {
    id: 'pair_aisha',
    code: 'AIS-720',
    created_by: 'me',
    member_a: 'me',
    member_b: 'aisha',
    tone: 'full_guilt',
    magnet_color: 'teal',
    quiet_hours_start: '23:00',
    quiet_hours_end: '07:30',
    status: 'active',
    created_at: iso(now - 20 * DAY),
  };
  const pairPriya: Pair = {
    id: 'pair_priya',
    code: 'PRI-305',
    created_by: 'priya',
    member_a: 'priya',
    member_b: 'me',
    tone: 'gentle',
    magnet_color: 'coral',
    quiet_hours_start: '22:30',
    quiet_hours_end: '08:00',
    status: 'active',
    created_at: iso(now - 10 * DAY),
  };

  const tasks: Task[] = [
    // For me (I'm the assignee) —
    task('pair_mum', 'mum', 'me', 'Don’t forget the milk again please', 'Buy milk', now + 5 * DAY, now - 6 * HOUR),
    task('pair_priya', 'priya', 'me', 'Send me the flat photos before the viewing', 'Send flat photos', now + 1 * DAY, now - 2 * DAY),
    task('pair_aisha', 'aisha', 'me', 'Book the dentist!!', 'Book dentist', now - 3 * DAY, now - 8 * DAY, 'high'),
    // By me (I'm the assigner) —
    task('pair_aisha', 'me', 'aisha', 'Call the landlord about the leak', 'Call landlord', now + 2 * DAY, now - 12 * HOUR),
    task('pair_mum', 'me', 'mum', 'Reply to the group chat about Sunday', 'Reply about Sunday', now - 1 * DAY, now - 3 * DAY),
  ];

  function task(
    pair_id: ID,
    assigner_id: ID,
    assignee_id: ID,
    spoken: string,
    title: string,
    dueMs: number,
    createdMs: number,
    priority: 'normal' | 'high' = 'normal',
  ): Task {
    return {
      id: nextId('task'),
      pair_id,
      assigner_id,
      assignee_id,
      text_as_spoken: spoken,
      parsed_title: title,
      due_at: iso(dueMs),
      priority,
      status: 'open',
      done_at: null,
      created_at: iso(createdMs),
    };
  }

  return {
    me,
    people: { me, mum, aisha, priya },
    pairs: [pairMum, pairAisha, pairPriya],
    tasks,
    proposals: [],
  };
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** A stateful mock backend. One instance backs the whole app session. */
export function createMockProvider(): DataProvider {
  const db = seed();

  const findTask = (id: ID) => {
    const t = db.tasks.find((x) => x.id === id);
    if (!t) throw new Error(`task ${id} not found`);
    return t;
  };
  const findPair = (id: ID) => {
    const p = db.pairs.find((x) => x.id === id);
    if (!p) throw new Error(`pair ${id} not found`);
    return p;
  };

  return {
    async load() {
      return clone(db);
    },

    async createTask(input: CreateTaskInput) {
      const pair = findPair(input.pair_id);
      const task: Task = {
        id: nextId('task'),
        pair_id: input.pair_id,
        assigner_id: db.me.id,
        assignee_id: input.assignee_id,
        text_as_spoken: input.text_as_spoken,
        parsed_title: input.parsed_title,
        due_at: input.due_at,
        priority: input.priority ?? 'normal',
        status: 'open',
        done_at: null,
        created_at: new Date().toISOString(),
      };
      void pair;
      db.tasks.unshift(task);
      return clone(task);
    },

    async setTaskStatus(taskId, status, now) {
      const t = findTask(taskId);
      t.status = status;
      t.done_at = status === 'done' ? now : null;
      return clone(t);
    },

    async proposeDeadline(taskId, newDueAt) {
      const proposal: DeadlineProposal = {
        id: nextId('prop'),
        task_id: taskId,
        proposed_by: db.me.id,
        new_due_at: newDueAt,
        status: 'pending',
        created_at: new Date().toISOString(),
      };
      db.proposals.unshift(proposal);
      return clone(proposal);
    },

    async resolveProposal(proposalId, approved) {
      const proposal = db.proposals.find((p) => p.id === proposalId);
      if (!proposal) throw new Error(`proposal ${proposalId} not found`);
      proposal.status = approved ? 'approved' : 'declined';
      const task = findTask(proposal.task_id);
      if (approved) task.due_at = proposal.new_due_at;
      return { proposal: clone(proposal), task: clone(task) };
    },

    async addPair(input: AddPairInput) {
      const counterpart: User = {
        id: nextId('user'),
        name: input.counterpartName,
        is_pro: false,
        created_at: new Date().toISOString(),
      };
      const pair: Pair = {
        id: nextId('pair'),
        code: input.code,
        created_by: db.me.id,
        member_a: db.me.id,
        member_b: counterpart.id,
        tone: input.tone ?? 'playful',
        magnet_color: input.magnet_color,
        quiet_hours_start: '22:00',
        quiet_hours_end: '08:00',
        status: 'active',
        created_at: new Date().toISOString(),
      };
      db.people[counterpart.id] = counterpart;
      db.pairs.push(pair);
      return { pair: clone(pair), counterpart: clone(counterpart) };
    },

    async createInvite() {
      // Get-or-create my open invite so S3 shows a real (if local) code. The
      // walkable mock has no second device to join it — the flow moves forward
      // via "enter theirs" below — but keeping a persisted waiting pair mirrors
      // the live shape (and lets discardInvite clean it up on join).
      const existing = db.pairs.find(
        (p) => p.created_by === db.me.id && p.status === 'waiting' && !p.member_b,
      );
      if (existing) return clone(existing);
      const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
      const rand = (s: string) => s[Math.floor(Math.random() * s.length)];
      const code =
        rand(letters) + rand(letters) + rand(letters) +
        String(Math.floor(Math.random() * 1000)).padStart(3, '0');
      const pair: Pair = {
        id: nextId('pair'),
        code,
        created_by: db.me.id,
        member_a: db.me.id,
        member_b: null,
        tone: 'playful',
        magnet_color: magnetByIndex(db.pairs.length).name,
        quiet_hours_start: '22:00',
        quiet_hours_end: '08:00',
        status: 'waiting',
        created_at: new Date().toISOString(),
      };
      db.pairs.push(pair);
      return clone(pair);
    },

    async discardInvite(pairId) {
      db.pairs = db.pairs.filter(
        (p) => !(p.id === pairId && p.created_by === db.me.id && p.status === 'waiting' && !p.member_b),
      );
    },

    async joinPair(code: string) {
      // Simulate joining a host's waiting pair: the host becomes member_a (the
      // counterpart), I'm member_b, and the pair lands active.
      const counterpart: User = {
        id: nextId('user'),
        name: 'Aisha',
        is_pro: false,
        created_at: new Date().toISOString(),
      };
      const pair: Pair = {
        id: nextId('pair'),
        code: code.trim().toUpperCase(),
        created_by: counterpart.id,
        member_a: counterpart.id,
        member_b: db.me.id,
        tone: 'playful',
        magnet_color: 'teal',
        quiet_hours_start: '22:00',
        quiet_hours_end: '08:00',
        status: 'active',
        created_at: new Date().toISOString(),
      };
      db.people[counterpart.id] = counterpart;
      db.pairs.push(pair);
      return { pair: clone(pair), counterpart: clone(counterpart) };
    },

    async updatePair(pairId, patch: PairPatch) {
      const p = findPair(pairId);
      Object.assign(p, patch);
      return clone(p);
    },

    async unpair(pairId) {
      db.pairs = db.pairs.filter((p) => p.id !== pairId);
      db.tasks = db.tasks.filter((t) => t.pair_id !== pairId);
      return pairId;
    },

    async setPro(isPro) {
      db.me.is_pro = isPro;
      db.people[db.me.id] = db.me;
      return clone(db.me);
    },

    async setPushToken(token) {
      db.me.expo_push_token = token;
      db.people[db.me.id] = db.me;
    },

    async parseVoice() {
      // Canned parse for the mocked mic (matches the S4 tutorial transcript).
      const parsed: ParsedTask = {
        task: 'Book the dentist',
        assignee: null, // multi-pair → resolved by the picker, never guessed
        due: new Date(Date.now() + 3 * DAY).toISOString(),
        priority: 'normal',
      };
      return parsed;
    },
  };
}
