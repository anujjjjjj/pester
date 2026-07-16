import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ToneSelector } from '../../src/components';
import { counterpartId, personName, useApp } from '../../src/store/AppStore';
import {
  border,
  color,
  inkAlpha,
  magnetColor,
  magnetPalette,
  radius,
  space,
  type,
} from '../../src/theme/tokens';

const QUIET_PRESETS = [
  { label: '10pm – 8am', start: '22:00', end: '08:00' },
  { label: '11pm – 7am', start: '23:00', end: '07:00' },
  { label: 'Off', start: '00:00', end: '00:00' },
];

/**
 * S8 per-pair settings (spec §3) — nag tone default, magnet identity, quiet
 * hours, record-my-voice (paid → gated to Pro), and unpair. Every change writes
 * straight through the store so the fridge + detail reflect it live.
 */
export default function PairSettings() {
  const router = useRouter();
  const { pairId } = useLocalSearchParams<{ pairId: string }>();
  const app = useApp();
  const [recordVoice, setRecordVoice] = useState(false);

  const pair = app.pairs.find((p) => p.id === pairId);
  if (!pair) {
    return (
      <SafeAreaView style={styles.safe}>
        <BackLink onPress={() => router.back()} />
        <View style={styles.center}>
          <Text style={styles.gone}>This pair is gone.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const name = personName(app.people, counterpartId(pair, app.me.id));
  const quietActive = QUIET_PRESETS.find(
    (q) => q.start === pair.quiet_hours_start && q.end === pair.quiet_hours_end,
  );

  const onRecordVoice = (v: boolean) => {
    if (!app.me.is_pro) {
      router.push('/paywall');
      return;
    }
    setRecordVoice(v);
  };

  const onUnpair = () =>
    Alert.alert(`Unpair ${name}?`, 'Their tasks leave the fridge and the nagging stops.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Unpair',
        style: 'destructive',
        onPress: async () => {
          await app.unpair(pair.id);
          router.back();
        },
      },
    ]);

  return (
    <SafeAreaView style={styles.safe}>
      <BackLink onPress={() => router.back()} />

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={[styles.dot, { backgroundColor: magnetColor(pair.magnet_color) }]} />
          <Text style={styles.title}>{name}</Text>
        </View>

        <Text style={styles.section}>Nag tone</Text>
        <ToneSelector value={pair.tone} onChange={(tone) => app.updatePair(pair.id, { tone })} />

        <Text style={styles.section}>Magnet</Text>
        <View style={styles.magnets}>
          {magnetPalette.map((m) => {
            const on = m.name === pair.magnet_color;
            return (
              <Pressable
                key={m.name}
                accessibilityRole="button"
                accessibilityLabel={`${m.name} magnet`}
                accessibilityState={{ selected: on }}
                onPress={() => app.updatePair(pair.id, { magnet_color: m.name })}
                style={[styles.swatch, { backgroundColor: m.hex }, on && styles.swatchOn]}
              />
            );
          })}
        </View>

        <Text style={styles.section}>Quiet hours</Text>
        <Text style={styles.hint}>No nags land inside this window.</Text>
        <View style={styles.presets}>
          {QUIET_PRESETS.map((q) => {
            const on = quietActive?.label === q.label;
            return (
              <Pressable
                key={q.label}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => app.updatePair(pair.id, { quiet_hours_start: q.start, quiet_hours_end: q.end })}
                style={[styles.pill, on ? styles.pillOn : styles.pillOff]}
              >
                <Text style={[styles.pillText, on && styles.pillTextOn]}>{q.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.section}>Record my voice</Text>
        <View style={styles.card}>
          <View style={styles.rowFlex}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>
                Voice reminders {app.me.is_pro ? '' : '🔒'}
              </Text>
              <Text style={styles.rowSub}>
                The last, hardest nag plays in your own voice. {app.me.is_pro ? '' : 'Pro only.'}
              </Text>
            </View>
            <Switch
              value={recordVoice}
              onValueChange={onRecordVoice}
              trackColor={{ true: color.tomato, false: inkAlpha.a20 }}
              thumbColor={color.white}
            />
          </View>
        </View>

        <Pressable onPress={onUnpair} accessibilityRole="button" style={styles.unpair}>
          <Text style={styles.unpairText}>Unpair {name}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function BackLink({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.back} hitSlop={10} accessibilityRole="button">
      <Text style={styles.backText}>← Settings</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.paper },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  gone: { ...type.spokenCard, color: inkAlpha.a50 },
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginBottom: space.sm,
  },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  title: {
    ...type.display,
    fontSize: 30,
  },
  section: {
    ...type.micro,
    color: inkAlpha.a55,
    marginTop: space.xl,
    marginBottom: space.md,
  },
  hint: {
    ...type.body,
    fontSize: 12.5,
    color: inkAlpha.a55,
    marginTop: -space.sm,
    marginBottom: space.md,
  },
  magnets: {
    flexDirection: 'row',
    gap: space.md,
  },
  swatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 3,
    borderColor: 'transparent',
  },
  swatchOn: {
    borderColor: color.ink,
  },
  presets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  pill: {
    borderWidth: border.chip,
    borderRadius: radius.chip,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  pillOff: {
    backgroundColor: 'transparent',
    borderColor: color.ink,
  },
  pillOn: {
    backgroundColor: color.ink,
    borderColor: color.ink,
  },
  pillText: {
    ...type.emphasis,
    fontSize: 12.5,
    color: color.ink,
  },
  pillTextOn: {
    color: color.paper,
  },
  card: {
    backgroundColor: color.white,
    borderWidth: border.hairline,
    borderColor: inkAlpha.a20,
    borderRadius: radius.card,
    paddingHorizontal: space.lg,
  },
  rowFlex: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: space.md,
    gap: space.md,
  },
  rowText: {
    flex: 1,
  },
  rowLabel: {
    ...type.emphasis,
    fontSize: 15,
  },
  rowSub: {
    ...type.body,
    fontSize: 12.5,
    color: inkAlpha.a55,
    marginTop: 2,
  },
  unpair: {
    marginTop: space.xxl,
    paddingVertical: space.md,
  },
  unpairText: {
    ...type.emphasis,
    fontSize: 15,
    color: color.tomatoDeep,
  },
});
