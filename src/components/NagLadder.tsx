import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useReduceMotion } from '../hooks/useReduceMotion';
import { border, color, inkAlpha, motion, space, type } from '../theme/tokens';

/** done = past step (mint) · now = active/escalating (pulsing tomato) · upcoming = outline. */
export type NagStepStatus = 'done' | 'now' | 'upcoming';

export type NagStep = {
  /** Bold lead, e.g. "Overdue mode". */
  title: string;
  /** Rest of the line, e.g. "daily, and Aisha can see it". */
  detail?: string;
  /** Right-aligned status/timing, e.g. "SENT" / "NOW" / "TOMORROW". */
  when: string;
  status: NagStepStatus;
};

type Props = {
  steps: NagStep[];
  style?: StyleProp<ViewStyle>;
};

const DOT = 16;

/**
 * NagLadder (spec §2 / S6) — vertical escalation timeline. Done dots are mint,
 * the active step is a pulsing tomato dot (nag-heat "now"), upcoming steps are
 * hollow. This is the screen that makes escalation legible — the product's core.
 */
export function NagLadder({ steps, style }: Props) {
  const reduceMotion = useReduceMotion();
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduceMotion) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.6, duration: motion.heat, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: motion.heat, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, pulse]);

  return (
    <View style={style}>
      {steps.map((step, i) => {
        const last = i === steps.length - 1;
        const isNow = step.status === 'now';
        const isDone = step.status === 'done';
        return (
          <View key={i} style={styles.step}>
            {/* Rail + dot column */}
            <View style={styles.railCol}>
              {isNow ? (
                <Animated.View style={[styles.dot, styles.dotNow, { opacity: pulse }]} />
              ) : (
                <View style={[styles.dot, isDone ? styles.dotDone : styles.dotUpcoming]} />
              )}
              {!last && <View style={styles.rail} />}
            </View>
            {/* Text */}
            <View style={styles.body}>
              <Text style={styles.line}>
                <Text style={styles.title}>{step.title}</Text>
                {step.detail ? <Text style={styles.detail}> — {step.detail}</Text> : null}
              </Text>
              <Text style={[styles.when, isNow && styles.whenNow]}>{step.when}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  step: {
    flexDirection: 'row',
    gap: space.md,
  },
  railCol: {
    alignItems: 'center',
    width: DOT,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    borderWidth: border.dot,
    marginTop: 2,
  },
  dotUpcoming: {
    backgroundColor: color.paper,
    borderColor: color.ink,
  },
  dotDone: {
    backgroundColor: color.mint,
    borderColor: color.mint,
  },
  dotNow: {
    backgroundColor: color.tomato,
    borderColor: color.tomato,
  },
  rail: {
    flex: 1,
    width: 2,
    minHeight: space.md,
    backgroundColor: color.inkFaint,
    marginTop: 2,
  },
  body: {
    flex: 1,
    paddingBottom: space.lg,
  },
  line: {
    fontFamily: type.body.fontFamily,
    fontSize: 13.5,
    lineHeight: 18,
    color: color.ink,
  },
  title: {
    fontFamily: type.emphasis.fontFamily,
  },
  detail: {
    color: inkAlpha.a72,
  },
  when: {
    ...type.microSm,
    letterSpacing: 0.8, // 0.08em @ 10px
    color: inkAlpha.a50,
    marginTop: space.xs,
  },
  whenNow: {
    color: color.tomato,
  },
});

export default NagLadder;
