import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Caret, MicButton, ParsedChip, ProgressDots } from '../src/components';
import { useApp } from '../src/store/AppStore';
import { border, color, inkAlpha, micSize, radius, shadow, space, type } from '../src/theme/tokens';

/**
 * S4 First task (spec §3) — voice tutorial and first task are the same moment.
 * The notification-permission card appears ONLY after a task exists, when the
 * reason is obvious. Exits to Home with this task on the board, never to an
 * empty state. Onboarding step 4 of 4.
 *
 * No Whisper/LLM yet: releasing the mic reveals a mocked transcript + parse so
 * the finale is walkable; real capture lands in build step 4.
 */
export default function FirstTask() {
  const router = useRouter();
  const { registerPush } = useApp();
  const { partner = 'Aisha', demo } = useLocalSearchParams<{ partner?: string; demo?: string }>();
  // `demo=1` starts in the post-capture state (used for previewing the finale
  // without a live mic press). Normal flow reveals the task on mic release.
  const [hasTask, setHasTask] = useState(demo === '1');
  const [allowing, setAllowing] = useState(false);

  const finish = () => router.replace('/home');

  // ALLOW → request push permission and store the token, then finish. Never
  // block the finale on the outcome (denied / simulator / no EAS project all
  // just proceed to Home — the token can be granted later from Settings).
  const allowAndFinish = async () => {
    if (allowing) return;
    setAllowing(true);
    try {
      await registerPush();
    } finally {
      finish();
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ProgressDots total={4} current={4} style={styles.progress} />

      <View style={styles.center}>
        <View>
          <Text style={styles.kicker}>Paired with {partner} ✓</Text>
          <Text style={styles.title}>Say the{'\n'}first thing.</Text>
        </View>

        <View style={styles.transcriptRow}>
          {hasTask ? (
            <>
              <Text style={styles.transcript}>
                “Remind {partner} to book the dentist before Friday”
              </Text>
              <Caret height={16} style={styles.caret} />
            </>
          ) : (
            <Text style={styles.prompt}>Hold the mic and say who needs to do what, by when.</Text>
          )}
        </View>

        {hasTask && (
          <View style={styles.parsed}>
            <ParsedChip label="Task" value="Book the dentist" kind="task" />
            <ParsedChip label="Who" value={partner} kind="who" />
            <ParsedChip label="Due" value="Fri" kind="due" />
          </View>
        )}

        <MicButton
          size={micSize.firstTask}
          onPressOut={() => setHasTask(true)}
          accessibilityLabel="Hold to record your first task"
          style={styles.mic}
        />
        <Text style={styles.hint}>Hold to talk · release to confirm · or type instead</Text>

        {hasTask && (
          <View style={[styles.notif, shadow.card]}>
            <Text style={styles.notifTitle}>Want us to do the pestering?</Text>
            <Text style={styles.notifBody}>Allow notifications so the nags reach them, not you.</Text>
            <View style={styles.notifRow}>
              <Pressable onPress={finish} accessibilityRole="button">
                <Text style={styles.notifLater}>LATER</Text>
              </Pressable>
              <Pressable onPress={allowAndFinish} accessibilityRole="button" disabled={allowing}>
                <Text style={styles.notifAllow}>ALLOW</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: color.paper,
  },
  progress: {
    paddingTop: space.md,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: space.lg,
    paddingHorizontal: space.xxl,
  },
  kicker: {
    ...type.micro,
    color: color.tomato,
    textAlign: 'center',
    marginBottom: space.xs,
  },
  title: {
    ...type.display,
    textAlign: 'center',
  },
  transcriptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    minHeight: 56,
  },
  transcript: {
    fontFamily: type.spokenCard.fontFamily,
    fontStyle: 'italic',
    fontSize: 18,
    lineHeight: 26,
    textAlign: 'center',
    color: color.ink,
  },
  caret: {
    marginLeft: 2,
  },
  prompt: {
    ...type.body,
    fontSize: 15,
    textAlign: 'center',
    color: inkAlpha.a50,
  },
  parsed: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.sm,
  },
  mic: {
    marginTop: space.xs,
  },
  hint: {
    ...type.body,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
    color: inkAlpha.a50,
  },
  notif: {
    alignSelf: 'stretch',
    backgroundColor: color.white,
    borderWidth: border.card,
    borderColor: color.ink,
    borderRadius: radius.card,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    marginTop: space.sm,
  },
  notifTitle: {
    ...type.emphasis,
    fontSize: 13,
  },
  notifBody: {
    ...type.body,
    fontSize: 12.5,
    lineHeight: 18,
    color: inkAlpha.a72,
    marginTop: 2,
  },
  notifRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: space.lg,
    marginTop: space.sm,
  },
  notifLater: {
    ...type.button,
    fontSize: 12,
    color: inkAlpha.a40,
  },
  notifAllow: {
    ...type.button,
    fontSize: 12,
    color: color.tomato,
  },
});
