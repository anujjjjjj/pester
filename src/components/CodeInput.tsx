import React, { useRef } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { border, codeInput, color, inkAlpha, radius, type } from '../theme/tokens';

type Props = {
  /** Controlled value (uppercased alphanumerics, max 6). */
  value: string;
  onChange?: (value: string) => void;
  /** Fires when all boxes fill. */
  onComplete?: (value: string) => void;
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * CodeInput (spec §2 / S3) — 6 boxes, 40×50. Filled box = solid ink border on
 * white; empty = dashed faint border. The next-to-fill box shows solid to mark
 * the cursor. A single transparent TextInput overlays the boxes to drive the
 * keyboard (avoids per-box focus juggling).
 */
export function CodeInput({ value, onChange, onComplete, autoFocus, style }: Props) {
  const inputRef = useRef<TextInput>(null);
  const boxes = codeInput.boxes;

  const handleChange = (raw: string) => {
    const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, boxes);
    onChange?.(clean);
    if (clean.length === boxes) onComplete?.(clean);
  };

  return (
    <Pressable style={[styles.row, style]} onPress={() => inputRef.current?.focus()}>
      {Array.from({ length: boxes }).map((_, i) => {
        const char = value[i] ?? '';
        const filled = i < value.length;
        const isCursor = i === value.length;
        const solid = filled || isCursor;
        return (
          <View
            key={i}
            style={[styles.box, solid ? styles.boxSolid : styles.boxEmpty]}
          >
            <Text style={styles.char}>{char}</Text>
          </View>
        );
      })}
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={handleChange}
        autoFocus={autoFocus}
        keyboardType="default"
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={boxes}
        caretHidden
        accessibilityLabel="Enter their invite code"
        style={styles.hiddenInput}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: codeInput.gap,
  },
  box: {
    width: codeInput.boxWidth,
    height: codeInput.boxHeight,
    borderRadius: radius.codeBox,
    borderWidth: border.codeBox,
    backgroundColor: color.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxSolid: {
    borderColor: color.ink,
    borderStyle: 'solid',
  },
  boxEmpty: {
    borderColor: inkAlpha.a35,
    borderStyle: 'dashed',
  },
  char: {
    fontFamily: type.display.fontFamily,
    fontSize: 20,
    lineHeight: 24,
    color: color.ink,
  },
  // Transparent overlay: fills the row so taps anywhere focus it, but paints nothing.
  hiddenInput: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0,
    color: 'transparent',
  },
});

export default CodeInput;
