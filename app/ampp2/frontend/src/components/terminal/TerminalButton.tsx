import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { PressableProps, StyleProp, TextStyle, ViewStyle } from 'react-native';
import { terminal } from '../../theme';
import type { TerminalColorName } from '../../theme';
import { useTerminalScreen } from './terminalContext';

export type TerminalButtonProps = Omit<PressableProps, 'children' | 'style' | 'disabled' | 'onPress'> & {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  align?: 'left' | 'center' | 'right';
  color?: TerminalColorName;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

export function TerminalButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  align = 'left',
  color,
  style,
  textStyle,
  ...pressableProps
}: TerminalButtonProps) {
  const { defaultColor } = useTerminalScreen();
  const resolvedColor = terminal.colors[color ?? defaultColor];
  const unavailable = disabled || loading;
  const alignment = align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start';

  return (
    <Pressable
      {...pressableProps}
      accessibilityRole="button"
      accessibilityLabel={pressableProps.accessibilityLabel ?? label}
      accessibilityState={{ disabled: unavailable, busy: loading }}
      disabled={unavailable}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { alignItems: alignment, alignSelf: alignment },
        unavailable && { opacity: terminal.disabledOpacity },
        pressed && !unavailable && { opacity: terminal.unselectedOpacity },
        style,
      ]}
    >
      <Text
        numberOfLines={1}
        style={[styles.label, { color: resolvedColor, textAlign: align }, textStyle]}
      >
        [ {label.trim().toUpperCase()} ]
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 8,
  },
  label: {
    fontFamily: terminal.fonts.shareTechMono,
    fontSize: terminal.fontSizes.body,
  },
});
