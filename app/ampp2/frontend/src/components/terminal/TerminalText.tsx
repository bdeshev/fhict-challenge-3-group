import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import type { StyleProp, TextProps, TextStyle } from 'react-native';
import { terminal } from '../../theme';
import type { TerminalColorName } from '../../theme';
import { useTerminalScreen } from './terminalContext';

export type TerminalTextProps = Omit<TextProps, 'children' | 'style'> & {
  text: string;
  color?: TerminalColorName;
  style?: StyleProp<TextStyle>;
  cursorStyle?: StyleProp<TextStyle>;
  typewrite?: boolean;
  charDelayMs?: number;
  lowercase?: boolean;
  showCursor?: boolean;
  waiting?: boolean;
  onComplete?: () => void;
};

export function TerminalText({
  text,
  color,
  style,
  cursorStyle,
  typewrite = true,
  charDelayMs = terminal.typing.charMs,
  lowercase = true,
  showCursor = true,
  waiting = false,
  onComplete,
  ...textProps
}: TerminalTextProps) {
  const { defaultColor, skipVersion } = useTerminalScreen();
  const normalizedText = lowercase ? text.toLowerCase() : text;
  const shouldType = typewrite && skipVersion === 0;
  const charDelay = Math.min(
    terminal.typing.maxCharMs,
    Math.max(terminal.typing.minCharMs, charDelayMs),
  );

  const latestTextRef = useRef(normalizedText);
  const charDelayRef = useRef(charDelay);
  const onCompleteRef = useRef(onComplete);
  const completedRef = useRef(!shouldType);
  const completionNotifiedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousSkipVersionRef = useRef(skipVersion);

  latestTextRef.current = normalizedText;
  charDelayRef.current = charDelay;
  onCompleteRef.current = onComplete;

  const [displayedText, setDisplayedText] = useState(shouldType ? '' : normalizedText);
  const [isComplete, setIsComplete] = useState(!shouldType);
  const [cursorVisible, setCursorVisible] = useState(true);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const finish = useCallback(() => {
    clearTimer();
    completedRef.current = true;
    setDisplayedText(latestTextRef.current);
    setIsComplete(true);
    if (!completionNotifiedRef.current) {
      completionNotifiedRef.current = true;
      onCompleteRef.current?.();
    }
  }, [clearTimer]);

  useEffect(() => {
    if (!shouldType || completedRef.current) {
      if (!shouldType) finish();
      return;
    }

    if (latestTextRef.current.length === 0) {
      finish();
      return;
    }

    let characterCount = 0;
    setDisplayedText('');
    setIsComplete(false);

    const typeNextCharacter = () => {
      characterCount += 1;
      const currentText = latestTextRef.current;
      setDisplayedText(currentText.slice(0, characterCount));
      if (characterCount >= currentText.length) {
        finish();
        return;
      }
      timerRef.current = setTimeout(typeNextCharacter, charDelayRef.current);
    };

    timerRef.current = setTimeout(typeNextCharacter, charDelayRef.current);
    return clearTimer;
  }, [shouldType, finish, clearTimer]);

  useEffect(() => {
    if (previousSkipVersionRef.current === skipVersion) return;
    previousSkipVersionRef.current = skipVersion;
    if (!completedRef.current) finish();
  }, [skipVersion, finish]);

  const cursorActive = showCursor && (!isComplete || waiting);
  useEffect(() => {
    setCursorVisible(true);
    if (!cursorActive) return;
    const interval = setInterval(() => {
      setCursorVisible((visible) => !visible);
    }, terminal.typing.cursorBlinkMs);
    return () => clearInterval(interval);
  }, [cursorActive]);

  return (
    <Text
      {...textProps}
      accessibilityLabel={textProps.accessibilityLabel ?? normalizedText}
      style={[styles.text, { color: terminal.colors[color ?? defaultColor] }, style]}
    >
      {isComplete ? normalizedText : displayedText}
      {cursorActive ? (
        <Text style={[cursorStyle, { opacity: cursorVisible ? 1 : 0 }]}>█</Text>
      ) : null}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: {
    fontFamily: terminal.fonts.shareTechMono,
    fontSize: terminal.fontSizes.body,
  },
});
