import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BigButton, ProgressDots, StickyTask } from '../src/components';
import { color, inkAlpha, rotation, space, type } from '../src/theme/tokens';

/**
 * S1 Welcome (spec §3) — one promise, one sticky note, two ways in.
 * "Get started" → sign in. "I have an invite code" jumps straight to code entry
 * (half of users arrive via a share link). Onboarding step 1 of 4.
 */
export default function Welcome() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe}>
      <ProgressDots total={4} current={1} style={styles.progress} />

      <View style={styles.center}>
        <View style={styles.logoRow}>
          <Text style={styles.logo}>Pester</Text>
          <Text style={[styles.logo, styles.bang]}>!</Text>
        </View>

        <StickyTask
          heat="calm"
          magnet="cobalt"
          who="Mum · just now"
          due=""
          spokenText="Don't forget the milk again please"
          showMeta={false}
          rotate={rotation.welcomeSticky}
          style={styles.hero}
        />

        <Text style={styles.value}>
          They ask once.{'\n'}
          <Text style={styles.valueStrong}>We do the nagging.</Text>
          {'\n'}You stay out of trouble.
        </Text>
      </View>

      <View style={styles.footer}>
        <BigButton label="Get started" variant="primary" onPress={() => router.push('/signin')} />
        <BigButton
          label="I have an invite code"
          variant="line"
          onPress={() => router.push('/pair?mode=code')}
        />
        <Pressable onPress={() => router.push('/dev/components')} style={styles.devLink}>
          <Text style={styles.devLinkText}>dev · component gallery</Text>
        </Pressable>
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
    gap: space.xxl,
    paddingHorizontal: space.xxl,
  },
  logoRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  logo: {
    ...type.logo,
  },
  bang: {
    color: color.tomato,
    transform: [{ rotate: `${rotation.bang}deg` }],
  },
  hero: {
    marginHorizontal: space.xs,
  },
  value: {
    ...type.body,
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    color: inkAlpha.a72,
    paddingHorizontal: space.sm,
  },
  valueStrong: {
    fontFamily: type.emphasis.fontFamily,
    color: color.ink,
  },
  footer: {
    paddingHorizontal: space.xxl,
    paddingBottom: space.lg,
    gap: space.sm,
  },
  devLink: {
    alignSelf: 'center',
    paddingVertical: space.sm,
  },
  devLinkText: {
    ...type.microSm,
    color: inkAlpha.a40,
  },
});
