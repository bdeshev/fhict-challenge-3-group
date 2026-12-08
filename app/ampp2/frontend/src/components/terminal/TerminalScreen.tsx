import React, { useCallback, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { GestureResponderEvent, StyleProp, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Edge } from 'react-native-safe-area-context';
import { terminal } from '../../theme';
import { TerminalScreenContext } from './terminalContext';
import type { TerminalScreenContextValue, TerminalScreenVariant } from './terminalContext';

const allEdges: Edge[] = ['top', 'right', 'bottom', 'left'];

export type TerminalScreenProps = {
  children: ReactNode;
  variant?: TerminalScreenVariant;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  edges?: Edge[];
  skippable?: boolean;
  onSkip?: () => void;
  testID?: string;
};

export function TerminalScreen({
  children,
  variant = 'default',
  style,
  contentStyle,
  edges = allEdges,
  skippable = true,
  onSkip,
  testID,
}: TerminalScreenProps) {
  const [skipVersion, setSkipVersion] = useState(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const backgroundColor = variant === 'boot' ? terminal.colors.blue : terminal.colors.white;
  const defaultColor = variant === 'boot' ? 'white' : 'blue';

  const requestSkip = useCallback(() => {
    if (!skippable) return;
    setSkipVersion((version) => version + 1);
    onSkip?.();
  }, [skippable, onSkip]);

  const handleTouchStart = useCallback((event: GestureResponderEvent) => {
    if (!skippable) return;
    const { pageX, pageY } = event.nativeEvent;
    touchStartRef.current = { x: pageX, y: pageY };
  }, [skippable]);

  const handleTouchMove = useCallback((event: GestureResponderEvent) => {
    if (!skippable) return;
    const start = touchStartRef.current;
    if (!start) return;
    const { pageX, pageY } = event.nativeEvent;
    const dx = pageX - start.x;
    const dy = pageY - start.y;
    if (dx * dx + dy * dy > 144) {
      touchStartRef.current = null;
    }
  }, [skippable]);

  const handleTouchEnd = useCallback((event: GestureResponderEvent) => {
    if (!skippable) return;
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const { pageX, pageY } = event.nativeEvent;
    const dx = pageX - start.x;
    const dy = pageY - start.y;
    if (dx * dx + dy * dy > 144) return;
    requestSkip();
  }, [requestSkip, skippable]);

  const handleTouchCancel = useCallback(() => {
    touchStartRef.current = null;
  }, []);

  const contextValue = useMemo<TerminalScreenContextValue>(() => ({
    variant,
    defaultColor,
    skipVersion,
    requestSkip,
  }), [variant, defaultColor, skipVersion, requestSkip]);

  return (
    <TerminalScreenContext.Provider value={contextValue}>
      <View
        accessible={false}
        testID={testID}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        style={[styles.root, { backgroundColor }, style]}
      >
        <SafeAreaView edges={edges} style={[styles.safeArea, { backgroundColor }]}>
          <View style={[styles.content, contentStyle]}>{children}</View>
        </SafeAreaView>
      </View>
    </TerminalScreenContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: terminal.padding.horizontal,
    paddingVertical: terminal.padding.vertical,
  },
});
