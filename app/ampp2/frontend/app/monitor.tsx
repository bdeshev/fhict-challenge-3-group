import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { plantsApi } from '../src/api';
import { useAuth } from '../src/context/AuthContext';
import { usePlant } from '../src/context/PlantContext';
import { terminal } from '../src/theme';
import type { PlantStatus } from '../src/types';
import {
  AmpFace,
  TerminalButton,
  TerminalLines,
  TerminalScreen,
  TerminalText,
  TerminalValueLine,
} from '../src/components/terminal';
import type { TerminalLine } from '../src/components/terminal';

function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : 'status check failed';
}

export default function Monitor() {
  const router = useRouter();
  const { user } = useAuth();
  const {
    selectedPlant,
    updatePlant,
    firstMeetingAfterPairing,
    setFirstMeetingAfterPairing,
  } = usePlant();
  const [status, setStatus] = useState<PlantStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [textComplete, setTextComplete] = useState(false);
  const [watering, setWatering] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [checking, setChecking] = useState(false);
  const [checkPercent, setCheckPercent] = useState(0);
  const [screen, setScreen] = useState<'monitor' | 'details'>('monitor');
  const [visibleCount, setVisibleCount] = useState(0);
  const showDetails = screen === 'details';
  const plantId = selectedPlant?.id;
  const requestIdRef = useRef(0);
  const checkLoadedRef = useRef(false);
  const focusedPlantRef = useRef<number | undefined>(undefined);
  const focusedRef = useRef(false);

  const load = useCallback(async (initial = false) => {
    if (!plantId) return;
    const requestId = ++requestIdRef.current;
    if (initial) {
      setLoading(true);
      setTextComplete(false);
    }
    try {
      const next = await plantsApi.status(plantId);
      if (requestId !== requestIdRef.current) return;
      setStatus(next);
      updatePlant(next.plant);
      setError('');
    } catch (caught) {
      if (requestId === requestIdRef.current) setError(messageFrom(caught));
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [plantId, updatePlant]);

  useEffect(() => {
    if (!checking || !plantId) return;
    let active = true;
    checkLoadedRef.current = false;

    const interval = setInterval(() => {
      setCheckPercent((current) => {
        const ceiling = checkLoadedRef.current ? 100 : 95;
        if (current >= ceiling) return current;
        return Math.min(ceiling, current + 2 + Math.floor(Math.random() * 3));
      });
    }, 30);

    plantsApi.status(plantId)
      .then((next) => {
        if (!active) return;
        setStatus(next);
        updatePlant(next.plant);
        setError('');
        checkLoadedRef.current = true;
      })
      .catch((caught) => {
        if (!active) return;
        setError(messageFrom(caught));
        setChecking(false);
        setCheckPercent(0);
      });

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [checking, plantId, updatePlant]);

  useEffect(() => {
    if (checking && checkPercent >= 100) {
      setChecking(false);
      setCheckPercent(0);
    }
  }, [checking, checkPercent]);

  useFocusEffect(useCallback(() => {
    focusedRef.current = true;
    requestIdRef.current += 1;
    const plantChanged = focusedPlantRef.current !== plantId;
    focusedPlantRef.current = plantId;
    if (plantChanged) {
      setStatus(null);
      setLoading(true);
      setError('');
      setTextComplete(false);
      setActionMessage('');
      setScreen('monitor');
      setVisibleCount(0);
    }
    void load(plantChanged);
    const interval = setInterval(() => void load(), 5000);
    return () => {
      focusedRef.current = false;
      requestIdRef.current += 1;
      clearInterval(interval);
    };
  }, [load]));

  useEffect(() => () => setFirstMeetingAfterPairing(false), [setFirstMeetingAfterPairing]);

  const rows = useMemo(() => {
    if (!status) return [];
    const desired = status.configuration.desired;
    return [
      { id: 'moisture', label: 'moisture', value: status.plant.moisture === null ? 'unavailable' : `${status.plant.moisture.toFixed(1)}%` },
      { id: 'threshold', label: 'threshold', value: `${desired.threshold}%` },
      { id: 'pump', label: 'pump', value: status.plant.isWatering ? 'on' : 'off' },
      { id: 'watering', label: 'watering', value: status.watering.possible ? 'ready' : status.watering.reason ?? 'unavailable' },
      { id: 'mode', label: 'mode', value: desired.autoMode ? 'auto' : 'manual' },
      { id: 'burst', label: 'burst', value: `${desired.burstMs} ms` },
      { id: 'soak', label: 'soak', value: `${desired.soakMs} ms` },
      { id: 'max-bursts', label: 'max bursts', value: String(desired.maxBursts) },
      { id: 'configuration', label: 'configuration', value: status.configuration.synced ? `synced rev ${desired.revision}` : `sync pending rev ${desired.revision}` },
      { id: 'applied-revision', label: 'applied revision', value: status.configuration.applied ? String(status.configuration.applied.revision) : 'not reported' },
      { id: 'device', label: 'device', value: status.device.deviceId ?? 'unassigned' },
      { id: 'connection', label: 'connection', value: status.device.online ? 'online' : 'offline' },
      { id: 'last-seen', label: 'last seen', value: status.device.lastSeenAt ?? 'never' },
      { id: 'pending-command', label: 'pending command', value: status.device.pendingCommand ? `#${status.device.pendingCommand.id} ${status.device.pendingCommand.status}` : 'none' },
      { id: 'last-watered', label: 'last watered', value: status.plant.lastWateredAt ?? 'never' },
    ];
  }, [status]);

  const warningCount = status?.warnings.length ?? 0;
  const hasProblems = warningCount > 0;
  const canWater = Boolean(status?.watering.possible);
  const ampLine = hasProblems
    ? "amp >> i'm not feeling great."
    : firstMeetingAfterPairing
      ? `amp >> hi ${user?.username ?? ''}, i'm amp. how are you?`
      : 'amp >> doing alright. all good here.';

  const lines = useMemo<TerminalLine[]>(() => {
    if (!status) return [];
    const next: TerminalLine[] = [
      { id: 'amp-line', text: ampLine, containerStyle: styles.ampLine },
      { id: 'warning-count', text: `${warningCount} ${warningCount === 1 ? 'warning' : 'warnings'}` },
      ...status.warnings.map((warning) => ({
        id: `warning-${warning.key}`,
        text: `! ${warning.key} ${warning.state}`,
        color: 'red' as const,
      })),
    ];
    if (actionMessage) {
      next.push({
        id: actionMessage.startsWith('!') ? 'watering-error' : 'watering-result',
        text: actionMessage,
        color: actionMessage.startsWith('!') ? 'red' : 'blue',
      });
    }
    if (error) next.push({ id: 'polling-error', text: `! ${error}`, color: 'red' });
    return next;
  }, [status, ampLine, warningCount, actionMessage, error]);

  const checkStatus = () => {
    if (!plantId || checking) return;
    checkLoadedRef.current = false;
    setChecking(true);
    setCheckPercent(0);
    setError('');
    setActionMessage('');
    setScreen('monitor');
    setVisibleCount(0);
  };

  const water = async () => {
    if (!plantId || !canWater) return;
    setWatering(true);
    setActionMessage('');
    try {
      const response = await plantsApi.water(plantId);
      if (!focusedRef.current || focusedPlantRef.current !== plantId) return;
      updatePlant(response.plant);
      checkStatus();
      setActionMessage(`system >> ${response.message}`);
    } catch (caught) {
      setActionMessage(`! ${messageFrom(caught)}`);
    } finally {
      setWatering(false);
    }
  };

  const toggleDetails = () => {
    if (!showDetails) setVisibleCount(0);
    setScreen((current) => current === 'details' ? 'monitor' : 'details');
  };

  const actionsReady = showDetails || textComplete;
  const menu = (
    <View style={styles.topBar}>
      <TerminalButton label="menu" align="left" onPress={() => router.push({ pathname: '/menu', params: { from: 'monitor' } } as any)} />
    </View>
  );

  if (!selectedPlant || !user) return <Redirect href={'/pair' as any} />;

  if (loading && !status) {
    return (
      <TerminalScreen>
        {menu}
        <TerminalText text="system >> checking status" waiting />
      </TerminalScreen>
    );
  }

  if (!status) {
    return (
      <TerminalScreen>
        {menu}
        <TerminalText text={`! ${error || 'status unavailable'}`} color="red" onComplete={() => setTextComplete(true)} />
        <View style={styles.spacer} />
        {textComplete ? <TerminalButton label="retry" align="center" onPress={() => void load(true)} /> : null}
      </TerminalScreen>
    );
  }

  return (
    <TerminalScreen>
      {menu}
      <View style={styles.screenArea}>
        {showDetails ? (
          <ScrollView style={styles.detailsList} contentContainerStyle={styles.detailsContent}>
            {rows.slice(0, visibleCount + 1).map((row, index) => (
              <TerminalValueLine
                key={row.id}
                label={row.label}
                value={row.value}
                onComplete={() => {
                  if (index === visibleCount) setVisibleCount((count) => Math.min(count + 1, rows.length - 1));
                }}
              />
            ))}
            {error ? <TerminalText text={`! ${error}`} color="red" /> : null}
          </ScrollView>
        ) : (
          <>
            <View style={styles.faceContainer}>
              <AmpFace variant={hasProblems ? 'sad' : 'happy'} size={112} style={checking ? styles.invisible : undefined} />
              {checking ? (
                <View style={styles.progressOverlay}>
                  <Text style={styles.progress}>{checkPercent}</Text>
                </View>
              ) : null}
            </View>
            <TerminalLines
              lines={lines}
              style={[styles.dialog, checking && styles.invisible]}
              onCompletionChange={setTextComplete}
            />
          </>
        )}
      </View>
      <View style={styles.bottomBar}>
        {actionsReady && !checking ? (
          <TerminalButton
            label={showDetails ? 'summary' : 'details'}
            align="center"
            style={styles.actionButton}
            onPress={toggleDetails}
          />
        ) : null}
        {actionsReady && !checking ? (
          <TerminalButton
            label="water"
            align="center"
            loading={watering}
            disabled={!canWater}
            accessibilityHint={status?.watering.reason ?? undefined}
            style={styles.actionButton}
            onPress={water}
          />
        ) : null}
      </View>
    </TerminalScreen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  screenArea: {
    flex: 1,
  },
  faceContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progress: {
    color: terminal.colors.blue,
    fontFamily: terminal.fonts.minecraft,
    fontSize: 96,
    lineHeight: 110,
  },
  invisible: {
    opacity: 0,
  },
  ampLine: {
    marginBottom: 20,
  },
  dialog: {
    minHeight: 88,
    justifyContent: 'flex-end',
    marginBottom: 40,
  },
  detailsList: {
    flex: 1,
    marginTop: 8,
  },
  detailsContent: {
    paddingBottom: 16,
  },
  bottomBar: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actionButton: {
    alignSelf: 'center',
  },
  spacer: {
    flex: 1,
  },
});
