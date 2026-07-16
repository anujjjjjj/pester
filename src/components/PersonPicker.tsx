import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { border, color, inkAlpha, magnetColor, radius, space, type, type MagnetName } from '../theme/tokens';

export type PersonOption = {
  /** The pair this person belongs to. */
  pairId: string;
  name: string;
  magnet: MagnetName;
};

type Props = {
  options: PersonOption[];
  onPick: (pairId: string) => void;
  onCancel?: () => void;
  title?: string;
};

/**
 * PersonPicker (spec §7) — resolves an ambiguous/missing WHO in a multi-pair
 * account. Each row carries the pair's magnet-color dot (its identity). We never
 * guess the assignee: the voice flow blocks on this choice. Rendered inside the
 * VoiceSheet overlay slot.
 */
export function PersonPicker({ options, onPick, onCancel, title = 'Who’s this for?' }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.list}>
        {options.map((o) => (
          <Pressable
            key={o.pairId}
            accessibilityRole="button"
            accessibilityLabel={o.name}
            onPress={() => onPick(o.pairId)}
            style={styles.row}
          >
            <View style={[styles.dot, { backgroundColor: magnetColor(o.magnet) }]} />
            <Text style={styles.name}>{o.name}</Text>
          </Pressable>
        ))}
      </View>
      {onCancel && (
        <Pressable onPress={onCancel} accessibilityRole="button" style={styles.cancel}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    paddingHorizontal: space.xxl,
    paddingTop: space.xl,
    paddingBottom: space.xxxl,
  },
  title: {
    fontFamily: type.display.fontFamily,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: -0.2,
    textTransform: 'uppercase',
    color: color.ink,
    textAlign: 'center',
    marginBottom: space.xl,
  },
  list: {
    gap: space.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: border.hairline,
    borderColor: color.ink,
    borderRadius: radius.button,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  name: {
    ...type.emphasis,
    fontSize: 16,
  },
  cancel: {
    alignSelf: 'center',
    marginTop: space.xl,
    paddingVertical: space.sm,
  },
  cancelText: {
    ...type.buttonLine,
    color: inkAlpha.a55,
  },
});

export default PersonPicker;
