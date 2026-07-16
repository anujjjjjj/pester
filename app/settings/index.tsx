import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TONE_OPTIONS } from '../../src/components';
import {
  activePairs,
  canAddPair,
  counterpartId,
  personName,
  useApp,
} from '../../src/store/AppStore';
import { border, color, inkAlpha, magnetColor, radius, space, type } from '../../src/theme/tokens';

/**
 * S8 Settings (spec §3) — account (name, notifications, sign out, delete) plus a
 * row per pair into per-pair settings. Free/Pro state lives here too; the Pro
 * toggle lets the free-tier + paywall flow be demoed against the mock backend.
 */
export default function Settings() {
  const router = useRouter();
  const app = useApp();
  // Notifications are "on" when a push token is stored for this user. Toggling on
  // requests permission + registers; the switch reflects the real outcome (a
  // denial or a simulator leaves it off with a reason).
  const [notifs, setNotifs] = useState(Boolean(app.me.expo_push_token));

  const onToggleNotifs = async (next: boolean) => {
    if (!next) {
      // Device-level delivery is controlled in iOS Settings; we just stop
      // reflecting it here (no server token-clear method yet).
      setNotifs(false);
      return;
    }
    setNotifs(true); // optimistic
    const result = await app.registerPush();
    if (result.status !== 'ok') {
      setNotifs(false);
      const why =
        result.status === 'denied'
          ? 'Enable notifications for Pester in iOS Settings, then try again.'
          : result.status === 'no_device'
            ? 'Push tokens only work on a real device, not the simulator.'
            : result.status === 'no_project'
              ? 'Push needs an EAS project (run `eas init`) before a token can be issued.'
              : 'Could not register for notifications. Try again later.';
      Alert.alert('Notifications not enabled', why);
    }
  };

  const pairs = activePairs(app.pairs);
  const toneLabel = (v: string) => TONE_OPTIONS.find((t) => t.value === v)?.label ?? v;

  const onAdd = () => {
    if (canAddPair(app.me, app.pairs)) router.push('/pair');
    else router.push('/paywall');
  };

  const onSignOut = () =>
    Alert.alert('Sign out?', 'Your pairs stay put — you can sign back in anytime.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', onPress: () => router.replace('/') },
    ]);

  const onDelete = () =>
    Alert.alert('Delete account?', 'This unpairs everyone and erases your tasks. No undo.', [
      { text: 'Keep account', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => router.replace('/') },
    ]);

  return (
    <SafeAreaView style={styles.safe}>
      <Pressable onPress={() => router.back()} style={styles.back} hitSlop={10} accessibilityRole="button">
        <Text style={styles.backText}>← The fridge</Text>
      </Pressable>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Settings</Text>

        <Text style={styles.section}>You</Text>
        <View style={styles.card}>
          <Row label="Name" value={app.me.name} />
          <Divider />
          <View style={styles.rowFlex}>
            <Text style={styles.rowLabel}>Notifications</Text>
            <Switch
              value={notifs}
              onValueChange={onToggleNotifs}
              trackColor={{ true: color.tomato, false: inkAlpha.a20 }}
              thumbColor={color.white}
            />
          </View>
          <Divider />
          <View style={styles.rowFlex}>
            <View>
              <Text style={styles.rowLabel}>Plan</Text>
              <Text style={styles.rowSub}>{app.me.is_pro ? 'Pro · unlimited pairs' : 'Free · 1 pair'}</Text>
            </View>
            <Switch
              value={app.me.is_pro}
              onValueChange={(v) => app.setPro(v)}
              trackColor={{ true: color.mint, false: inkAlpha.a20 }}
              thumbColor={color.white}
            />
          </View>
        </View>

        <Text style={styles.section}>Your pairs</Text>
        <View style={styles.card}>
          {pairs.map((p, i) => {
            const name = personName(app.people, counterpartId(p, app.me.id));
            return (
              <View key={p.id}>
                {i > 0 && <Divider />}
                <Pressable
                  style={styles.pairRow}
                  accessibilityRole="button"
                  onPress={() => router.push(`/settings/${p.id}`)}
                >
                  <View style={[styles.dot, { backgroundColor: magnetColor(p.magnet_color) }]} />
                  <View style={styles.pairText}>
                    <Text style={styles.rowLabel}>{name}</Text>
                    <Text style={styles.rowSub}>{toneLabel(p.tone)} · quiet {p.quiet_hours_start}–{p.quiet_hours_end}</Text>
                  </View>
                  <Text style={styles.chevron}>›</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
        <Pressable onPress={onAdd} accessibilityRole="button" style={styles.add}>
          <Text style={styles.addText}>+ Add someone to pester</Text>
        </Pressable>

        <View style={styles.danger}>
          <Pressable onPress={onSignOut} accessibilityRole="button" style={styles.dangerRow}>
            <Text style={styles.signOut}>Sign out</Text>
          </Pressable>
          <Pressable onPress={onDelete} accessibilityRole="button" style={styles.dangerRow}>
            <Text style={styles.delete}>Delete account</Text>
          </Pressable>
        </View>

        <Text style={styles.backendNote}>backend: {app.backend}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.rowFlex}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

function Divider() {
  return <View style={styles.divider} />;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.paper },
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
  title: {
    ...type.display,
    fontSize: 32,
    marginBottom: space.lg,
  },
  section: {
    ...type.micro,
    color: inkAlpha.a55,
    marginTop: space.lg,
    marginBottom: space.sm,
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
  },
  rowLabel: {
    ...type.emphasis,
    fontSize: 15,
  },
  rowValue: {
    ...type.body,
    fontSize: 15,
    color: inkAlpha.a60,
  },
  rowSub: {
    ...type.body,
    fontSize: 12.5,
    color: inkAlpha.a55,
    marginTop: 1,
  },
  divider: {
    height: border.hairline,
    backgroundColor: inkAlpha.a14,
  },
  pairRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  pairText: {
    flex: 1,
  },
  chevron: {
    fontSize: 22,
    color: inkAlpha.a40,
  },
  add: {
    alignSelf: 'flex-start',
    paddingVertical: space.md,
  },
  addText: {
    ...type.emphasis,
    fontSize: 14,
    color: color.cobalt,
  },
  danger: {
    marginTop: space.xxl,
    gap: space.xs,
  },
  dangerRow: {
    paddingVertical: space.md,
  },
  signOut: {
    ...type.emphasis,
    fontSize: 15,
    color: color.ink,
  },
  delete: {
    ...type.emphasis,
    fontSize: 15,
    color: color.tomatoDeep,
  },
  backendNote: {
    ...type.microSm,
    color: inkAlpha.a35,
    marginTop: space.xxl,
    textAlign: 'center',
  },
});
