import React, { useEffect, useRef } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

import { useReduceMotion } from '../hooks/useReduceMotion';
import { color, motion } from '../theme/tokens';

type Props = {
  /** Caret height in px (matches the transcript line it sits in). */
  height?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * Blinking tomato caret for live transcript (spec S4 / S7). Hard on/off blink
 * (steps, not fade) to read like a text cursor. Static when reduce-motion is on.
 */
export function Caret({ height = 18, style }: Props) {
  const reduceMotion = useReduceMotion();
  const blink = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduceMotion) {
      blink.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(blink, { toValue: 0, duration: 1, delay: motion.blink / 2, useNativeDriver: true }),
        Animated.timing(blink, { toValue: 1, duration: 1, delay: motion.blink / 2, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, blink]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={[{ width: 2, height, backgroundColor: color.tomato, opacity: blink }, style]}
    />
  );
}

export default Caret;
