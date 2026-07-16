import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { border, color, inkAlpha, radius, space, type } from '../theme/tokens';

/** Nag tone (spec §4 / data model `pairs.tone`). Default 'playful'. */
export type Tone = 'gentle' | 'playful' | 'full_guilt';

export const TONE_OPTIONS: { value: Tone; label: string }[] = [
  { value: 'gentle', label: 'Gentle' },
  { value: 'playful', label: 'Playful' },
  { value: 'full_guilt', label: 'Full guilt' },
];

type Props = {
  value: Tone;
  onChange?: (tone: Tone) => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * ToneSelector (spec §2) — Gentle / Playful / Full-guilt pills. The selected
 * pill uses the overdue-note bg + tomatoDeep border/text (nag-heat, since tone
 * governs how hard the nagging bites). Per-pair setting.
 */
export function ToneSelector({ value, onChange, style }: Props) {
  return (
    <View style={[styles.row, style]}>
      {TONE_OPTIONS.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`${opt.label} tone`}
            onPress={() => onChange?.(opt.value)}
            style={[styles.pill, selected ? styles.pillOn : styles.pillOff]}
          >
            <Text style={[styles.label, selected && styles.labelOn]}>{opt.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  pill: {
    borderWidth: border.chip,
    borderRadius: radius.chip,
    paddingVertical: space.xs + 2, // 6
    paddingHorizontal: 14,
  },
  pillOff: {
    backgroundColor: 'transparent',
    borderColor: color.ink,
  },
  pillOn: {
    backgroundColor: color.overdueNote,
    borderColor: color.tomatoDeep,
  },
  label: {
    fontFamily: type.emphasis.fontFamily,
    fontSize: 12.5,
    lineHeight: 16,
    color: inkAlpha.a72,
  },
  labelOn: {
    color: color.tomatoDeep,
  },
});

export default ToneSelector;
