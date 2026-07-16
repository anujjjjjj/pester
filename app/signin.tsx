import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BigButton, ProgressDots } from '../src/components';
import { getSupabaseClient, isSupabaseConfigured } from '../src/lib/supabase';
import { border, color, inkAlpha, radius, shadow, space, type } from '../src/theme/tokens';

/**
 * S2 Sign in (spec §3) — OAuth only, no email/password in v1. Copy stays in the
 * app's voice even on a utility screen. Onboarding step 2 of 4.
 *
 * On the mock provider both buttons just advance to pairing (walkable UI). On
 * the live backend they establish a real Supabase session so the rest of the
 * flow (pairing, tasks, RLS) operates as the signed-in user. Anonymous sign-in
 * is the dev/session bootstrap; wiring native Apple/Google OAuth replaces the
 * signInAnonymously() call below (see docs/SETUP.md).
 */
export default function SignIn() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const proceed = async () => {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient();
      if (sb) {
        setBusy(true);
        const { error } = await sb.auth.signInAnonymously();
        setBusy(false);
        if (error) {
          Alert.alert(
            'Sign-in unavailable',
            'Enable an auth method in Supabase (Authentication → Providers: turn on "Anonymous sign-ins", or wire Apple/Google) to sign in against the live backend.',
          );
          return;
        }
      }
    }
    router.push('/pair');
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ProgressDots total={4} current={2} style={styles.progress} />

      <View style={styles.center}>
        <Text style={styles.title}>Two taps,{'\n'}no forms.</Text>
        <Text style={styles.note}>Just so your tasks don&rsquo;t vanish.</Text>

        <View style={styles.buttons}>
          <BigButton label="Continue with Apple" variant="dark" onPress={proceed} disabled={busy} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continue with Google"
            onPress={proceed}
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
