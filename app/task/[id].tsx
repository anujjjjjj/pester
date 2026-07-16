import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BigButton, NagLadder, ToneSelector, type Tone } from '../../src/components';
import { dueLabel } from '../../src/domain/format';
import { buildNagLadder, daysOverdue, heatOf } from '../../src/domain/heat';
import { doneCopy, proposalCopy, proposalResultCopy } from '../../src/domain/tone';
import {
  counterpartId,
  personName,
  useApp,
} from '../../src/store/AppStore';
import {
  border,
  color,
  curlyQuote,
  inkAlpha,
  magnetColor,
  magnetPill,
  radius,
  rotation,
  shadow,
  space,
  taskHeat,
  type,
} from '../../src/theme/tokens';

const DAY = 86_400_000;

/**
 * S6 Task detail — "The Nag Ladder" (spec §3). The escalation timeline is the
 * screen that makes nagging legible. Assignee sees "Done — tell X ✓" (mint, the
 * done-loop is the core product) plus "Ask for more time" (the pressure-release
 * valve → a deadline proposal the assigner approves/declines). Assigner sees the
 * pending proposal to resolve, and can cancel.
 */
export default function TaskDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const app = useApp();
  const now = Date.now();

  const task = app.tasks.find((t) => t.id === id);
  const [moreTimeOpen, setMoreTimeOpen] = useState(false);

  if (!task) {
    return (
      <SafeAreaView style={styles.safe}>
        <BackLink onPress={() => router.back()} />
        <View style={styles.center}>
          <Text style={styles.gone}>This one’s off the fridge.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const pair = app.pairs.find((p) => p.id === task.pair_id)!;
  const iAmAssignee = task.assignee_id === app.me.id;
  const assignerName = personName(app.people, task.assigner_id);
  const assigneeName = personName(app.people, task.assignee_id);
  const counterpartName = personName(app.people, counterpartId(pair, app.me.id));
  const heat = heatOf(task, now);
  const cfg = taskHeat[heat];
  const overdue = heat === 'overdue';

  const ladder = buildNagLadder(task, pair, now, { assignerName });
  const pending = app.proposals.find((p) => p.task_id === task.id && p.status === 'pending');

  const setTone = (tone: Tone) => app.updatePair(pair.id, { tone });

  const onDone = async () => {
    await app.markDone(task.id);
    // The done-loop notification — spec §4 calls this "the core product".
    const copy = doneCopy({ assignee: assigneeName, task: task.parsed_title });
    Alert.alert(copy.title, `${copy.body}\n\n(sent to ${assignerName})`);
    router.back();
  };

  const onCancel = () => {
    Alert.alert('Cancel this task?', 'The nagging stops and it leaves the fridge.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Cancel task',
        style: 'destructive',
        onPress: async () => {
          await app.cancelTask(task.id);
          router.back();
        },
      },
    ]);
  };

  const proposeMoreTime = async (days: number, label: string) => {
    const base = task.due_at ? new Date(task.due_at).getTime() : now;
    const newDue = new Date(Math.max(base, now) + days * DAY).toISOString();
    await app.proposeDeadline(task.id, newDue);
    setMoreTimeOpen(false);
    const copy = proposalCopy({ assignee: assigneeName, task: task.parsed_title, when: label });
    Alert.alert('Sent', `${copy.body}\n\n(waiting on ${assignerName})`);
  };

  const resolve = async (approved: boolean) => {
    if (!pending) return;
    await app.resolveProposal(pending.id, approved);
    const when = dueLabel(pending.new_due_at, now);
    const copy = proposalResultCopy({ assigner: assignerName, task: task.parsed_title, approved, when });
    Alert.alert(copy.title, copy.body);
  };

  const status = task.status;

  return (
    <SafeAreaView style={styles.safe}>
      <BackLink onPress={() => router.back()} />

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* The note itself — spoken text at 21px (spec S6). */}
        <View style={styles.noteWrap}>
          <View
            style={[
              styles.note,
              { backgroundColor: cfg.noteBg, borderBottomColor: cfg.noteEdge },
              shadow.detailNote,
            ]}
          >
            <View
              style={[
                styles.magnet,
                { backgroundColor: magnetColor(pair.magnet_color) },
                shadow.magnet,
              ]}
            />
            {overdue && (
              <View style={styles.stamp}>
                <Text style={styles.stampText}>
                  {daysOverdue(task, now)} {daysOverdue(task, now) === 1 ? 'DAY' : 'DAYS'} OVERDUE
                </Text>
              </View>
            )}
            <Text style={styles.spoken}>{curlyQuote(task.text_as_spoken)}</Text>
            <Text style={styles.from}>
              from {assignerName} · {dueLabel(task.due_at, now)}
            </Text>
          </View>
        </View>

        {status === 'done' && <Text style={styles.doneBanner}>✓ Done — {assignerName} was told.</Text>}
        {status === 'cancelled' && <Text style={styles.cancelledBanner}>Cancelled. No more nagging.</Text>}

        {/* Assigner-side: resolve the assignee's request for more time. */}
        {pending && !iAmAssignee && (
          <View style={[styles.proposal, shadow.card]}>
            <Text style={styles.proposalTitle}>{assigneeName} wants more time</Text>
            <Text style={styles.proposalBody}>New deadline: {dueLabel(pending.new_due_at, now)}</Text>
            <View style={styles.proposalRow}>
              <Pressable onPress={() => resolve(false)} accessibilityRole="button">
                <Text style={styles.declineText}>DECLINE</Text>
              </Pressable>
              <Pressable onPress={() => resolve(true)} accessibilityRole="button">
                <Text style={styles.approveText}>APPROVE</Text>
              </Pressable>
            </View>
          </View>
        )}
        {pending && iAmAssignee && (
          <Text style={styles.pendingNote}>
            Waiting on {assignerName} to approve until {dueLabel(pending.new_due_at, now)}.
          </Text>
        )}

        <Text style={styles.kicker}>How the nagging goes</Text>
        <NagLadder steps={ladder} style={styles.ladder} />

        <Text style={styles.kicker}>Nag tone</Text>
        <ToneSelector value={pair.tone} onChange={setTone} style={styles.tone} />

        {status === 'open' && (
          <View style={styles.actions}>
            {iAmAssignee ? (
              <>
                <BigButton label={`Done — tell ${assignerName} ✓`} variant="success" onPress={onDone} />
                {!pending && (
                  <BigButton
                    label="Ask for more time →"
                    variant="line"
                    onPress={() => setMoreTimeOpen(true)}
                  />
                )}
              </>
            ) : (
              <>
                <Text style={styles.assignerNote}>You’re the pesterer here. We’ve got it from here.</Text>
                <BigButton label="Cancel this task" variant="line" onPress={onCancel} />
              </>
            )}
          </View>
        )}
      </ScrollView>

      {/* "More time" → propose a new deadline (no native date dep; quick presets). */}
      <Modal visible={moreTimeOpen} transparent animationType="fade" onRequestClose={() => setMoreTimeOpen(false)}>
        <Pressable style={styles.mtBackdrop} onPress={() => setMoreTimeOpen(false)}>
          <Pressable style={styles.mtSheet} onPress={() => {}}>
            <Text style={styles.mtTitle}>Ask for how long?</Text>
            <Text style={styles.mtSub}>{assignerName} approves or declines.</Text>
            <View style={styles.mtOptions}>
              <MoreTimeOption label="One more day" onPress={() => proposeMoreTime(1, 'one more day')} />
              <MoreTimeOption label="Three days" onPress={() => proposeMoreTime(3, 'three days')} />
              <MoreTimeOption label="Next week" onPress={() => proposeMoreTime(7, 'next week')} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function BackLink({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.back} hitSlop={10}>
      <Text style={styles.backText}>← The fridge</Text>
    </Pressable>
  );
}

function MoreTimeOption({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.mtOption}>
      <Text style={styles.mtOptionText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: color.paper,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gone: {
    ...type.spokenCard,
    color: inkAlpha.a50,
  },
  back: {
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    paddingBottom: space.sm,
  },
  backText: {
    ...type.emphasis,
    fontSize: 14,
    color: color.cobalt,
  },
  body: {
    paddingHorizontal: space.xl,
    paddingBottom: space.xxxl,
  },
  noteWrap: {
    alignItems: 'center',
    paddingVertical: space.lg,
  },
  note: {
    ...radius.detailNote,
    alignSelf: 'stretch',
    borderBottomWidth: border.detailNoteEdge,
    paddingTop: space.xl,
    paddingHorizontal: space.xl,
    paddingBottom: space.lg,
    transform: [{ rotate: `${rotation.detailNote}deg` }],
  },
  magnet: {
    position: 'absolute',
    top: -10,
    left: '50%',
    width: magnetPill.detail.width,
    height: magnetPill.detail.height,
    borderRadius: magnetPill.detail.radius,
    marginLeft: -magnetPill.detail.width / 2,
  },
  spoken: {
    ...type.spokenDetail,
  },
  from: {
    ...type.metaDue,
    color: inkAlpha.a60,
    marginTop: space.md,
  },
  stamp: {
    position: 'absolute',
    top: space.md,
    right: -space.sm,
    transform: [{ rotate: `${rotation.stamp}deg` }],
    borderWidth: border.stamp,
    borderColor: color.tomatoDeep,
    borderRadius: radius.stamp,
    paddingVertical: 2,
    paddingHorizontal: 7,
    backgroundColor: color.whiteWash,
    zIndex: 2,
  },
  stampText: {
    ...type.stamp,
  },
  doneBanner: {
    ...type.emphasis,
    color: color.mint,
    textAlign: 'center',
    marginBottom: space.md,
  },
  cancelledBanner: {
    ...type.emphasis,
    color: inkAlpha.a55,
    textAlign: 'center',
    marginBottom: space.md,
  },
  proposal: {
    backgroundColor: color.white,
    borderWidth: border.card,
    borderColor: color.ink,
    borderRadius: radius.card,
    padding: space.lg,
    marginBottom: space.lg,
  },
  proposalTitle: {
    ...type.emphasis,
    fontSize: 15,
  },
  proposalBody: {
    ...type.body,
    fontSize: 13.5,
    color: inkAlpha.a72,
    marginTop: 2,
  },
  proposalRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: space.xl,
    marginTop: space.md,
  },
  declineText: {
    ...type.button,
    fontSize: 13,
    color: inkAlpha.a55,
  },
  approveText: {
    ...type.button,
    fontSize: 13,
    color: color.mint,
  },
  pendingNote: {
    ...type.body,
    fontSize: 13,
    fontStyle: 'italic',
    color: inkAlpha.a55,
    marginBottom: space.lg,
  },
  kicker: {
    ...type.micro,
    color: inkAlpha.a55,
    marginTop: space.lg,
    marginBottom: space.md,
  },
  ladder: {
    marginTop: space.xs,
  },
  tone: {
    marginBottom: space.sm,
  },
  actions: {
    marginTop: space.xl,
    gap: space.sm,
  },
  assignerNote: {
    ...type.body,
    fontSize: 13,
    color: inkAlpha.a55,
    textAlign: 'center',
    marginBottom: space.xs,
  },
  mtBackdrop: {
    flex: 1,
    backgroundColor: inkAlpha.a35,
    justifyContent: 'flex-end',
  },
  mtSheet: {
    backgroundColor: color.paper,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderTopWidth: 3,
    borderTopColor: color.ink,
    padding: space.xxl,
    gap: space.md,
  },
  mtTitle: {
    ...type.display,
    fontSize: 22,
  },
  mtSub: {
    ...type.body,
    fontSize: 13.5,
    color: inkAlpha.a60,
  },
  mtOptions: {
    marginTop: space.sm,
    gap: space.sm,
  },
  mtOption: {
    borderWidth: border.hairline,
    borderColor: color.ink,
    borderRadius: radius.button,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  mtOptionText: {
    ...type.emphasis,
    fontSize: 15,
  },
});
