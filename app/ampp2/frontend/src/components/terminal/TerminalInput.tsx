import React, { useRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import type { StyleProp, TextInputInstance, TextInputProps, TextStyle, ViewStyle } from 'react-native';
import { terminal } from '../../theme';
import type { TerminalColorName } from '../../theme';
import { TerminalText } from './TerminalText';
import { useTerminalScreen } from './terminalContext';

export type TerminalInputProps = Omit<TextInputProps, 'style'> & {
  prefix: string;
  typewriterPrefix?: boolean;
  lowercasePrefix?: boolean;
  prefixCharDelayMs?: number;
  onPrefixComplete?: () => void;
  error?: string;
  color?: TerminalColorName;
  style?: StyleProp<TextStyle>;
  rowStyle?: StyleProp<ViewStyle>;
  prefixStyle?: StyleProp<TextStyle>;
  errorStyle?: StyleProp<TextStyle>;
};

export function TerminalInput({
  prefix,
  typewriterPrefix = true,
  lowercasePrefix = true,
  prefixCharDelayMs = terminal.typing.charMs,
  onPrefixComplete,
  error,
  color,
  style,
  rowStyle,
  prefixStyle,
  errorStyle,
  autoCapitalize = 'none',
  autoCorrect = false,
  placeholderTextColor,
  ...inputProps
}: TerminalInputProps) {
  const inputRef = useRef<TextInputInstance>(null);
  const { defaultColor } = useTerminalScreen();
  const resolvedColor = terminal.colors[color ?? defaultColor];

  return (
    <View>
      <Pressable
        accessible={false}
        onPress={() => inputRef.current?.focus()}
        style={[styles.row, rowStyle]}
      >
        <TerminalText
          text={prefix}
          color={color}
          typewrite={typewriterPrefix}
          charDelayMs={prefixCharDelayMs}
          lowercase={lowercasePrefix}
          showCursor={typewriterPrefix}
          onComplete={onPrefixComplete}
          style={prefixStyle}
        />
        <TextInput
          {...inputProps}
          ref={inputRef}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          placeholderTextColor={placeholderTextColor ?? resolvedColor}
          selectionColor={resolvedColor}
          style={[styles.input, { color: resolvedColor }, style]}
        />
      </Pressable>
      {error ? (
        <TerminalText
          text={error}
          color="red"
          style={[styles.error, errorStyle]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    minHeight: 44,
    margin: 0,
    paddingHorizontal: 0,
    paddingVertical: 0,
    fontFamily: terminal.fonts.shareTechMono,
    fontSize: terminal.fontSizes.body,
  },
  error: {
    marginTop: 4,
    fontSize: terminal.fontSizes.small,
  },
});
