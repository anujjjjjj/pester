import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useReduceMotion } from '../hooks/useReduceMotion';
import { PatienceMeter } from './PatienceMeter';
import {
  border,
  color,
  curlyQuote,
  inkAlpha,
  magnetPill,
  motion,
  radius,
  rotation as rot,
  shadow,
  space,
  taskHeat,
  type,
  type MagnetName,
  magnetColor,
  type TaskHeat,
} from '../theme/tokens';

type Props = {
  /** Task text EXACTLY as spoken — rendered verbatim, never paraphrased. */
  spokenText: string;
  /** who-label, e.g. "Mum · yesterday" (rendered as a micro uppercase kicker). */
  who: string;
  /** Due/status line, e.g. "Today, 6 pm" or "Was due Mon". */
  due: string;
  heat: TaskHeat;
  /** Per-pair magnet identity color (name from the palette). */
  magnet: MagnetName;
  /** Whole days overdue — drives the stamp copy. Required look when heat==='overdue'. */
  daysOverdue?: number;
  /** Hide the due + PatienceMeter row (e.g. the Welcome hero sticky). Default true. */
  showMeta?: boolean;
  /** Override the heat-derived rotation (e.g. Welcome hero sits at −2°). */
  rotate?: number;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * StickyTask (spec §2) — the fridge magnet note.
 * Asymmetric radius + rotation-by-state = hand-placed feel. Overdue variant
 * swaps to the overdue palette, tilts −2.4° with a slow ±1.2° wobble, and gets
 * an "N DAYS OVERDUE" stamp. Spoken text is verbatim, Figtree 600 italic in
 * curly quotes. Every card carries a PatienceMeter bottom-right.
 */
export function StickyTask({
  spokenText,
  who,
  due,
  heat,
  magnet,
  daysOverdue = 0,
  showMeta = true,
  rotate,
  onPress,
  style,
}: Props) {
  const cfg = taskHeat[heat];
  const isOverdue = heat === 'overdue';
  const reduceMotion = useReduceMotion();
  const wobble = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isOverdue || reduceMotion) {
      wobble.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(wobble, { toValue: 1, duration: motion.wobble / 2, useNativeDriver: true }),
        Animated.timing(wobble, { toValue: 0, duration: motion.wobble / 2, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isOverdue, reduceMotion, wobble]);

  // Overdue wobbles between base (−2.4°) and base + delta (−1.2°); others sit static.
  const rotateDeg = isOverdue
    ? wobble.interpolate({
        inputRange: [0, 1],
        outputRange: [`${rot.overdue}deg`, `${rot.overdue + rot.wobbleDelta}deg`],
      })
    : `${rotate ?? cfg.rotation}deg`;

  const stampText = `${daysOverdue} ${daysOverdue === 1 ? 'DAY' : 'DAYS'} OVERDUE`;

  return (
    <Animated.View style={[{ transform: [{ rotate: rotateDeg }] }, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${who}. ${curlyQuote(spokenText)}. ${due}. ${cfg.patience}.`}
        onPress={onPress}
        style={[styles.card, { backgroundColor: cfg.noteBg, borderBottomColor: cfg.noteEdge }, shadow.sticky]}
      >
        {/* Magnet pill straddling the top edge — per-pair identity color. */}
        <View
          style={[
            styles.magnet,
            {
              width: magnetPill.card.width,
              height: magnetPill.card.height,
              borderRadius: magnetPill.card.radius,
              marginLeft: -magnetPill.card.width / 2,
              backgroundColor: magnetColor(magnet),
            },
            shadow.magnet,
          ]}
        />

        {isOverdue && (
          <View style={styles.stamp}>
            <Text style={styles.stampText}>{stampText}</Text>
          </View>
        )}

        <Text style={styles.who}>{who}</Text>
        <Text style={styles.spoken}>{curlyQuote(spokenText)}</Text>

        {showMeta && (
          <View style={styles.meta}>
            <Text style={styles.due}>{due}</Text>
            <PatienceMeter state={cfg.patience} />
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...radius.sticky,
    paddingTop: space.lg - 2, // 14
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
    borderBottomWidth: border.noteEdge,
  },
  magnet: {
    position: 'absolute',
    top: -9,
    left: '50%',
  },
  who: {
    ...type.microSm,
    color: inkAlpha.a55,
    marginBottom: 2,
  },
  spoken: {
    ...type.spokenCard,
  },
  meta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: space.sm,
  },
  due: {
    ...type.metaDue,
  },
  stamp: {
    position: 'absolute',
    top: space.sm,
    right: -space.sm,
    transform: [{ rotate: `${rot.stamp}deg` }],
    borderWidth: border.stamp,
    borderColor: color.tomatoDeep,
    borderRadius: radius.stamp,
    paddingVertical: 2,
    paddingHorizontal: 7,
    backgroundColor: color.whiteWash,
    zIndex: 2,
  },
  stampText: {
    ...type.stamp,
  },
});

export default StickyTask;
