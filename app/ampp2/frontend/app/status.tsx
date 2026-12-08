import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { plantsApi } from '../src/api';
import { usePlant } from '../src/context/PlantContext';
import { terminal } from '../src/theme';
import { TerminalButton, TerminalScreen, TerminalText } from '../src/components/terminal';

function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : 'status check failed';
}

export default function StatusCheck() {
  const router = useRouter();
  const { selectedPlant, updatePlant } = usePlant();
  const [requestVersion, setRequestVersion] = useState(0);
  const [percent, setPercent] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [errorComplete, setErrorComplete] = useState(false);

  useEffect(() => {
    if (!selectedPlant) return;
    let active = true;
    let requestComplete = false;
    setPercent(0);
    setLoaded(false);
    setError('');
    setErrorComplete(false);

    const interval = setInterval(() => {
      if (!active) return;
      setPercent((current) => {
        const ceiling = requestComplete ? 100 : 95;
        if (current >= ceiling) return current;
        return Math.min(ceiling, current + 1 + Math.floor(Math.random() * 3));
      });
    }, 40);

    plantsApi.status(selectedPlant.id)
      .then((status) => {
        if (!active) return;
        updatePlant(status.plant);
        requestComplete = true;
        setLoaded(true);
      })
      .catch((caught) => {
        if (!active) return;
        clearInterval(interval);
        setError(messageFrom(caught));
      });

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [selectedPlant?.id, requestVersion, updatePlant]);

  useEffect(() => {
    if (loaded && percent >= 100 && !error) router.replace('/monitor' as any);
  }, [loaded, percent, error, router]);

  if (!selectedPlant) return <Redirect href={'/pair' as any} />;

  return (
    <TerminalScreen>
      <TerminalButton label="back" align="left" onPress={() => router.replace('/monitor' as any)} />
      <TerminalText text="system >> checking status" />
      <View style={styles.progressContainer}>
        <Text style={styles.progress}>{percent}</Text>
      </View>
      {error ? (
        <TerminalText
          text={`! ${error}`}
          color="red"
          onComplete={() => setErrorComplete(true)}
        />
      ) : null}
      {errorComplete ? (
        <TerminalButton
          label="retry"
          align="right"
          onPress={() => setRequestVersion((version) => version + 1)}
        />
      ) : null}
    </TerminalScreen>
  );
}

const styles = StyleSheet.create({
  progressContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progress: {
    color: terminal.colors.blue,
    fontFamily: terminal.fonts.minecraft,
    fontSize: 96,
    lineHeight: 110,
  },
});
