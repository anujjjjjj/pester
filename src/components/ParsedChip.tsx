import React from 'react';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { border, color, inkAlpha, radius, space, type } from '../theme/tokens';

/** task = note-yellow bg; who/due = chip-blue bg (spec §2). */
export type ParsedChipKind = 'task' | 'who' | 'due';

type Props = {
  /** Tiny uppercase key, e.g. "TASK" / "WHO" / "DUE". */
  label: string;
  /** Parsed value. Optional when unresolved (renders a placeholder instead). */
  value?: string;
  kind?: ParsedChipKind;
  /**
   * Ambiguous/missing WHO in a multi-pair account (spec §7): renders a dashed
   * border + placeholder and expects a tap to open the person picker. We never
   * guess the assignee.
   */
  unresolved?: boolean;
  /** ParsedChips are editable on tap. */
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * ParsedChip (spec §2) — one field of the LLM-parsed task, shown for one-tap
 * confirmation/edit in the VoiceSheet and first-task screen. Pill, 2px ink
 * border. Unresolved WHO renders dashed (never a guessed name).
 */
export function ParsedChip({ label, value, kind = 'task', unresolved = false, onPress, style }: Props) {
  const bg = kind === 'task' ? color.note : color.chipBlue;
  const display = unresolved ? 'Tap to pick' : (value ?? '');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${unresolved ? 'not set, tap to choose' : display}`}
      onPress={onPress}
      style={[
        styles.chip,
        unresolved
          ? { backgroundColor: 'transparent', borderStyle: 'dashed', borderColor: inkAlpha.a45 }
          : { backgroundColor: bg },
        style,
      ]}
    >
      <Text style={styles.key}>{label}</Text>
      <Text style={[styles.value, unresolved && styles.valueUnresolved]}>{display}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2, // 6
    borderWidth: border.chip,
    borderColor: color.ink,
    borderRadius: radius.chip,
    paddingVertical: space.xs + 2, // 6
    paddingHorizontal: 13,
  },
  key: {
    ...type.microSm,
    letterSpacing: 1.2, // 0.12em @ 10px (chip key is tighter than the who-label)
    color: inkAlpha.a55,
  },
  value: {
    fontFamily: type.emphasis.fontFamily,
    fontSize: 12.5,
    lineHeight: 16,
    color: color.ink,
  },
  valueUnresolved: {
    color: inkAlpha.a45,
    fontStyle: 'italic',
  },
});

export default ParsedChip;
