import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BigButton,
  MicButton,
  PersonPicker,
  StickyTask,
  Tabs,
  VoiceSheet,
  type PersonOption,
  type VoiceSheetChip,
} from '../src/components';
import { dueChip, dueLabel, relativeDay } from '../src/domain/format';
import { daysOverdue, heatOf } from '../src/domain/heat';
import type { ID, ParsedTask, Task } from '../src/domain/types';
import {
  activePairs,
  canAddPair,
  counterpartId,
  personName,
  sortByUrgency,
  tasksInActivePairs,
  useApp,
} from '../src/store/AppStore';
import { border, color, inkAlpha, magnetColor, micSize, radius, space, type } from '../src/theme/tokens';

type TabKey = 'me' | 'by';
const ALL = 'all';

/**
 * S5 Home — "The Fridge" (spec §3). For me / By me tabs, per-pair filter chips
 * (only at 2+ pairs), overdue-first sort, empty state, and the mic that opens
 * the VoiceSheet (S7). Adding a pair on the free tier routes to the paywall.
 * This replaces the onboarding landing stub.
 */
export default function Home() {
  const router = useRouter();
  const app = useApp();
  const now = Date.now();

  const [tab, setTab] = useState<TabKey>('me');
  const [pairFilter, setPairFilter] = useState<string>(ALL);
  const [sheetOpen, setSheetOpen] = useState(false);

  const pairs = useMemo(() => activePairs(app.pairs), [app.pairs]);
  const showFilters = pairs.length >= 2;

  // Stable option list for the voice person-picker (identity matters: the
  // VoiceFlow reset effect keys off it, so it must not churn every render).
  const voicePairs = useMemo<PersonOption[]>(
    () =>
      pairs.map((p) => ({
        pairId: p.id,
        name: personName(app.people, counterpartId(p, app.me.id)),
        magnet: p.magnet_color,
      })),
    [pairs, app.people, app.me.id],
  );

  // Tasks for each tab (open only, and only from pairs that are still live —
  // an unpaired pair's tasks are kept as history but leave the fridge).
  const live = useMemo(() => tasksInActivePairs(app.tasks, app.pairs), [app.tasks, app.pairs]);
  const forMe = useMemo(
    () => live.filter((t) => t.status === 'open' && t.assignee_id === app.me.id),
    [live, app.me.id],
  );
  const byMe = useMemo(
    () => live.filter((t) => t.status === 'open' && t.assigner_id === app.me.id),
    [live, app.me.id],
  );

  const base = tab === 'me' ? forMe : byMe;
  const filtered = pairFilter === ALL ? base : base.filter((t) => t.pair_id === pairFilter);
  const list = sortByUrgency(filtered, now);

  const count = list.length;
  const kicker =
    count === 0
      ? 'THE FRIDGE IS CLEAR'
      : `${count} ${count === 1 ? 'THING' : 'THINGS'} BEFORE IT GETS AWKWARD`;

  const onAddSomeone = () => {
    if (canAddPair(app.me, app.pairs)) router.push('/pair');
    else router.push('/paywall');
  };

  // The other party on a card: for "For me" it's who assigned it; for "By me" it's the assignee.
  const otherId = (t: Task): ID => (t.assigner_id === app.me.id ? t.assignee_id : t.assigner_id);

  const pairById = (id: string) => app.pairs.find((p) => p.id === id);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.head}>
        <View style={styles.headRow}>
          <Text style={styles.kicker}>{kicker}</Text>
          <Pressable onPress={() => router.push('/settings')} hitSlop={10} accessibilityLabel="Settings">
            <Text style={styles.gear}>☰</Text>
          </Pressable>
        </View>
        <Text style={styles.title}>The Fridge</Text>

        <Tabs
          style={styles.tabs}
          value={tab}
          onChange={(k) => setTab(k as TabKey)}
          items={[
            { key: 'me', label: 'For me', count: forMe.length },
            { key: 'by', label: 'By me', count: byMe.length },
          ]}
        />

        {showFilters && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filters}
          >
            <FilterChip label="All" active={pairFilter === ALL} onPress={() => setPairFilter(ALL)} />
            {pairs.map((p) => (
              <FilterChip
                key={p.id}
                label={personName(app.people, counterpartId(p, app.me.id))}
                dot={magnetColor(p.magnet_color)}
                active={pairFilter === p.id}
                onPress={() => setPairFilter(p.id)}
              />
            ))}
          </ScrollView>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.feed} showsVerticalScrollIndicator={false}>
        {count === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyMagnet} />
            <Text style={styles.emptyText}>Nothing on the fridge.{'\n'}Suspicious.</Text>
          </View>
        ) : (
          list.map((t) => {
            const pair = pairById(t.pair_id);
            const heat = heatOf(t, now);
            return (
              <StickyTask
                key={t.id}
                heat={heat}
                magnet={pair?.magnet_color ?? 'cobalt'}
                who={`${personName(app.people, otherId(t))} · ${relativeDay(new Date(t.created_at).getTime(), now)}`}
                due={dueLabel(t.due_at, now)}
                spokenText={t.text_as_spoken}
                daysOverdue={daysOverdue(t, now)}
                onPress={() => router.push(`/task/${t.id}`)}
              />
            );
          })
        )}

        {!showFilters && (
          <Pressable onPress={onAddSomeone} accessibilityRole="button" style={styles.addSomeone}>
            <Text style={styles.addSomeoneText}>+ Add someone to pester</Text>
          </Pressable>
        )}
      </ScrollView>

      <View style={styles.homebar}>
        <MicButton
          size={micSize.home}
          onPress={() => setSheetOpen(true)}
          accessibilityLabel="Add a task by voice"
        />
      </View>

      <VoiceFlow
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        pairs={voicePairs}
        onCreate={async ({ pairId, parsed }) => {
          const pair = pairById(pairId)!;
          await app.createTask({
            pair_id: pairId,
            assignee_id: counterpartId(pair, app.me.id),
            text_as_spoken: parsed.task,
            parsed_title: parsed.task,
            due_at: parsed.due,
            priority: parsed.priority,
          });
          setTab('by'); // I just assigned it → it lands on "By me"
        }}
        parseVoice={app.parseVoice}
      />
    </SafeAreaView>
  );
}

/* --------------------------------------------------------------- *
 * VoiceFlow — S7 wiring. Owns the sheet's capture/parse/resolve
 * state so Home stays about the board. Never guesses the assignee:
 * a missing/ambiguous WHO renders unresolved and opens the picker.
 * --------------------------------------------------------------- */
function VoiceFlow({
  visible,
  onClose,
  pairs,
  onCreate,
  parseVoice,
}: {
  visible: boolean;
  onClose: () => void;
  pairs: PersonOption[];
  onCreate: (args: { pairId: string; parsed: ParsedTask }) => Promise<void>;
  parseVoice: (input: { transcript?: string; pairId?: string }) => Promise<ParsedTask>;
}) {
  const [captured, setCaptured] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [parsed, setParsed] = useState<ParsedTask | null>(null);
  const [pairId, setPairId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState('');

  // Reset the capture state each time the sheet opens.
  useEffect(() => {
    if (!visible) return;
    setCaptured(false);
    setTranscript('');
    setParsed(null);
    setPairId(pairs.length === 1 ? pairs[0].pairId : null);
    setPicking(false);
    setTyping(false);
    setDraft('');
  }, [visible, pairs]);

  async function capture() {
    // Mocked mic: the transcript is canned until audio recording is wired. Pass
    // it (and the pair) to parseVoice so the LIVE edge function has real input —
    // it requires pair_id + a transcript and 400s on the empty {} the mock
    // tolerated. Fall back to a local parse if the function is unavailable.
    const line = 'Remind them to book the dentist before Friday';
    // Single pair → unambiguous; multi-pair with no parsed WHO stays unresolved.
    const resolvedPairId = pairs.length === 1 ? pairs[0].pairId : null;
    let p: ParsedTask;
    try {
      p = await parseVoice({ transcript: line, pairId: resolvedPairId ?? undefined });
    } catch {
      p = { task: 'book the dentist', assignee: null, due: null, priority: 'normal' };
    }
    setTranscript(line);
    setParsed(p);
    setPairId(resolvedPairId);
    setCaptured(true);
  }

  function commitTyped() {
    if (!draft.trim()) return;
    setTranscript(draft.trim());
    setParsed({ task: draft.trim(), assignee: null, due: null, priority: 'normal' });
    setTyping(false);
    setCaptured(true);
  }

  const resolvedName = pairId ? pairs.find((p) => p.pairId === pairId)?.name : undefined;

  const chips: VoiceSheetChip[] = captured
    ? [
        { label: 'Task', value: parsed?.task, kind: 'task' },
        {
          label: 'Who',
          value: resolvedName,
          kind: 'who',
          unresolved: !pairId,
          onPress: () => setPicking(true),
        },
        { label: 'Due', value: parsed ? dueChip(parsed.due, Date.now()) : undefined, kind: 'due' },
      ]
    : [];

  const overlay = picking ? (
    <PersonPicker
      options={pairs}
      onPick={(id) => {
        setPairId(id);
        setPicking(false);
      }}
      onCancel={() => setPicking(false)}
    />
  ) : typing ? (
    <View style={styles.typing}>
      <Text style={styles.typingTitle}>Type the task</Text>
      <TextInput
        style={styles.typingInput}
        placeholder="e.g. Book the dentist before Friday"
        placeholderTextColor={inkAlpha.a40}
        value={draft}
        onChangeText={setDraft}
        autoFocus
        multiline
      />
      <BigButton label="Next" variant="dark" onPress={commitTyped} />
      <Pressable onPress={() => setTyping(false)} style={styles.typingCancel}>
        <Text style={styles.typingCancelText}>Cancel</Text>
      </Pressable>
    </View>
  ) : undefined;

  const footer =
    captured && !picking && !typing ? (
      <BigButton
        label="Put it on the fridge"
        variant="primary"
        disabled={!pairId}
        onPress={async () => {
          if (!pairId || !parsed) return;
          await onCreate({ pairId, parsed });
          onClose();
        }}
        accessibilityHint={pairId ? undefined : 'Pick who this is for first'}
      />
    ) : undefined;

  return (
    <VoiceSheet
      visible={visible}
      onClose={onClose}
      transcript={transcript}
      chips={chips}
      onMicPressOut={captured ? undefined : capture}
      onToggleTyping={captured ? undefined : () => setTyping(true)}
      hint={
        captured
          ? pairId
            ? 'Tap a chip to edit · looks right?'
            : 'Tap WHO to pick who this is for'
          : 'Hold to talk · release to confirm'
      }
      overlay={overlay}
      footer={footer}
    />
  );
}

function FilterChip({
  label,
  dot,
  active,
  onPress,
}: {
  label: string;
  dot?: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, active ? styles.chipOn : styles.chipOff]}
    >
      {dot && <View style={[styles.chipDot, { backgroundColor: dot }]} />}
      <Text style={[styles.chipText, active && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: color.paper,
  },
  head: {
    paddingHorizontal: space.xl,
    paddingTop: space.sm,
  },
  headRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kicker: {
    ...type.micro,
    color: color.tomato,
    flexShrink: 1,
  },
  gear: {
    fontSize: 22,
    color: color.ink,
  },
  title: {
    ...type.display,
    fontSize: 32,
    marginTop: space.xs,
  },
  tabs: {
    marginTop: space.lg,
  },
  filters: {
    gap: space.sm,
    paddingTop: space.md,
    paddingRight: space.xl,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: border.hairline,
    borderColor: color.ink,
    borderRadius: radius.chip,
    paddingVertical: 6,
    paddingHorizontal: space.md,
  },
  chipOff: {
    backgroundColor: 'transparent',
  },
  chipOn: {
    backgroundColor: color.ink,
  },
  chipDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  chipText: {
    fontFamily: type.emphasis.fontFamily,
    fontSize: 12.5,
    lineHeight: 16,
    color: color.ink,
  },
  chipTextOn: {
    color: color.paper,
  },
  feed: {
    paddingHorizontal: space.xl,
    paddingTop: space.xl,
    paddingBottom: space.xxxl,
    gap: space.xl,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: space.xxxl * 2,
    gap: space.lg,
  },
  emptyMagnet: {
    width: 38,
    height: 14,
    borderRadius: radius.magnet,
    backgroundColor: color.cobalt,
    opacity: 0.5,
  },
  emptyText: {
    fontFamily: type.spokenCard.fontFamily,
    fontStyle: 'italic',
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    color: inkAlpha.a50,
  },
  addSomeone: {
    alignSelf: 'center',
    paddingVertical: space.md,
    marginTop: space.sm,
  },
  addSomeoneText: {
    ...type.emphasis,
    fontSize: 14,
    color: color.cobalt,
  },
  homebar: {
    alignItems: 'center',
    paddingVertical: space.lg,
  },
  typing: {
    flex: 1,
    paddingHorizontal: space.xxl,
    paddingTop: space.xl,
    paddingBottom: space.xxxl,
    justifyContent: 'center',
    gap: space.lg,
  },
  typingTitle: {
    ...type.display,
    fontSize: 20,
    textAlign: 'center',
  },
  typingInput: {
    ...type.spokenCard,
    minHeight: 90,
    borderWidth: border.card,
    borderColor: color.ink,
    borderRadius: radius.card,
    backgroundColor: color.white,
    padding: space.lg,
    textAlignVertical: 'top',
  },
  typingCancel: {
    alignSelf: 'center',
    paddingVertical: space.sm,
  },
  typingCancelText: {
    ...type.buttonLine,
    color: inkAlpha.a55,
  },
});
