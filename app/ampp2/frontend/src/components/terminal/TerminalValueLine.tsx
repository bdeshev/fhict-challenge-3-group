import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import { terminal } from '../../theme';
import type { TerminalColorName } from '../../theme';
import { TerminalText } from './TerminalText';
import { useTerminalScreen } from './terminalContext';

const DOTS = '.'.repeat(512);

export type TerminalValueLineProps = {
  label: string;
  value: string;
  color?: TerminalColorName;
  onComplete?: () => void;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

export function TerminalValueLine({
  label,
  value,
  color,
  onComplete,
  style,
  textStyle,
}: TerminalValueLineProps) {
  const { defaultColor, skipVersion } = useTerminalScreen();
  const [labelComplete, setLabelComplete] = useState(false);
  const foregroundColor = terminal.colors[color ?? defaultColor];

  return (
    <View style={[styles.row, style]} accessibilityLabel={`${label} ${value}`}>
      <TerminalText
        text={label}
        color={color}
        onComplete={() => setLabelComplete(true)}
        numberOfLines={1}
        style={[styles.label, textStyle]}
      />
      {labelComplete ? (
        <>
          <View style={styles.dotClip}>
            <Text numberOfLines={1} ellipsizeMode="clip" style={[styles.dots, { color: foregroundColor }, textStyle]}>
              {DOTS}
            </Text>
          </View>
          <TerminalText
            text={value}
            color={color}
            typewrite={skipVersion === 0}
            showCursor={false}
            onComplete={onComplete}
            numberOfLines={1}
            style={[styles.value, textStyle]}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 30,
    flexDirection: 'row',
    alignItems: 'center',
  },
  label: {
    flexShrink: 0,
  },
  dotClip: {
    flex: 1,
    minWidth: 8,
    overflow: 'hidden',
  },
  dots: {
    fontFamily: terminal.fonts.shareTechMono,
    fontSize: terminal.fontSizes.body,
  },
  value: {
    flexShrink: 1,
    textAlign: 'right',
  },
});
