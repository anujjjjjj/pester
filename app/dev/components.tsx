import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BigButton,
  CodeInput,
  CodeSticky,
  MicButton,
  NagLadder,
  ParsedChip,
  PatienceMeter,
  ProgressDots,
  StickyTask,
  Tabs,
  ToneSelector,
  VoiceSheet,
  type NagStep,
  type Tone,
} from '../../src/components';
import { useReduceMotion } from '../../src/hooks/useReduceMotion';
import {
  color,
  inkAlpha,
  magnetPalette,
  micSize,
  space,
  type,
  type PatienceState,
} from '../../src/theme/tokens';

/**
 * Dev gallery (/dev/components) — renders every component in every state so the
 * build can be visually verified against design.html / onboarding.html before
 * screens are assembled. Not part of the shipped app flow.
 */
export default function ComponentGallery() {
  const router = useRouter();
  const reduceMotion = useReduceMotion();

  // Interactive demo state
  const [tab, setTab] = useState('for-me');
  const [tone, setTone] = useState<Tone>('full_guilt');
  const [code, setCode] = useState('KT');
  const [sheetOpen, setSheetOpen] = useState(false);

  const nagSteps: NagStep[] = [
    { title: 'Gentle nudge', detail: '“hey, this exists”', when: 'Fri · sent', status: 'done' },
    { title: 'Firm reminder', detail: 'deadline day', when: 'Mon · sent', status: 'done' },
    { title: 'Overdue mode', detail: 'daily, and Aisha can see it', when: 'Now', status: 'now' },
    { title: 'Her voice', detail: 'a reminder she recorded', when: 'Tomorrow, 9 am', status: 'upcoming' },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.kicker}>Dev gallery</Text>
        <Text style={styles.title}>Components</Text>
        <Text style={styles.note}>
          Reduce-motion: {reduceMotion ? 'ON (loops static)' : 'off (wobble + pulse live)'}
        </Text>

        {/* ---------------- PatienceMeter ---------------- */}
        <Section label="Patience meter — every state">
          {(['calm', 'warming', 'volcanic'] as PatienceState[]).map((s) => (
            <View key={s} style={styles.meterRow}>
              <Text style={styles.caption}>{s}</Text>
              <PatienceMeter state={s} />
            </View>
          ))}
        </Section>

        {/* ---------------- StickyTask ---------------- */}
        <Section label="StickyTask — calm · warming · overdue">
          <View style={styles.cardStack}>
            <StickyTask
              heat="calm"
              magnet="cobalt"
              who="Mum · this morning"
              due="Today, 6 pm"
              spokenText="Get milk on your way home"
            />
            <StickyTask
              heat="warming"
              magnet="coral"
              who="Priya · yesterday"
              due="Tomorrow"
              spokenText="Call the plumber about the tap!!"
            />
            <StickyTask
              heat="overdue"
              magnet="teal"
              daysOverdue={3}
              who="Aisha · last week"
              due="Was due Mon"
              spokenText="Book the anniversary dinner!!"
            />
          </View>
        </Section>

        {/* ---------------- Magnet palette ---------------- */}
        <Section label="Magnet palette — per-pair identity (order = pairing order)">
          <View style={styles.swatchRow}>
            {magnetPalette.map((m) => (
              <View key={m.name} style={styles.swatchItem}>
                <View style={[styles.swatch, { backgroundColor: m.hex }]} />
                <Text style={styles.caption}>{m.name}</Text>
              </View>
            ))}
          </View>
        </Section>

        {/* ---------------- BigButton ---------------- */}
        <Section label="BigButton — primary · dark · success · line">
          <View style={styles.buttonStack}>
            <BigButton label="Get started" variant="primary" />
            <BigButton label="Continue with Apple" variant="dark" />
            <BigButton label="Done — tell Aisha ✓" variant="success" />
            <BigButton label="I have an invite code" variant="line" />
            <BigButton label="Disabled" variant="primary" disabled />
          </View>
        </Section>

        {/* ---------------- MicButton ---------------- */}
        <Section label="MicButton — home 64 · first-task 78 · sheet 84 (pulse ring)">
          <View style={styles.micRow}>
            <MicButton size={micSize.home} />
            <MicButton size={micSize.firstTask} />
            <MicButton size={micSize.sheet} />
          </View>
        </Section>

        {/* ---------------- Tabs ---------------- */}
        <Section label="Tabs — active = ink fill, count in note-yellow">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { key: 'for-me', label: 'For me', count: 3 },
              { key: 'by-me', label: 'By me', count: 1 },
            ]}
          />
        </Section>

        {/* ---------------- ParsedChip ---------------- */}
        <Section label="ParsedChip — task · who · due · unresolved (dashed)">
          <View style={styles.chipRow}>
            <ParsedChip label="Task" value="Pick up dry cleaning" kind="task" />
            <ParsedChip label="Who" value="Rohan" kind="who" />
            <ParsedChip label="Due" value="Sat" kind="due" />
            <ParsedChip label="Who" kind="who" unresolved />
          </View>
        </Section>

        {/* ---------------- ToneSelector ---------------- */}
        <Section label="ToneSelector — selected = overdue-note bg + tomatoDeep">
          <ToneSelector value={tone} onChange={setTone} />
          <Text style={styles.caption}>selected: {tone}</Text>
        </Section>

        {/* ---------------- ProgressDots ---------------- */}
        <Section label="ProgressDots — onboarding 22×4, active = tomato">
          <View style={styles.dotsStack}>
            {[1, 2, 3, 4].map((n) => (
              <ProgressDots key={n} total={4} current={n} />
            ))}
          </View>
        </Section>

        {/* ---------------- CodeSticky ---------------- */}
        <Section label="CodeSticky — invite code on the brand sticky note">
          <CodeSticky code="FRJ-482" />
        </Section>

        {/* ---------------- CodeInput ---------------- */}
        <Section label="CodeInput — 6 boxes, filled solid / empty dashed (tap to type)">
          <CodeInput value={code} onChange={setCode} onComplete={(c) => console.log('code', c)} />
        </Section>

        {/* ---------------- NagLadder ---------------- */}
        <Section label="NagLadder — done (mint) · now (pulsing tomato) · upcoming (outline)">
          <NagLadder steps={nagSteps} />
        </Section>

        {/* ---------------- VoiceSheet ---------------- */}
        <Section label="VoiceSheet — bottom sheet over Home (modal)">
          <BigButton label="Open voice sheet" variant="dark" onPress={() => setSheetOpen(true)} block={false} />
        </Section>

        <View style={styles.footer}>
          <BigButton label="← Back" variant="line" onPress={() => router.back()} block={false} />
        </View>
      </ScrollView>

      <VoiceSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        transcript="Tell Rohan to pick up the dry cleaning before Saturday"
        chips={[
          { label: 'Task', value: 'Pick up dry cleaning', kind: 'task' },
          { label: 'Who', value: 'Rohan', kind: 'who' },
          { label: 'Due', value: 'Sat', kind: 'due' },
        ]}
        onToggleTyping={() => console.log('toggle typing')}
      />
    </SafeAreaView>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>{label}</Text>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: color.paper,
  },
  content: {
    padding: space.xl,
    paddingBottom: space.xxxl,
    gap: space.sm,
  },
  kicker: {
    ...type.micro,
    color: color.tomato,
  },
  title: {
    ...type.display,
  },
  note: {
    ...type.body,
    color: inkAlpha.a60,
    marginBottom: space.sm,
  },
  section: {
    marginTop: space.xl,
    gap: space.md,
  },
  sectionLabel: {
    ...type.emphasis,
    color: inkAlpha.a72,
  },
  sectionBody: {
    gap: space.md,
  },
  meterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: space.xs,
  },
  caption: {
    ...type.microSm,
    color: inkAlpha.a55,
  },
  cardStack: {
    gap: space.xl,
    paddingHorizontal: space.sm,
    paddingTop: space.md,
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
  },
  swatchItem: {
    alignItems: 'center',
    gap: space.xs,
    width: 64,
  },
  swatch: {
    width: 40,
    height: 40,
    borderRadius: 10,
  },
  buttonStack: {
    gap: space.sm,
  },
  micRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xxl,
    paddingVertical: space.sm,
    paddingLeft: space.sm,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  dotsStack: {
    gap: space.md,
    alignItems: 'flex-start',
  },
  footer: {
    marginTop: space.xxxl,
    alignItems: 'flex-start',
  },
});
