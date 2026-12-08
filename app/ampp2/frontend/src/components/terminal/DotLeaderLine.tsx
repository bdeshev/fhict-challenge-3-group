import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import { terminal } from '../../theme';
import type { TerminalColorName } from '../../theme';
import { TerminalText } from './TerminalText';
import { useTerminalScreen } from './terminalContext';

const DOTS = '.'.repeat(512);

export type DotLeaderLineProps = {
  label: string;
  details?: string;
  status?: 'ok' | 'fail' | 'OK' | 'FAIL' | null;
  color?: TerminalColorName;
  typewrite?: boolean;
  charDelayMs?: number;
  statusDelayMs?: number;
  lowercase?: boolean;
  showCursor?: boolean;
  waiting?: boolean;
  onComplete?: () => void;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  dotStyle?: StyleProp<TextStyle>;
  statusStyle?: StyleProp<TextStyle>;
  testID?: string;
};

export function DotLeaderLine({
  label,
  details,
  status,
  color,
  typewrite = true,
  charDelayMs = terminal.typing.charMs,
  statusDelayMs = 0,
  lowercase = true,
  showCursor = true,
  waiting = false,
  onComplete,
  style,
  textStyle,
  dotStyle,
  statusStyle,
  testID,
}: DotLeaderLineProps) {
  const { defaultColor, skipVersion } = useTerminalScreen();
  const [contentComplete, setContentComplete] = useState(!typewrite);
  const [statusReady, setStatusReady] = useState(!typewrite);
  const [skipped, setSkipped] = useState(skipVersion > 0);
  const previousSkipVersionRef = useRef(skipVersion);
  const completionNotifiedRef = useRef(false);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const normalizedStatus = status?.toUpperCase() ?? null;
  const content = details ? `${label} ${details}` : label;
  const foregroundColor = terminal.colors[color ?? defaultColor];
  const shouldType = typewrite && !skipped;

  const clearStatusTimer = useCallback(() => {
    if (statusTimerRef.current !== null) {
      clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
  }, []);

  const notifyComplete = useCallback(() => {
    if (completionNotifiedRef.current) return;
    completionNotifiedRef.current = true;
    onCompleteRef.current?.();
  }, []);

  const completeContent = useCallback(() => {
    setContentComplete(true);
    if (!normalizedStatus && !waiting) notifyComplete();
  }, [normalizedStatus, waiting, notifyComplete]);

  useEffect(() => {
    if (previousSkipVersionRef.current === skipVersion) return;
    previousSkipVersionRef.current = skipVersion;
    setSkipped(true);
    setContentComplete(true);
    clearStatusTimer();
    setStatusReady(true);
  }, [skipVersion, clearStatusTimer]);

  useEffect(() => {
    if (!normalizedStatus) {
      if (contentComplete && !waiting) notifyComplete();
      return;
    }
    if (!contentComplete || statusReady) return;
    if (!shouldType || statusDelayMs <= 0) {
      setStatusReady(true);
      return;
    }
    statusTimerRef.current = setTimeout(() => {
      statusTimerRef.current = null;
      setStatusReady(true);
    }, statusDelayMs);
    return clearStatusTimer;
  }, [
    normalizedStatus,
    contentComplete,
    statusReady,
    shouldType,
    statusDelayMs,
    waiting,
    notifyComplete,
    clearStatusTimer,
  ]);

  useEffect(() => clearStatusTimer, [clearStatusTimer]);

  const statusVisible = normalizedStatus !== null && contentComplete && statusReady;

  return (
    <View testID={testID} style={[styles.row, style]}>
      <TerminalText
        text={content}
        color={color}
        typewrite={shouldType}
        charDelayMs={charDelayMs}
        lowercase={lowercase}
        showCursor={showCursor}
        waiting={waiting && !normalizedStatus}
        onComplete={completeContent}
        numberOfLines={1}
        ellipsizeMode="tail"
        style={[styles.content, textStyle]}
      />
      {contentComplete || !shouldType ? (
        <View style={styles.dotClip}>
          <Text
            numberOfLines={1}
            ellipsizeMode="clip"
            style={[styles.dots, { color: foregroundColor }, textStyle, dotStyle]}
          >
            {DOTS}
          </Text>
        </View>
      ) : null}
      {statusVisible ? (
        <TerminalText
          text={`[${normalizedStatus}]`}
          color={normalizedStatus === 'FAIL' ? 'red' : color}
          typewrite={shouldType}
          charDelayMs={charDelayMs}
          lowercase={false}
          showCursor={false}
          onComplete={notifyComplete}
          numberOfLines={1}
          style={[styles.status, textStyle, statusStyle]}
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
    flexWrap: 'nowrap',
  },
  content: {
    flexShrink: 1,
    minWidth: 0,
  },
  dotClip: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
  },
  dots: {
    fontFamily: terminal.fonts.shareTechMono,
    fontSize: terminal.fontSizes.body,
  },
  status: {
    flexShrink: 0,
  },
});
