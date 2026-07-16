import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useReduceMotion } from '../hooks/useReduceMotion';
import { border, color, micSize, motion, shadow } from '../theme/tokens';

type Props = {
  /** Diameter. Use the named home/firstTask/sheet sizes from tokens (64 / 78 / 84). */
  size?: number;
  /** Fires on a tap (typing-fallback affordance also lives on the sheet). */
  onPress?: () => void;
  /** Hold-to-talk press lifecycle. */
  onPressIn?: () => void;
  onPressOut?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

/**
 * MicButton (spec §2) — 64px on Home, 78–84px on sheets. Tomato face (nag-heat),
 * 3px ink border, hard offset shadow (0 6px 0 ink), and an expanding pulse ring
 * (2.2s) that gently attracts the eye. Ring loop respects reduce-motion.
 *
 * The mic glyph is drawn from Views (capsule + stand + base) so we stay
 * dependency-free — screens can swap in a react-native-svg icon later without
 * touching the button's motion/press behavior.
 */
export function MicButton({
  size = micSize.home,
  onPress,
  onPressIn,
  onPressOut,
  disabled = false,
  style,
  accessibilityLabel = 'Record a task',
}: Props) {
  const reduceMotion = useReduceMotion();
  const ring = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion || disabled) {
      ring.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(ring, { toValue: 1, duration: motion.ring, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, disabled, ring]);

  const ringScale = ring.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.35] });
  const ringOpacity = ring.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] });

  // Glyph proportions relative to the button diameter.
  const bodyW = size * 0.24;
  const bodyH = size * 0.34;
  const standH = size * 0.09;
  const baseW = bodyW * 1.7;

  return (
    <View style={[{ width: size, height: size }, styles.wrap, style]}>
      {!reduceMotion && !disabled && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.ring,
            { borderRadius: size / 2 + 8, transform: [{ scale: ringScale }], opacity: ringOpacity },
          ]}
        />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={[
          styles.button,
          { width: size, height: size, borderRadius: size / 2 },
          shadow.micHard,
        ]}
      >
        <View style={styles.glyph}>
          <View style={{ width: bodyW, height: bodyH, borderRadius: bodyW / 2, backgroundColor: color.paper }} />
          <View style={{ width: 2.5, height: standH, backgroundColor: color.paper }} />
          <View style={{ width: baseW, height: 3, borderRadius: 2, backgroundColor: color.paper }} />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    top: -8,
    left: -8,
    right: -8,
    bottom: -8,
    borderWidth: 2,
    borderColor: color.tomato,
  },
  button: {
    backgroundColor: color.tomato,
    borderWidth: border.mic,
    borderColor: color.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyph: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1.5,
  },
});

export default MicButton;
