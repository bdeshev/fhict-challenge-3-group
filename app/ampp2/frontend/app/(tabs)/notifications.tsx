import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { notificationsApi, settingsApi } from '../../src/api';
import { registerPush } from '../../src/push';
import type { Notification, Settings } from '../../src/types';
import { terminal } from '../../src/theme';
import {
  TerminalButton,
  TerminalLines,
  TerminalScreen,
  TerminalText,
} from '../../src/components/terminal';

function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : 'notifications unavailable';
}

function NotificationItem({
  item,
  onTyped,
  onRead,
}: {
  item: Notification;
  onTyped: () => void;
  onRead: (id: number) => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${item.message}`}
      onPress={() => onRead(item.id)}
      style={[styles.notification, item.read ? styles.readNotification : null]}
    >
      <TerminalLines
        lines={[
          { id: `${item.id}-type`, text: `! ${item.type}`, color: item.type === 'warning' ? 'red' : 'blue' },
          { id: `${item.id}-message`, text: `${item.title}: ${item.message}` },
          { id: `${item.id}-timestamp`, text: `${item.createdAt} · ${item.read ? 'read' : 'unread'}`, style: styles.timestamp },
        ]}
        onComplete={onTyped}
      />
    </Pressable>
  );
}

export default function NotificationsScreen() {
  const router = useRouter();
  const [items, setItems] = useState<Notification[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [errorComplete, setErrorComplete] = useState(false);
  const [headerComplete, setHeaderComplete] = useState(false);
  const [historyHeaderComplete, setHistoryHeaderComplete] = useState(false);
  const [visibleCount, setVisibleCount] = useState(0);

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    setErrorComplete(false);
    try {
      const [notificationResponse, settingsResponse] = await Promise.all([
        notificationsApi.list(),
        settingsApi.get(),
      ]);
      setItems(notificationResponse.notifications);
      setSettings(settingsResponse.settings);
    } catch (caught) {
      setError(messageFrom(caught));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  const toggleWarning = async () => {
    if (!settings || saving) return;
    const enabled = !settings.notificationsEnabled;
    setSaving(true);
    setError('');
    try {
      const response = await settingsApi.update({ notificationsEnabled: enabled });
      setSettings(response.settings);
      if (enabled) await registerPush();
    } catch (caught) {
      setError(messageFrom(caught));
    } finally {
      setSaving(false);
    }
  };

  const markRead = async (id: number) => {
    try {
      const response = await notificationsApi.markRead(id);
      setItems((current) => current.map((item) => item.id === id ? response.notification : item));
      setError('');
    } catch (caught) {
      setError(messageFrom(caught));
    }
  };

  return (
    <TerminalScreen>
      <TerminalButton label="menu" align="left" onPress={() => router.push({ pathname: '/menu', params: { from: 'notifications' } } as any)} />
      <TerminalText text="system >> notifications" onComplete={() => setHeaderComplete(true)} />
      {headerComplete && loading ? <TerminalText text="system >> loading alerts" waiting /> : null}
      {headerComplete && settings ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`warning notifications ${settings.notificationsEnabled ? 'on' : 'off'}`}
          accessibilityState={{ busy: saving }}
          disabled={saving}
          onPress={toggleWarning}
          style={({ pressed }) => [styles.toggleRow, pressed ? styles.pressed : null]}
        >
          <Text style={styles.toggleLabel}>WARNING</Text>
          <Text style={styles.toggleValue}>[{settings.notificationsEnabled ? 'ON' : 'OFF'}]</Text>
        </Pressable>
      ) : null}
      {headerComplete && settings ? (
        <TerminalText
          text="system >> alert history"
          onComplete={() => setHistoryHeaderComplete(true)}
          style={styles.historyHeader}
        />
      ) : null}
      {historyHeaderComplete && items.length > 0 ? (
        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.listContent}
          refreshControl={(
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              tintColor={terminal.colors.blue}
              colors={[terminal.colors.blue]}
            />
          )}
        >
          {items.slice(0, visibleCount + 1).map((item, index) => (
            <NotificationItem
              key={item.id}
              item={item}
              onTyped={() => {
                if (index === visibleCount) setVisibleCount((count) => Math.min(count + 1, items.length - 1));
              }}
              onRead={markRead}
            />
          ))}
        </ScrollView>
      ) : null}
      {historyHeaderComplete && !loading && items.length === 0 ? <TerminalText text="system >> no alerts" /> : null}
      {headerComplete && error ? <TerminalText text={`! ${error}`} color="red" onComplete={() => setErrorComplete(true)} /> : null}
      {headerComplete && errorComplete && !settings && !loading && error ? (
        <TerminalButton label="retry" align="right" onPress={() => void load()} />
      ) : null}
    </TerminalScreen>
  );
}

const styles = StyleSheet.create({
  toggleRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toggleLabel: {
    color: terminal.colors.blue,
    fontFamily: terminal.fonts.shareTechMono,
    fontSize: terminal.fontSizes.body,
  },
  toggleValue: {
    color: terminal.colors.blue,
    fontFamily: terminal.fonts.shareTechMono,
    fontSize: terminal.fontSizes.body,
  },
  pressed: {
    opacity: terminal.unselectedOpacity,
  },
  historyHeader: {
    marginTop: 20,
  },
  list: {
    flex: 1,
    marginTop: 8,
  },
  listContent: {
    paddingBottom: 20,
  },
  notification: {
    minHeight: 44,
    paddingVertical: 8,
  },
  readNotification: {
    opacity: terminal.unselectedOpacity,
  },
  timestamp: {
    fontSize: terminal.fontSizes.body,
  },
});
