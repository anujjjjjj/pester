import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CodeInput, CodeSticky, ProgressDots } from '../src/components';
import { getSupabaseClient, isSupabaseConfigured } from '../src/lib/supabase';
import { useApp } from '../src/store/AppStore';
import { color, inkAlpha, space, type } from '../src/theme/tokens';

// Placeholder shown for the split-second while the code is minting.
const PLACEHOLDER_CODE = '···-···';

// Display "ABC123" as "ABC-123" — the hyphen reads better on the sticky and in
// the share message; the joiner's CodeInput strips non-alphanumerics anyway.
function formatCode(code: string): string {
  return code.length === 6 ? `${code.slice(0, 3)}-${code.slice(3)}` : code;
}

/**
 * S3 Pair up (spec §3) — the code lives on the brand sticky note; the WhatsApp
 * message is a pre-written joke (the viral loop), not a system string. Below the
 * divider, enter their code instead. The unpaired-waiting line always shows —
 * one side always arrives first. Onboarding step 3 of 4.
 *
 * The host has no code to enter: on mount we mint (or fetch) THEIR invite via
 * createInvite, so the sticky shows a real, joinable code. Live, a realtime
 * subscription flips this screen to the first-task hand-off the instant the
 * other person joins. Mock (no backend): "enter theirs" pairs with "Aisha".
 */
export default function PairUp() {
  const router = useRouter();
  const { createInvite, discardInvite, joinPair, reload } = useApp();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [invite, setInvite] = useState<{ id: string; code: string } | null>(null);

  const live = isSupabaseConfigured();

  // Mint (or fetch) my own invite so the sticky carries a real code to share.
  useEffect(() => {
    let alive = true;
    createInvite()
      .then((p) => alive && setInvite({ id: p.id, code: p.code }))
      // A free-tier account at its limit (or an offline blip) just gets no host
      // code — they can still join someone else's below. Not a hard failure.
      .catch(() => alive && setInvite(null));
    return () => {
      alive = false;
    };
  }, [createInvite]);

  // Host waits here; flip to the first-task hand-off the instant member_b joins.
  useEffect(() => {
    if (!live || !invite) return;
    const sb = getSupabaseClient();
    if (!sb) return;
    const channel = sb
      .channel(`invite:${invite.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'pairs', filter: `id=eq.${invite.id}` },
        async (payload: { new: { status?: string; member_b?: string | null } }) => {
          if (payload.new?.status !== 'active') return;
          await reload(); // pull the now-active pair into the store
          let name = 'them';
          const joinerId = payload.new.member_b;
          if (joinerId) {
            const { data } = await sb.from('users').select('name').eq('id', joinerId).single();
            if (data?.name) name = data.name;
          }
          router.replace(`/first-task?partner=${encodeURIComponent(name)}`);
        },
      )
      .subscribe();
    return () => {
      sb.removeChannel(channel);
    };
  }, [live, invite, reload, router]);

  const shareOnWhatsApp = () => {
    if (!invite) return;
    const msg =
      `I got an app that nags YOU so I don't have to 😇 It's called Pester. ` +
      `Pair with me — my code is ${formatCode(invite.code)}.`;
    Linking.openURL(`whatsapp://send?text=${encodeURIComponent(msg)}`).catch(() => {
      // Fall back to the share sheet host if WhatsApp isn't installed.
      Linking.openURL(`sms:&body=${encodeURIComponent(msg)}`).catch(() => {});
    });
  };

  // Live: join the host's waiting pair via join_pair, then continue with their
  // real name. Mock (no backend): the walkable flow pairs with "Aisha". Either
  // way, drop my own now-redundant invite so a free account isn't left with two.
  const onComplete = async (entered: string) => {
    if (live) {
      if (joining) return;
      setJoining(true);
      try {
        const host = await joinPair(entered);
        if (invite) await discardInvite(invite.id).catch(() => {});
        router.push(`/first-task?partner=${encodeURIComponent(host.name ?? 'them')}`);
      } catch {
        Alert.alert('Couldn’t join', 'Double-check the code — no open invite matched it.');
      } finally {
        setJoining(false);
      }
      return;
    }
    if (invite) await discardInvite(invite.id).catch(() => {});
    router.push('/first-task?partner=Aisha');
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ProgressDots total={4} current={3} style={styles.progress} />

      <View style={styles.center}>
        <Text style={styles.title}>Who&rsquo;s{'\n'}pestering who?</Text>

        <CodeSticky code={invite ? formatCode(invite.code) : PLACEHOLDER_CODE} />

        <Pressable
          onPress={shareOnWhatsApp}
          accessibilityRole="button"
          disabled={!invite}
          style={[styles.share, !invite && styles.shareDisabled]}
        >
          <Text style={styles.shareText}>↗ Share on WhatsApp</Text>
        </Pressable>

        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>or enter theirs</Text>
          <View style={styles.dividerLine} />
        </View>

        <CodeInput value={code} onChange={setCode} onComplete={onComplete} autoFocus={mode === 'code'} />

        <Text style={styles.waiting}>Waiting for them to join… we&rsquo;ll buzz you.</Text>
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
    gap: space.lg,
    paddingHorizontal: space.xxl,
  },
  title: {
    ...type.display,
    textAlign: 'center',
    marginBottom: space.xs,
  },
  share: {
    alignSelf: 'center',
    paddingVertical: space.xs,
  },
  shareDisabled: {
    opacity: 0.4,
  },
  shareText: {
    ...type.emphasis,
    fontSize: 13,
    color: color.cobalt,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  dividerLine: {
    flex: 1,
    height: 2,
    borderRadius: 1,
    backgroundColor: color.inkFaint,
  },
  dividerText: {
    ...type.microSm,
    letterSpacing: 1.2,
    color: inkAlpha.a40,
  },
  waiting: {
    fontFamily: type.spokenCard.fontFamily,
    fontStyle: 'italic',
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    color: inkAlpha.a50,
    marginTop: space.xs,
  },
});
