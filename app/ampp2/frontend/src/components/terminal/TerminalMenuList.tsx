import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import { terminal } from '../../theme';
import { useTerminalScreen } from './terminalContext';

export type TerminalMenuItem = {
  id: string;
  label: string;
  disabled?: boolean;
};

export type TerminalMenuListProps = {
  items: readonly TerminalMenuItem[];
  onSelect: (id: string, item: TerminalMenuItem) => void;
  onChange?: (id: string, item: TerminalMenuItem) => void;
  selectedId?: string;
  initialSelectedId?: string;
  flashMs?: number;
  style?: StyleProp<ViewStyle>;
  rowStyle?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

export function TerminalMenuList({
  items,
  onSelect,
  onChange,
  selectedId,
  initialSelectedId,
  flashMs = 140,
  style,
  rowStyle,
  textStyle,
}: TerminalMenuListProps) {
  const { defaultColor, variant } = useTerminalScreen();
  const [activeId, setActiveId] = useState<string | undefined>(selectedId ?? initialSelectedId);
  const [flashId, setFlashId] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const foregroundColor = terminal.colors[defaultColor];
  const backgroundColor = variant === 'boot' ? terminal.colors.blue : terminal.colors.white;

  useEffect(() => {
    if (selectedId !== undefined) setActiveId(selectedId);
  }, [selectedId]);

  useEffect(() => () => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
  }, []);

  const selectItem = (item: TerminalMenuItem) => {
    if (item.disabled || flashId !== null) return;
    setActiveId(item.id);
    onChange?.(item.id, item);
    setFlashId(item.id);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setFlashId(null);
      onSelect(item.id, item);
    }, Math.max(0, flashMs));
  };

  return (
    <View style={style}>
      {items.map((item) => {
        const selected = item.id === activeId;
        const flashing = item.id === flashId;
        const disabled = item.disabled || flashId !== null;
        const itemColor = flashing ? backgroundColor : foregroundColor;
        return (
          <Pressable
            key={item.id}
            accessibilityRole="menuitem"
            accessibilityLabel={item.label}
            accessibilityState={{ selected, disabled, busy: flashing }}
            disabled={disabled}
            onPress={() => selectItem(item)}
            style={({ pressed }) => [
              styles.row,
              !selected && { opacity: terminal.unselectedOpacity },
              item.disabled && { opacity: terminal.disabledOpacity },
              pressed && !disabled && { opacity: terminal.unselectedOpacity },
              flashing && { backgroundColor: foregroundColor, opacity: 1 },
              rowStyle,
            ]}
          >
            <Text style={[styles.marker, { color: itemColor }, textStyle]}>{selected ? '>' : ' '}</Text>
            <Text numberOfLines={1} style={[styles.label, { color: itemColor }, textStyle]}>
              {item.label.toUpperCase()}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
  },
  marker: {
    width: 20,
    fontFamily: terminal.fonts.shareTechMono,
    fontSize: terminal.fontSizes.body,
  },
  label: {
    flex: 1,
    fontFamily: terminal.fonts.shareTechMono,
    fontSize: terminal.fontSizes.body,
  },
});
