/**
 * AppStore — the single source of truth the screens read from. Wraps a
 * DataProvider (mock today, Supabase once configured) behind React context:
 * holds the loaded snapshot, exposes async actions that mutate the backend and
 * patch local state, and provides pure selectors (counterpart, names, add-pair
 * gate, task sorting). Screens never touch a provider directly.
 *
 * Kept deliberately small — no external state lib (see ARCHITECTURE.md). Heat and
 * time labels are derived at render from `Date.now()` via `src/domain`, never
 * stored, so cards age correctly without a store tick.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { getProvider, providerKind } from '../data';
import type { AddPairInput, CreateTaskInput, PairPatch } from '../data/provider';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';
import { registerForPushNotifications, type PushRegistration } from '../lib/notifications';
import { purchasePro, restorePro, type PurchaseResult } from '../lib/purchases';
import { heatOf } from '../domain/heat';
import type {
  AppSnapshot,
  DeadlineProposal,
  ID,
  Pair,
  ParsedTask,
  Task,
  User,
} from '../domain/types';
import { color } from '../theme/tokens';

type Actions = {
  createTask: (input: CreateTaskInput) => Promise<Task>;
  markDone: (taskId: ID) => Promise<Task>;
  cancelTask: (taskId: ID) => Promise<Task>;
  proposeDeadline: (taskId: ID, newDueAt: string) => Promise<DeadlineProposal>;
  resolveProposal: (proposalId: ID, approved: boolean) => Promise<void>;
  addPair: (input: AddPairInput) => Promise<Pair>;
  /** Get-or-create my own invite (a waiting pair I host with a minted code). */
  createInvite: () => Promise<Pair>;
  /** Drop my unused invite after I joined someone else's code instead. */
  discardInvite: (pairId: ID) => Promise<void>;
  /** Join by invite code; resolves to the host (counterpart) so callers can greet them by name. */
  joinPair: (code: string) => Promise<User>;
  /** Re-pull the full snapshot from the backend (e.g. after a realtime flip). */
  reload: () => Promise<void>;
  updatePair: (pairId: ID, patch: PairPatch) => Promise<Pair>;
  unpair: (pairId: ID) => Promise<void>;
  setPro: (isPro: boolean) => Promise<void>;
  /** Buy Pro via RevenueCat. On success is_pro is also flipped server-side by the
   *  webhook; we reflect it locally for instant unlock. Returns the outcome. */
  goPro: () => Promise<PurchaseResult>;
  /** Restore prior purchases (App Store requirement). */
  restorePurchases: () => Promise<PurchaseResult>;
  /** Request push permission + persist the Expo token. Returns the outcome so the
   *  caller can surface "not on this simulator" / "denied" without crashing. */
  registerPush: () => Promise<PushRegistration>;
  parseVoice: (input: { transcript?: string; pairId?: ID }) => Promise<ParsedTask>;
};

type Ctx = {
  me: User;
  people: Record<ID, User>;
  pairs: Pair[];
  tasks: Task[];
  proposals: DeadlineProposal[];
  backend: 'supabase' | 'mock';
} & Actions;

const AppContext = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const provider = useMemo(() => getProvider(), []);
  const [snap, setSnap] = useState<AppSnapshot | null>(null);

  const reload = useCallback<Actions['reload']>(async () => {
    const s = await provider.load();
    setSnap(s);
  }, [provider]);

  useEffect(() => {
    let alive = true;
    const reload = () => provider.load().then((s) => alive && setSnap(s));
    reload();

    // On the live backend, re-load whenever auth state changes (sign-in creates
    // the session AFTER the first load, so the empty boot snapshot is replaced
    // with the user's real pairs/tasks). No-op on the mock provider.
    let unsub: (() => void) | undefined;
    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient();
      const sub = sb?.auth?.onAuthStateChange(() => reload());
      unsub = sub?.data?.subscription?.unsubscribe?.bind(sub.data.subscription);
    }

    return () => {
      alive = false;
      unsub?.();
    };
  }, [provider]);

  const patchTask = useCallback((t: Task) => {
    setSnap((s) => (s ? { ...s, tasks: s.tasks.map((x) => (x.id === t.id ? t : x)) } : s));
  }, []);

  const createTask = useCallback<Actions['createTask']>(
    async (input) => {
      const t = await provider.createTask(input);
      setSnap((s) => (s ? { ...s, tasks: [t, ...s.tasks] } : s));
      return t;
    },
    [provider],
  );

  const markDone = useCallback<Actions['markDone']>(
    async (taskId) => {
      const t = await provider.setTaskStatus(taskId, 'done', new Date().toISOString());
      patchTask(t);
      return t;
    },
    [provider, patchTask],
  );

  const cancelTask = useCallback<Actions['cancelTask']>(
    async (taskId) => {
      const t = await provider.setTaskStatus(taskId, 'cancelled', new Date().toISOString());
      patchTask(t);
      return t;
    },
    [provider, patchTask],
  );

  const proposeDeadline = useCallback<Actions['proposeDeadline']>(
    async (taskId, newDueAt) => {
      const p = await provider.proposeDeadline(taskId, newDueAt);
      setSnap((s) => (s ? { ...s, proposals: [p, ...s.proposals] } : s));
      return p;
    },
    [provider],
  );

  const resolveProposal = useCallback<Actions['resolveProposal']>(
    async (proposalId, approved) => {
      const { proposal, task } = await provider.resolveProposal(proposalId, approved);
      setSnap((s) =>
        s
          ? {
              ...s,
              proposals: s.proposals.map((p) => (p.id === proposal.id ? proposal : p)),
              tasks: s.tasks.map((t) => (t.id === task.id ? task : t)),
            }
          : s,
      );
    },
    [provider],
  );

  const addPair = useCallback<Actions['addPair']>(
    async (input) => {
      const { pair, counterpart } = await provider.addPair(input);
      setSnap((s) =>
        s
          ? { ...s, pairs: [...s.pairs, pair], people: { ...s.people, [counterpart.id]: counterpart } }
          : s,
      );
      return pair;
    },
    [provider],
  );

  const createInvite = useCallback<Actions['createInvite']>(async () => {
    const pair = await provider.createInvite();
    // Upsert by id — create_invite is idempotent, so a repeat call returns the
    // same waiting pair; never let it appear twice in the snapshot.
    setSnap((s) =>
      s
        ? {
            ...s,
            pairs: s.pairs.some((p) => p.id === pair.id)
              ? s.pairs.map((p) => (p.id === pair.id ? pair : p))
              : [...s.pairs, pair],
          }
        : s,
    );
    return pair;
  }, [provider]);

  const discardInvite = useCallback<Actions['discardInvite']>(
    async (pairId) => {
      await provider.discardInvite(pairId);
      setSnap((s) => (s ? { ...s, pairs: s.pairs.filter((p) => p.id !== pairId) } : s));
    },
    [provider],
  );

  const joinPair = useCallback<Actions['joinPair']>(
    async (code) => {
      const { pair, counterpart } = await provider.joinPair(code);
      setSnap((s) =>
        s
          ? { ...s, pairs: [...s.pairs, pair], people: { ...s.people, [counterpart.id]: counterpart } }
          : s,
      );
      return counterpart;
    },
    [provider],
  );

  const updatePair = useCallback<Actions['updatePair']>(
    async (pairId, patch) => {
      const p = await provider.updatePair(pairId, patch);
      setSnap((s) => (s ? { ...s, pairs: s.pairs.map((x) => (x.id === p.id ? p : x)) } : s));
      return p;
    },
    [provider],
  );

  const unpair = useCallback<Actions['unpair']>(
    async (pairId) => {
      await provider.unpair(pairId);
      setSnap((s) =>
        s
          ? { ...s, pairs: s.pairs.map((p) => (p.id === pairId ? { ...p, status: 'ended' } : p)) }
          : s,
      );
    },
    [provider],
  );

  const setPro = useCallback<Actions['setPro']>(
    async (isPro) => {
      const me = await provider.setPro(isPro);
      setSnap((s) => (s ? { ...s, me, people: { ...s.people, [me.id]: me } } : s));
    },
    [provider],
  );

  const reflectPro = useCallback(() => {
    setSnap((s) => (s ? { ...s, me: { ...s.me, is_pro: true } } : s));
  }, []);

  const goPro = useCallback<Actions['goPro']>(async () => {
    const result = await purchasePro(snap?.me.id ?? '');
    if (result.status === 'ok' && result.isPro) reflectPro();
    return result;
  }, [snap?.me.id, reflectPro]);

  const restorePurchases = useCallback<Actions['restorePurchases']>(async () => {
    const result = await restorePro(snap?.me.id ?? '');
    if (result.status === 'ok' && result.isPro) reflectPro();
    return result;
  }, [snap?.me.id, reflectPro]);

  const registerPush = useCallback<Actions['registerPush']>(async () => {
    const result = await registerForPushNotifications();
    if (result.status === 'ok') {
      // Persist the token so nag-scheduler can reach this device. Reflect it
      // locally too; swallow write errors (a missing token just means no nags,
      // not a crashed onboarding).
      try {
        await provider.setPushToken(result.token);
        setSnap((s) =>
          s ? { ...s, me: { ...s.me, expo_push_token: result.token } } : s,
        );
      } catch {
        /* offline / RLS blip — token can be re-registered from Settings later */
      }
    }
    return result;
  }, [provider]);

  const parseVoice = useCallback<Actions['parseVoice']>((input) => provider.parseVoice(input), [provider]);

  const value = useMemo<Ctx | null>(() => {
    if (!snap) return null;
    return {
      me: snap.me,
      people: snap.people,
      pairs: snap.pairs,
      tasks: snap.tasks,
      proposals: snap.proposals,
      backend: providerKind(),
      createTask,
      markDone,
      cancelTask,
      proposeDeadline,
      resolveProposal,
      addPair,
      createInvite,
      discardInvite,
      joinPair,
      updatePair,
      unpair,
      setPro,
      goPro,
      restorePurchases,
      registerPush,
      parseVoice,
      reload,
    };
  }, [
    snap,
    createTask,
    markDone,
    cancelTask,
    proposeDeadline,
    resolveProposal,
    addPair,
    createInvite,
    discardInvite,
    joinPair,
    updatePair,
    unpair,
    setPro,
    goPro,
    restorePurchases,
    registerPush,
    parseVoice,
    reload,
  ]);

  if (!value) {
    return (
      <View style={{ flex: 1, backgroundColor: color.paper, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={color.ink} />
      </View>
    );
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

/** Access the store. Throws if used outside <AppProvider> (a wiring bug). */
export function useApp(): Ctx {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within <AppProvider>');
  return ctx;
}

/* ------------------------------------------------------------------ *
 * SELECTORS — pure helpers over the store's data. Exported so screens
 * share one definition of "who's my counterpart" / "can I add a pair".
 * ------------------------------------------------------------------ */

/** Active pairs (a `waiting` pair isn't usable for tasks yet, an `ended` one no longer is). */
export function activePairs(pairs: Pair[]): Pair[] {
  return pairs.filter((p) => p.status === 'active');
}

/**
 * Tasks belonging to a still-active pair. Unpairing is a soft delete (the pair
 * flips to `ended`), so its tasks stay in the snapshot as history — they must
 * not keep showing on the fridge or being counted.
 */
export function tasksInActivePairs(tasks: Task[], pairs: Pair[]): Task[] {
  const live = new Set(activePairs(pairs).map((p) => p.id));
  return tasks.filter((t) => live.has(t.pair_id));
}

/** The member of a pair who isn't me. */
export function counterpartId(pair: Pair, meId: ID): ID {
  return pair.member_a === meId ? (pair.member_b ?? pair.member_a) : pair.member_a;
}

export function personName(people: Record<ID, User>, id: ID): string {
  return people[id]?.name ?? 'Someone';
}

/**
 * Free tier = 1 active pair; Pro = unlimited (spec §5). Returns false when a
 * non-Pro user already has an active pair → the caller routes to the paywall.
 */
export function canAddPair(me: User, pairs: Pair[]): boolean {
  return me.is_pro || activePairs(pairs).length < 1;
}

/** Overdue first, then soonest due; undated tasks sink to the bottom. */
export function sortByUrgency(tasks: Task[], now: number): Task[] {
  return [...tasks].sort((a, b) => {
    const aOver = heatOf(a, now) === 'overdue' ? 0 : 1;
    const bOver = heatOf(b, now) === 'overdue' ? 0 : 1;
    if (aOver !== bOver) return aOver - bOver;
    const at = a.due_at ? new Date(a.due_at).getTime() : Number.POSITIVE_INFINITY;
    const bt = b.due_at ? new Date(b.due_at).getTime() : Number.POSITIVE_INFINITY;
    return at - bt;
  });
}
