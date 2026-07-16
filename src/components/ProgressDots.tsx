import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { color, progressDot, space } from '../theme/tokens';

type Props = {
  /** Total steps (onboarding = 4). */
  total: number;
  /** How many are complete/active, counted from the start. */
  current: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * ProgressDots (spec §2) — onboarding 22×4 bars. Active = tomato (the only red
 * allowed on onboarding screens — it reads as forward nag-momentum).
 */
export function ProgressDots({ total, current, style }: Props) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: total, now: current }}
      style={[styles.row, style]}
    >
      {Array.from({ length: total }).map((_, i) => (
        <View
          key={i}
          style={[
            styles.bar,
            { backgroundColor: i < current ? color.tomato : color.inkFaint },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space.xs + 2, // 6
  },
  bar: {
    width: progressDot.width,
    height: progressDot.height,
    borderRadius: progressDot.radius,
  },
});

export default ProgressDots;
