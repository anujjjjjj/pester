import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BigButton } from '../src/components';
import { activePairs, useApp } from '../src/store/AppStore';
import { border, color, inkAlpha, magnetColor, radius, space, type } from '../src/theme/tokens';

/**
 * Pro paywall (spec §3/§5) — reached when a free-tier user tries to add a second
 * pair (free = 1 active pair; Pro = unlimited). "Go Pro" runs the RevenueCat
 * purchase; on success is_pro flips (webhook server-side + optimistic locally)
 * and we drop into pairing. When billing isn't set up yet (no RC key / mock),
 * it falls back to unlocking locally so the flow stays walkable.
 */
export default function Paywall() {
  const router = useRouter();
  const app = useApp();
  const [busy, setBusy] = useState(false);

  const goPro = async () => {
    if (busy) return;
    setBusy(true);
    const result = await app.goPro();
    setBusy(false);
    switch (result.status) {
      case 'ok':
        router.replace('/pair');
        return;
      case 'cancelled':
        return; // stay on the paywall
      case 'unavailable':
        // Billing not configured yet (no RC key / mock) — unlock locally so the
        // walkable flow and dev/mock backend still work.
        await app.setPro(true);
        router.replace('/pair');
        return;
      default:
        Alert.alert('Purchase failed', result.message);
    }
  };

  const onRestore = async () => {
    if (busy) return;
    setBusy(true);
    const result = await app.restorePurchases();
    setBusy(false);
    if (result.status === 'ok' && result.isPro) router.replace('/pair');
    else if (result.status === 'ok') Alert.alert('Nothing to restore', 'No previous Pro purchase found.');
    else if (result.status === 'error') Alert.alert('Restore failed', result.message);
  };

  const current = activePairs(app.pairs)[0];

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.center}>
        <Text style={styles.kicker}>You’ve maxed the free plan</Text>
        <Text style={styles.title}>One more{'\n'}person to nag?</Text>

        <Text style={styles.blurb}>
          Free covers a single pair{current ? ` (that’s them right now)` : ''}. Go Pro to pester your
          mum, your sister, and your flatmate — each with their own tone and magnet.
        </Text>

        <View style={styles.card}>
          <Benefit color={magnetColor('cobalt')} text="Unlimited pairs, unlimited nagging" />
          <Benefit color={magnetColor('teal')} text="A tone per person — gentle to full guilt" />
          <Benefit color={magnetColor('coral')} text="Record your voice for the final nag" />
        </View>
      </View>

      <View style={styles.footer}>
        <BigButton label="Go Pro" variant="primary" onPress={goPro} disabled={busy} />
        <View style={styles.footerLinks}>
          <Pressable onPress={onRestore} accessibilityRole="button" disabled={busy} hitSlop={8}>
            <Text style={styles.laterText}>Restore</Text>
          </Pressable>
          <Pressable onPress={() => router.back()} accessibilityRole="button" disabled={busy} hitSlop={8}>
            <Text style={styles.laterText}>Maybe later</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

function Benefit({ color: dot, text }: { color: string; text: string }) {
  return (
    <View style={styles.benefit}>
      <View style={[styles.dot, { backgroundColor: dot }]} />
      <Text style={styles.benefitText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: color.paper,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: space.xxl,
    gap: space.lg,
  },
  kicker: {
    ...type.micro,
    color: color.tomato,
  },
  title: {
    ...type.display,
  },
  blurb: {
    ...type.body,
    fontSize: 15,
    lineHeight: 23,
    color: inkAlpha.a72,
  },
  card: {
    backgroundColor: color.white,
    borderWidth: border.card,
    borderColor: color.ink,
    borderRadius: radius.card,
    padding: space.lg,
    gap: space.md,
    marginTop: space.sm,
  },
  benefit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  benefitText: {
    ...type.emphasis,
    fontSize: 14.5,
    flexShrink: 1,
  },
  footer: {
    paddingHorizontal: space.xxl,
    paddingBottom: space.lg,
    gap: space.sm,
  },
  footerLinks: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space.xxl,
    paddingVertical: space.sm,
  },
  laterText: {
    ...type.buttonLine,
    color: inkAlpha.a55,
  },
});
