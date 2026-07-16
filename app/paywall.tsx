import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BigButton } from '../src/components';
import { activePairs, useApp } from '../src/store/AppStore';
import { border, color, inkAlpha, magnetColor, radius, space, type } from '../src/theme/tokens';

/**
 * Pro paywall (spec §3/§5) — reached when a free-tier user tries to add a second
 * pair (free = 1 active pair; Pro = unlimited). Going Pro flips `is_pro` and
 * drops the user straight into pairing. Payment (RevenueCat/StoreKit) is a
 * pending product decision — here "Go Pro" just unlocks locally.
 */
export default function Paywall() {
  const router = useRouter();
  const app = useApp();

  const goPro = async () => {
    await app.setPro(true);
    router.replace('/pair');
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
        <BigButton label="Go Pro" variant="primary" onPress={goPro} />
        <Pressable onPress={() => router.back()} accessibilityRole="button" style={styles.later}>
          <Text style={styles.laterText}>Maybe later</Text>
        </Pressable>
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
  later: {
    alignSelf: 'center',
    paddingVertical: space.sm,
  },
  laterText: {
    ...type.buttonLine,
    color: inkAlpha.a55,
  },
});
