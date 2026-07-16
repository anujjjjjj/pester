import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import {
  border,
  color,
  inkAlpha,
  magnetPill,
  radius,
  rotation as rot,
  shadow,
  space,
  type,
} from '../theme/tokens';

type Props = {
  /** The invite code, e.g. "FRJ-482". Rendered 800 weight, wide tracking. */
  code: string;
  /** Kicker above the code. */
  label?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * CodeSticky (spec §2 / S3) — the user's invite code on the brand sticky note.
 * Cobalt magnet on the top edge, tilted −1.5° (hand-placed). This is the object
 * users screenshot and share, so it carries the full sticky treatment.
 */
export function CodeSticky({ code, label = 'Your invite code', style }: Props) {
  return (
    <View style={[styles.wrap, { transform: [{ rotate: `${rot.codeSticky}deg` }] }, style]}>
      <View style={[styles.sticky, shadow.sticky]}>
        <View
          style={[
            styles.magnet,
            {
              width: magnetPill.card.width,
              height: magnetPill.card.height,
              borderRadius: magnetPill.card.radius,
              marginLeft: -magnetPill.card.width / 2,
            },
            shadow.magnet,
          ]}
        />
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.code} accessibilityLabel={`Invite code ${code.split('').join(' ')}`}>
          {code}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'stretch',
  },
  sticky: {
    ...radius.sticky,
    backgroundColor: color.note,
    borderBottomWidth: border.noteEdge,
    borderBottomColor: color.noteEdge,
    paddingVertical: space.xl,
    paddingHorizontal: space.lg,
    alignItems: 'center',
  },
  magnet: {
    position: 'absolute',
    top: -9,
    left: '50%',
    backgroundColor: color.cobalt,
  },
  label: {
    ...type.microSm,
    letterSpacing: 1.8, // 0.18em @ 10px
    color: inkAlpha.a55,
  },
  code: {
    fontFamily: type.display.fontFamily,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: 4.08, // 0.12em @ 34px
    color: color.ink,
    marginTop: space.xs,
  },
});

export default CodeSticky;
