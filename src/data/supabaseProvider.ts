/**
 * Supabase-backed DataProvider (spec §5). Dormant until `@supabase/supabase-js`
 * is installed and env is set — `src/data/index.ts` only selects it when
 * `isSupabaseConfigured()`. Row shapes map 1:1 to the migrations the backend
 * team wrote in `supabase/migrations`. RLS enforces members-only access, so the
 * queries here don't re-filter by membership beyond what's needed for shape.
 *
 * The client is typed `any` (the package isn't a build-time dep); this file must
 * still typecheck, so we keep the mapping explicit and defensive.
 */

import type { AppSnapshot, DeadlineProposal, ID, Pair, ParsedTask, Task, User } from '../domain/types';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';
import type { AddPairInput, CreateTaskInput, DataProvider, PairPatch } from './provider';

function client(): any {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Supabase not configured — set EXPO_PUBLIC_SUPABASE_* and install the client.');
  return sb;
}

async function currentUserId(sb: any): Promise<ID> {
  const id = await maybeUserId(sb);
  if (!id) throw new Error('Not signed in');
  return id;
}

/** The signed-in user id, or null when there's no session yet (pre-auth boot). */
async function maybeUserId(sb: any): Promise<ID | null> {
  const { data } = await sb.auth.getUser();
  return data?.user?.id ?? null;
}

/** Snapshot shown before anyone signs in — the app boots to Welcome, not a hang. */
function emptySnapshot(myId: ID | null): AppSnapshot {
  const id = myId ?? 'anonymous';
  const me: User = { id, name: 'You', is_pro: false, created_at: new Date().toISOString() };
  return { me, people: { [id]: me }, pairs: [], tasks: [], proposals: [] };
}

export function createSupabaseProvider(): DataProvider {
  return {
    async load(): Promise<AppSnapshot> {
      const sb = client();
      const myId = await maybeUserId(sb);
      // No session yet (OAuth/anon sign-in not completed): boot to an empty,
      // signed-out snapshot instead of throwing — the router shows Welcome/Sign-in.
      if (!myId) return emptySnapshot(null);

      const [pairsRes, tasksRes] = await Promise.all([
        sb.from('pairs').select('*'), // RLS scopes to my pairs
        sb.from('tasks').select('*'),
      ]);
      const pairs: Pair[] = pairsRes.data ?? [];
      const tasks: Task[] = tasksRes.data ?? [];

      // People = everyone referenced by my pairs (RLS lets me read them).
      const memberIds = new Set<ID>([myId]);
      pairs.forEach((p) => {
        memberIds.add(p.member_a);
        if (p.member_b) memberIds.add(p.member_b);
      });
      const usersRes = await sb.from('users').select('*').in('id', Array.from(memberIds));
      const users: User[] = usersRes.data ?? [];
      const people: Record<ID, User> = {};
      users.forEach((u) => (people[u.id] = u));
      const me = people[myId] ?? { id: myId, name: 'You', is_pro: false, created_at: new Date().toISOString() };

      const taskIds = tasks.map((t) => t.id);
      const propRes = taskIds.length
        ? await sb.from('deadline_proposals').select('*').in('task_id', taskIds)
        : { data: [] };
      const proposals: DeadlineProposal[] = propRes.data ?? [];

      return { me, people, pairs, tasks, proposals };
    },

    async createTask(input: CreateTaskInput): Promise<Task> {
      const sb = client();
      const assigner_id = await currentUserId(sb);
      const { data, error } = await sb
        .from('tasks')
        .insert({
          pair_id: input.pair_id,
          assigner_id,
          assignee_id: input.assignee_id,
          text_as_spoken: input.text_as_spoken,
          parsed_title: input.parsed_title,
          due_at: input.due_at,
          priority: input.priority ?? 'normal',
          status: 'open',
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async setTaskStatus(taskId, status, now) {
      const sb = client();
      const { data, error } = await sb
        .from('tasks')
        .update({ status, done_at: status === 'done' ? now : null })
        .eq('id', taskId)
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async proposeDeadline(taskId, newDueAt) {
      const sb = client();
      const proposed_by = await currentUserId(sb);
      const { data, error } = await sb
        .from('deadline_proposals')
        .insert({ task_id: taskId, proposed_by, new_due_at: newDueAt, status: 'pending' })
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async resolveProposal(proposalId, approved) {
      const sb = client();
      const status = approved ? 'approved' : 'declined';
      const { data: proposal, error } = await sb
        .from('deadline_proposals')
        .update({ status })
        .eq('id', proposalId)
        .select()
        .single();
      if (error) throw error;
      let task: Task;
      if (approved) {
        const upd = await sb
          .from('tasks')
          .update({ due_at: proposal.new_due_at })
          .eq('id', proposal.task_id)
          .select()
          .single();
        if (upd.error) throw upd.error;
        task = upd.data;
      } else {
        const cur = await sb.from('tasks').select('*').eq('id', proposal.task_id).single();
        if (cur.error) throw cur.error;
        task = cur.data;
      }
      return { proposal, task };
    },

    async addPair(input: AddPairInput) {
      const sb = client();
      const created_by = await currentUserId(sb);
      // Real flow: look up the counterpart by their invite code; here we insert a
      // waiting pair keyed on the code. member_b resolves when they accept.
      const { data: pair, error } = await sb
        .from('pairs')
        .insert({
          code: input.code,
          created_by,
          member_a: created_by,
          member_b: null,
          tone: input.tone ?? 'playful',
          magnet_color: input.magnet_color,
          quiet_hours_start: '22:00',
          quiet_hours_end: '08:00',
          status: 'waiting',
        })
        .select()
        .single();
      if (error) throw error; // free-tier trigger raises here for non-Pro users
      const counterpart: User = {
        id: pair.member_b ?? 'pending',
        name: input.counterpartName,
        is_pro: false,
        created_at: new Date().toISOString(),
      };
      return { pair, counterpart };
    },

    async createInvite() {
      const sb = client();
      await currentUserId(sb); // fail fast if there's no session yet
      // create_invite (0007) mints a unique code + opens the waiting pair, or
      // returns the caller's existing open invite. SECURITY DEFINER — the
      // free-tier trigger still runs, so this rejects a non-Pro user's 2nd pair.
      const { data: pair, error } = await sb.rpc('create_invite');
      if (error) throw error;
      return pair as Pair;
    },

    async discardInvite(pairId) {
      const sb = client();
      const { error } = await sb.rpc('discard_invite', { pair_id: pairId });
      if (error) throw error;
    },

    async joinPair(code: string) {
      const sb = client();
      const myId = await currentUserId(sb);
      // join_pair validates the code, sets member_b = auth.uid(), flips to active,
      // and returns the pair row (SECURITY DEFINER — bypasses the pair UPDATE policy
      // the joiner can't yet satisfy). Raises if no open pair matches.
      const { data: pair, error } = await sb.rpc('join_pair', { invite_code: code.trim() });
      if (error) throw error;

      const hostId = pair.member_a === myId ? pair.member_b : pair.member_a;
      let counterpart: User = {
        id: hostId ?? 'pending',
        name: 'Someone',
        is_pro: false,
        created_at: new Date().toISOString(),
      };
      if (hostId) {
        const { data: user } = await sb.from('users').select('*').eq('id', hostId).single();
        if (user) counterpart = user;
      }
      return { pair, counterpart };
    },

    async updatePair(pairId, patch: PairPatch) {
      const sb = client();
      const { data, error } = await sb.from('pairs').update(patch).eq('id', pairId).select().single();
      if (error) throw error;
      return data;
    },

    async unpair(pairId) {
      const sb = client();
      const { error } = await sb.from('pairs').update({ status: 'ended' }).eq('id', pairId);
      if (error) throw error;
      return pairId;
    },

    async setPro(isPro) {
      const sb = client();
      const id = await currentUserId(sb);
      const { data, error } = await sb.from('users').update({ is_pro: isPro }).eq('id', id).select().single();
      if (error) throw error;
      return data;
    },

    async setPushToken(token) {
      const sb = client();
      const id = await currentUserId(sb);
      const { error } = await sb.from('users').update({ expo_push_token: token }).eq('id', id);
      if (error) throw error;
    },

    async parseVoice(input): Promise<ParsedTask> {
      const sb = client();
      const { data, error } = await sb.functions.invoke('parse-voice', {
        body: { transcript: input.transcript, pair_id: input.pairId },
      });
      if (error) throw error;
      return data as ParsedTask;
    },
  };
}

/** Re-exported so callers can branch without importing the lib module directly. */
export { isSupabaseConfigured };
