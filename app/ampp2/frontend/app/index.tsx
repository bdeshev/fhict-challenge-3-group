import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { plantsApi } from '../src/api';
import { useAuth } from '../src/context/AuthContext';
import { usePlant } from '../src/context/PlantContext';
import { TerminalButton, TerminalScreen, TerminalText } from '../src/components/terminal';

export default function Welcome() {
  const { user, loading } = useAuth();
  const { selectPlant } = usePlant();
  const router = useRouter();
  const [bootstrapping, setBootstrapping] = useState(true);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      setBootstrapping(false);
      return;
    }

    let active = true;
    setBootstrapping(true);
    plantsApi.list()
      .then((response) => {
        if (!active) return;
        const saved = response.plants.filter((plant) => Boolean(plant.deviceId));
        if (saved.length === 1) {
          selectPlant(saved[0], { firstMeetingAfterPairing: false });
          router.replace('/monitor' as any);
        } else {
          router.replace('/pair' as any);
        }
      })
      .catch(() => {
        if (active) router.replace('/pair' as any);
      });

    return () => {
      active = false;
    };
  }, [loading, user, router, selectPlant]);

  if (loading || bootstrapping) {
    return (
      <TerminalScreen>
        <TerminalText text="system >> restoring session" waiting />
      </TerminalScreen>
    );
  }

  if (user) return <Redirect href={'/pair' as any} />;

  return (
    <TerminalScreen skippable={false}>
      <View style={styles.actions}>
        <TerminalButton
          label="log in"
          align="center"
          onPress={() => router.push('/(auth)/login')}
        />
        <TerminalButton
          label="create account"
          align="center"
          onPress={() => router.push('/(auth)/register-name' as any)}
        />
      </View>
    </TerminalScreen>
  );
}

const styles = StyleSheet.create({
  actions: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
});
