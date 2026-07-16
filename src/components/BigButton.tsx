import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { border, color, inkAlpha, pressTranslateY, radius, space, type } from '../theme/tokens';

/**
 * primary — tomato (nag-heat primary CTA)   dark — ink
 * success — mint (done states only)         line — ghost / secondary
 */
export type BigButtonVariant = 'primary' | 'dark' | 'success' | 'line';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: BigButtonVariant;
  disabled?: boolean;
  /** Stretch to fill the parent width (default true). */
  block?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
};

/** Total height of the hard offset edge in the resting state (spec: 0 5px 0 ink). */
const EDGE = 5;

const FACE_COLORS: Record<BigButtonVariant, { bg: string; edge: string | null; text: string }> = {
  primary: { bg: color.tomato, edge: color.ink, text: color.paper },
  dark: { bg: color.ink, edge: inkAlpha.a35, text: color.paper },
  success: { bg: color.mint, edge: color.ink, text: color.paper },
  // Ghost / secondary: no offset edge, thinner border, sentence-case (spec §2 "line ghost").
  line: { bg: 'transparent', edge: null, text: color.ink },
};

/**
 * BigButton (spec §2): radius 14, border 3px ink, hard offset shadow 0 5px 0 ink.
 * Pressed → face sinks translateY(3) leaving a 2px edge (matches the ref exactly).
 * The 3D edge is a solid layer (not a blur shadow) so it reads identically on
 * iOS and Android.
 */
export function BigButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  block = true,
  style,
  accessibilityHint,
}: Props) {
  const [pressed, setPressed] = useState(false);
  const scheme = FACE_COLORS[variant];
  const isLine = variant === 'line';
  const hasEdge = scheme.edge !== null;

  // Sink 3px on press; resting edge 5px shrinks to 2px visible.
  const sink = pressed && hasEdge ? pressTranslateY : 0;

  return (
    <View
      style={[
        styles.wrapper,
        block && styles.block,
        // Reserve room for the edge so siblings don't overlap it.
        hasEdge && { marginBottom: EDGE },
        disabled && styles.disabled,
        style,
      ]}
    >
      {hasEdge && (
        <View
          pointerEvents="none"
          style={[styles.face, styles.edgeLayer, { backgroundColor: scheme.edge as string }]}
        />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        accessibilityHint={accessibilityHint}
        disabled={disabled}
        onPress={onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={[
          styles.face,
          isLine ? styles.faceLine : styles.faceSolid,
          { backgroundColor: scheme.bg },
          { transform: [{ translateY: sink }] },
        ]}
      >
        <Text style={[isLine ? styles.labelLine : styles.label, { color: scheme.text }]} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    alignSelf: 'flex-start',
  },
  block: {
    alignSelf: 'stretch',
  },
  disabled: {
    opacity: 0.5,
  },
  face: {
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceSolid: {
    borderWidth: border.button,
    borderColor: color.ink,
    paddingVertical: 15,
    paddingHorizontal: space.xl,
  },
  faceLine: {
    borderWidth: border.chip, // 2px (spec: line ghost is thinner)
    borderColor: color.ink,
    paddingVertical: 11,
    paddingHorizontal: space.xl,
  },
  edgeLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    // Push the solid edge down so 5px pokes out beneath the face.
    transform: [{ translateY: EDGE }],
  },
  label: {
    ...type.button,
  },
  labelLine: {
    ...type.buttonLine,
  },
});

export default BigButton;
