import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { useReduceMotion } from '../hooks/useReduceMotion';
import { color, inkAlpha, motion, patience, space, type, type PatienceState } from '../theme/tokens';

type Props = {
  state: PatienceState;
  /** Hide the CALM/WARMING/VOLCANIC caption (e.g. very tight layouts). */
  showLabel?: boolean;
  style?: ViewStyle;
};

/**
 * PATIENCE METER — the signature component (spec §1).
 * 5 cells (9×9, radius 2, gap 3). Active cells fill left-to-right per state:
 *   calm     → 1 mint cell
 *   warming  → 3 amber cells
 *   volcanic → 5 tomato cells, pulsing (nag heat; overdue only)
 * Appears on every task card, bottom-right.
 */
export function PatienceMeter({ state, showLabel = true, style }: Props) {
  const cfg = patience.states[state];
  const reduceMotion = useReduceMotion();
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!cfg.pulse || reduceMotion) {
      pulse.setValue(1);
      return;
    }
    // Volcanic cells breathe between .6 and 1 opacity (spec: cells pulse).
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.6, duration: motion.heat, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: motion.heat, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [cfg.pulse, reduceMotion, pulse]);

  return (
    <View style={[styles.row, style]}>
      <View style={styles.cells}>
        {Array.from({ length: patience.count }).map((_, i) => {
          const active = i < cfg.active;
          const cellStyle = {
            width: patience.cellSize,
            height: patience.cellSize,
            borderRadius: patience.cellRadius,
            backgroundColor: active ? cfg.color : patience.emptyColor,
          };
          if (active && cfg.pulse) {
            return <Animated.View key={i} style={[cellStyle, { opacity: pulse }]} />;
          }
          return <View key={i} style={cellStyle} />;
        })}
      </View>
      {showLabel && <Text style={styles.label}>{cfg.label}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2, // 6px
  },
  cells: {
    flexDirection: 'row',
    gap: patience.gap,
  },
  label: {
    ...type.microSm,
    color: inkAlpha.a60,
  },
});

export default PatienceMeter;
