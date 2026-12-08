import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { TerminalMenuList, TerminalScreen } from '../src/components/terminal';

const items = [
  { id: 'monitor', label: 'monitor' },
  { id: 'pair', label: 'pair device' },
  { id: 'notifications', label: 'notifications' },
  { id: 'settings', label: 'settings' },
] as const;

export default function Menu() {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const currentPageId = items.some((item) => item.id === from) ? from : undefined;

  const select = (id: string) => {
    
    if (id === 'monitor') {
      router.push('/monitor' as any);
    } else if (id === 'pair') {
      router.push({ pathname: '/pair', params: { diagnostics: '1' } } as any);
    } else if (id === 'notifications') {
      router.push('/(tabs)/notifications');
    } else if (id === 'settings') {
      router.push('/(tabs)/settings');
    }
  };

  return (
    <TerminalScreen skippable={false}>
      <View style={styles.menu}>
        <TerminalMenuList
          items={items}
          initialSelectedId={currentPageId}
          onSelect={select}
          rowStyle={styles.row}
        />
      </View>
    </TerminalScreen>
  );
}

const styles = StyleSheet.create({
  menu: {
    flex: 1,
    justifyContent: 'center',
  },
  row: {
    minHeight: 52,
  },
});
