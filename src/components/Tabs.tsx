import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { border, color, radius, space, type } from '../theme/tokens';

export type TabItem = {
  key: string;
  label: string;
  /** Optional count badge (e.g. "For me 3"). Active tab shows it in note-yellow. */
  count?: number;
};

type Props = {
  items: TabItem[];
  value: string;
  onChange?: (key: string) => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * Tabs (spec §2) — pill tabs. Active = ink fill, count in tomato (note-yellow
 * when active so it stays legible on ink). Used for "For me / By me" on Home.
 */
export function Tabs({ items, value, onChange, style }: Props) {
  return (
    <View style={[styles.row, style]}>
      {items.map((item) => {
        const active = item.key === value;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange?.(item.key)}
            style={[styles.tab, active ? styles.tabOn : styles.tabOff]}
          >
            <Text style={[styles.label, active && styles.labelOn]}>{item.label}</Text>
            {item.count !== undefined && (
              <Text style={[styles.count, active ? styles.countOn : styles.countOff]}>{item.count}</Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: space.sm,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: border.hairline,
    borderColor: color.ink,
    borderRadius: radius.chip,
    paddingVertical: 7,
    paddingHorizontal: space.lg,
  },
  tabOff: {
    backgroundColor: 'transparent',
  },
  tabOn: {
    backgroundColor: color.ink,
  },
  label: {
    fontFamily: type.emphasis.fontFamily,
    fontSize: 13,
    lineHeight: 16,
    letterSpacing: 0.78, // ~0.06em
    textTransform: 'uppercase',
    color: color.ink,
  },
  labelOn: {
    color: color.paper,
  },
  count: {
    fontFamily: type.button.fontFamily,
    fontSize: 13,
    lineHeight: 16,
  },
  countOff: {
    color: color.tomato,
  },
  countOn: {
    color: color.note,
  },
});

export default Tabs;
