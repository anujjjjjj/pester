import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BigButton, ProgressDots } from '../src/components';
import { signInWithApple, signInWithGoogle, type AuthResult } from '../src/lib/auth';
import { isSupabaseConfigured } from '../src/lib/supabase';
import { border, color, inkAlpha, radius, shadow, space, type } from '../src/theme/tokens';

/**
 * S2 Sign in (spec §3) — OAuth only, no email/password in v1. Copy stays in the
 * app's voice even on a utility screen. Onboarding step 2 of 4.
 *
 * On the mock provider both buttons just advance to pairing (walkable UI). On
 * the live backend Apple runs natively (signInWithIdToken) and Google via the
 * browser flow; on success AppStore's onAuthStateChange reloads as the new user.
 */
export default function SignIn() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  // Run one of the OAuth flows, then advance. Cancel is a no-op (stay put);
  // "unavailable"/error surface an alert. Mock backend just walks forward.
  const runAuth = async (flow: () => Promise<AuthResult>, label: string) => {
    if (!isSupabaseConfigured()) {
      router.push('/pair');
      return;
    }
    setBusy(true);
    const result = await flow();
    setBusy(false);
    switch (result.status) {
      case 'ok':
        router.push('/pair');
        return;
      case 'cancelled':
        return;
      case 'unavailable':
        Alert.alert(`${label} unavailable`, `${label} sign-in isn’t available on this device.`);
        return;
      default:
        Alert.alert('Sign-in failed', result.message);
    }
  };

  const onApple = () => runAuth(signInWithApple, 'Apple');
  const onGoogle = () => runAuth(signInWithGoogle, 'Google');

  return (
    <SafeAreaView style={styles.safe}>
      <ProgressDots total={4} current={2} style={styles.progress} />

      <View style={styles.center}>
        <Text style={styles.title}>Two taps,{'\n'}no forms.</Text>
        <Text style={styles.note}>Just so your tasks don&rsquo;t vanish.</Text>

        <View style={styles.buttons}>
          <BigButton label="Continue with Apple" variant="dark" onPress={onApple} disabled={busy} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continue with Google"
            onPress={onGoogle}
            disabled={busy}
            style={[styles.google, shadow.oauth]}
          >
            <Text style={styles.googleG}>G</Text>
            <Text style={styles.googleLabel}>Continue with Google</Text>
          </Pressable>
        </View>

        <Text style={styles.legal}>
          By continuing you agree to be lovingly pestered.{'\n'}Terms · Privacy
        </Text>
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
    paddingHorizontal: space.xxl,
  },
  title: {
    ...type.display,
    textAlign: 'center',
  },
  note: {
    ...type.body,
    textAlign: 'center',
    color: inkAlpha.a60,
    marginTop: space.sm,
    marginBottom: space.xxl,
  },
  buttons: {
    gap: space.md,
  },
  google: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
    backgroundColor: color.white,
    borderWidth: border.codeBox, // 2.5px ink (matches design ref)
    borderColor: color.ink,
    borderRadius: radius.button,
    paddingVertical: 15,
    paddingHorizontal: space.xl,
  },
  googleG: {
    fontFamily: type.button.fontFamily,
    fontSize: 16,
    color: color.cobalt,
  },
  googleLabel: {
    ...type.emphasis,
    fontSize: 15,
    color: color.ink,
  },
  legal: {
    ...type.body,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    color: inkAlpha.a45,
    marginTop: space.xl,
  },
});
