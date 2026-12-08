import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import { terminal } from '../../theme';
import type { TerminalColorName } from '../../theme';
import { TerminalText } from './TerminalText';
import { useTerminalScreen } from './terminalContext';

export type TerminalLine = {
  id: string;
  text: string;
  color?: TerminalColorName;
  style?: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  typewrite?: boolean;
  charDelayMs?: number;
  lowercase?: boolean;
  showCursor?: boolean;
  waiting?: boolean;
  testID?: string;
};

export type TerminalLinesProps = {
  lines: readonly TerminalLine[];
  color?: TerminalColorName;
  textStyle?: StyleProp<TextStyle>;
  charDelayMs?: number;
  showCursor?: boolean;
  style?: StyleProp<ViewStyle>;
  onLineComplete?: (id: string) => void;
  onComplete?: () => void;
  onCompletionChange?: (complete: boolean) => void;
};

export function TerminalLines({
  lines,
  color,
  textStyle,
  charDelayMs = terminal.typing.charMs,
  showCursor = true,
  style,
  onLineComplete,
  onComplete,
  onCompletionChange,
}: TerminalLinesProps) {
  const { skipVersion } = useTerminalScreen();
  const [completedIds, setCompletedIds] = useState<ReadonlySet<string>>(() => new Set());
  const completedIdsRef = useRef<ReadonlySet<string>>(completedIds);
  const linesRef = useRef(lines);
  const onLineCompleteRef = useRef(onLineComplete);
  const onCompleteRef = useRef(onComplete);
  const onCompletionChangeRef = useRef(onCompletionChange);
  const previousSkipVersionRef = useRef(skipVersion);
  const wasCompleteRef = useRef(false);

  linesRef.current = lines;
  onLineCompleteRef.current = onLineComplete;
  onCompleteRef.current = onComplete;
  onCompletionChangeRef.current = onCompletionChange;

  const completeLines = useCallback((ids: readonly string[]) => {
    const newIds = ids.filter((id) => !completedIdsRef.current.has(id));
    if (newIds.length === 0) return;
    const next = new Set(completedIdsRef.current);
    newIds.forEach((id) => next.add(id));
    completedIdsRef.current = next;
    setCompletedIds(next);
    newIds.forEach((id) => onLineCompleteRef.current?.(id));
  }, []);

  const completeLine = useCallback((id: string) => {
    completeLines([id]);
  }, [completeLines]);

  useEffect(() => {
    if (previousSkipVersionRef.current === skipVersion) return;
    previousSkipVersionRef.current = skipVersion;
    completeLines(linesRef.current.map((line) => line.id));
  }, [skipVersion, completeLines]);

  useEffect(() => {
    const currentIds = new Set(lines.map((line) => line.id));
    const retained = new Set([...completedIdsRef.current].filter((id) => currentIds.has(id)));
    if (retained.size === completedIdsRef.current.size) return;
    completedIdsRef.current = retained;
    setCompletedIds(retained);
  }, [lines]);

  const activeIndex = lines.findIndex((line) => !completedIds.has(line.id));
  const allLinesComplete = activeIndex === -1;

  useEffect(() => {
    onCompletionChangeRef.current?.(allLinesComplete);
    if (!allLinesComplete) {
      wasCompleteRef.current = false;
      return;
    }
    if (!wasCompleteRef.current) {
      wasCompleteRef.current = true;
      onCompleteRef.current?.();
    }
  }, [allLinesComplete]);

  return (
    <View style={style}>
      {lines.map((line, index) => {
        const isComplete = completedIds.has(line.id);
        if (!isComplete && index !== activeIndex) return null;
        return (
          <View key={line.id} style={line.containerStyle}>
            <TerminalText
              testID={line.testID}
              text={line.text}
              color={line.color ?? color}
              style={[textStyle, line.style]}
              typewrite={!isComplete && line.typewrite !== false}
              charDelayMs={line.charDelayMs ?? charDelayMs}
              lowercase={line.lowercase}
              showCursor={line.showCursor ?? showCursor}
              waiting={line.waiting}
              onComplete={() => completeLine(line.id)}
            />
          </View>
        );
      })}
    </View>
  );
}
