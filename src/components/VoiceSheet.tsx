import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { color, inkAlpha, micSize, radius, space, type } from '../theme/tokens';
import { Caret } from './Caret';
import { MicButton } from './MicButton';
import { ParsedChip, type ParsedChipKind } from './ParsedChip';

export type VoiceSheetChip = {
  label: string;
  value?: string;
  kind?: ParsedChipKind;
  unresolved?: boolean;
  onPress?: () => void;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Live transcript, rendered verbatim in italics with a blinking caret. */
  transcript?: string;
  /** Parsed fields shown for one-tap confirm/edit. */
  chips?: VoiceSheetChip[];
  onMicPress?: () => void;
  onMicPressIn?: () => void;
  onMicPressOut?: () => void;
  /** Show the "or type instead" fallback affordance. */
  onToggleTyping?: () => void;
  hint?: string;
  /**
   * Optional panel rendered over the sheet body (e.g. the WHO person picker).
   * When set, the sheet content is dimmed beneath it so the choice is focused —
   * spec §7: an unresolved WHO opens a picker rather than guessing the assignee.
   */
  overlay?: React.ReactNode;
  /** Optional confirm control rendered under the hint (e.g. a "put it on the fridge" CTA). */
  footer?: React.ReactNode;
};

/**
 * VoiceSheet (spec §2 / S7) — bottom sheet over Home. Dimmed 35% ink backdrop,
 * 30px top corners, grab handle, "SAY IT ONCE. WE'LL REPEAT IT." title (the
 * accent clause is tomato), verbatim transcript + caret, editable ParsedChips,
 * and an 84px MicButton. Multi-pair: an unresolved WHO chip renders dashed and
 * opens the person picker — never a guessed assignee.
 */
export function VoiceSheet({
  visible,
  onClose,
  transcript = '',
  chips = [],
  onMicPress,
  onMicPressIn,
  onMicPressOut,
  onToggleTyping,
  hint = 'Release to confirm · edits are one tap',
  overlay,
  footer,
}: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropFill} onPress={onClose} accessibilityLabel="Dismiss" />
        <View style={styles.sheet}>
          {overlay ? <View style={styles.overlay}>{overlay}</View> : null}
          <View style={styles.grab} />

          <Text style={styles.title}>
            Say it once. <Text style={styles.titleAccent}>We&rsquo;ll repeat it.</Text>
          </Text>

          <View style={styles.transcriptRow}>
            <Text style={styles.transcript}>
              {transcript ? `“${transcript}”` : ''}
            </Text>
            <Caret height={16} style={styles.caret} />
          </View>

          {chips.length > 0 && (
            <View style={styles.parsed}>
              {chips.map((c, i) => (
                <ParsedChip
                  key={`${c.label}-${i}`}
                  label={c.label}
                  value={c.value}
                  kind={c.kind}
                  unresolved={c.unresolved}
                  onPress={c.onPress}
                />
              ))}
            </View>
          )}

          <MicButton
            size={micSize.sheet}
            onPress={onMicPress}
            onPressIn={onMicPressIn}
            onPressOut={onMicPressOut}
            style={styles.mic}
          />

          <Text style={styles.hint}>{hint}</Text>

          {onToggleTyping && (
            <Pressable onPress={onToggleTyping} accessibilityRole="button" style={styles.typeToggle}>
              <Text style={styles.typeToggleText}>or type instead</Text>
            </Pressable>
          )}

          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: inkAlpha.a35,
    justifyContent: 'flex-end',
  },
  backdropFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheet: {
    backgroundColor: color.paper,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderTopWidth: 3,
    borderTopColor: color.ink,
    paddingHorizontal: space.xxl,
    paddingTop: space.xl,
    paddingBottom: space.xxxl,
    alignItems: 'center',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    backgroundColor: color.paper,
    zIndex: 5,
  },
  footer: {
    alignSelf: 'stretch',
    marginTop: space.lg,
  },
  grab: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: inkAlpha.a25,
    marginBottom: space.lg,
  },
  title: {
    fontFamily: type.display.fontFamily,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: -0.2,
    textTransform: 'uppercase',
    color: color.ink,
    textAlign: 'center',
  },
  titleAccent: {
    color: color.tomato,
  },
  transcriptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    minHeight: 70,
    marginTop: space.lg,
    paddingHorizontal: space.xs,
  },
  transcript: {
    fontFamily: type.spokenCard.fontFamily,
    fontStyle: 'italic',
    fontSize: 18,
    lineHeight: 26,
    color: color.ink,
    textAlign: 'center',
  },
  caret: {
    marginLeft: 2,
  },
  parsed: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.sm,
    marginTop: space.md,
    marginBottom: space.xl,
  },
  mic: {
    marginTop: space.xs,
  },
  hint: {
    ...type.body,
    fontSize: 12,
    lineHeight: 16,
    color: inkAlpha.a50,
    marginTop: space.lg,
    textAlign: 'center',
  },
  typeToggle: {
    marginTop: space.md,
  },
  typeToggleText: {
    ...type.buttonLine,
    color: color.cobalt,
    textDecorationLine: 'underline',
  },
});

export default VoiceSheet;
