import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { pairingApi, plantsApi } from '../src/api';
import { usePlant } from '../src/context/PlantContext';
import type { PairingSession, PairingStep } from '../src/types';
import { bootTiming } from '../src/theme';
import {
  DotLeaderLine,
  TerminalButton,
  TerminalScreen,
  TerminalText,
  useTerminalScreen,
} from '../src/components/terminal';

type Section = keyof typeof bootTiming.sections;
type Entry = {
  id: string;
  section: Section;
  label: string;
  status?: 'ok' | 'fail' | null;
  waiting?: boolean;
  color?: 'white' | 'red';
  leader?: boolean;
  spaced?: boolean;
  delayStatus?: boolean;
};

function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : 'pairing status unavailable';
}

function stepLabel(step: PairingStep) {
  const values = step.value?.split(';') ?? [];
  const first = values[0];
  switch (step.key) {
    case 'gateway_serial':
      return `init esp32_gateway${first ? ` ${first} baud` : ''}`;
    case 'wifi':
      return `init wifi${first ? ` ${first}` : ''}`;
    case 'uno_link':
      return `init uno_link${first ? ` ${first} baud` : ''}`;
    case 'soil_sensor':
      return `init soil_sensor${first ? ` (pin ${first})` : ''}`;
    case 'pump_relay':
      return `init pump_relay${first ? ` (pin ${first})` : ''}`;
    case 'calibration':
      return 'calibrating soil_sensor';
    case 'configuration':
      return 'syncing configuration';
  }
}

function entriesFor(session: PairingSession): Entry[] {
  const entries: Entry[] = [
    { id: 'pairing', section: 'header', label: `pairing ${session.deviceId}...` },
    {
      id: 'connecting',
      section: 'header',
      label: `connecting ${session.connection.host} --v${session.connection.version}`,
    },
    {
      id: 'config',
      section: 'header',
      label: `config: ${session.connection.configPath}`,
      spaced: true,
    },
  ];

  const failedStepIndex = session.steps.findIndex((step) => step.status === 'fail');
  const firstPendingIndex = session.steps.findIndex((step) => step.status === 'pending');
  const stopIndex = failedStepIndex >= 0
    ? failedStepIndex
    : session.status === 'failed' && firstPendingIndex >= 0
      ? firstPendingIndex - 1
      : session.steps.length - 1;
  const visibleSteps = session.steps.slice(0, stopIndex + 1);

  visibleSteps.forEach((step) => {
    const status = step.status === 'fail' ? 'fail' : step.status === 'ok' ? 'ok' : null;
    entries.push({
      id: `step-${step.key}`,
      section: step.key === 'calibration' ? 'calibration' : 'init',
      label: stepLabel(step),
      status,
      waiting: session.status === 'waiting' && step.status === 'pending',
      leader: true,
      spaced: step.key === 'gateway_serial',
      delayStatus: step.key === 'calibration',
    });

    if (step.key === 'calibration' && step.status === 'ok' && step.value) {
      entries.push({
        id: 'calibration-values',
        section: 'calibration',
        label: step.value.split(';').join(' '),
      });
    }
    if (step.key === 'configuration' && step.status === 'ok' && step.value) {
      entries.push({
        id: 'configuration-values',
        section: 'syncing',
        label: step.value.split(';').join(' '),
      });
    }
  });

  if (session.status === 'failed') {
    entries.push({ id: 'pairing-failed', section: 'final', label: 'status: pairing failed', color: 'red', spaced: true });
    return entries;
  }

  entries.push({
    id: 'syncing-datastreams',
    section: 'syncing',
    label: 'syncing datastreams',
    status: session.status === 'connected' ? 'ok' : null,
    waiting: session.status === 'waiting',
    leader: true,
    spaced: true,
  });

  if (session.status === 'connected') {
    entries.push({
      id: 'datastreams',
      section: 'syncing',
      label: session.datastreams.map((stream) => `${stream.key} ${stream.name}`).join(', '),
    });
    entries.push({ id: 'mode', section: 'final', label: `mode: ${session.mode}`, spaced: true });
    entries.push({ id: 'connected', section: 'final', label: 'status: connected', status: 'ok', leader: true, spaced: true });
    entries.push({ id: 'launching', section: 'final', label: 'launching amp...' });
  }

  return entries;
}

function BootSequence({
  session,
  onLaunch,
  onRetry,
  retrying,
}: {
  session: PairingSession;
  onLaunch: () => void;
  onRetry: () => void;
  retrying: boolean;
}) {
  const { skipVersion } = useTerminalScreen();
  const entries = useMemo(() => entriesFor(session), [session]);
  const entriesRef = useRef(entries);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [index, setIndex] = useState(0);
  const [showRetry, setShowRetry] = useState(false);
  entriesRef.current = entries;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    setIndex((current) => Math.min(current, Math.max(0, entries.length - 1)));
  }, [entries.length]);

  useEffect(() => clearTimer, [clearTimer]);

  const completeEntry = useCallback((entry: Entry) => {
    clearTimer();
    const timing = bootTiming.sections[entry.section];
    if (entry.id === 'pairing-failed') {
      setShowRetry(true);
      return;
    }
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (entry.id === 'launching') {
        onLaunch();
        return;
      }
      setIndex((current) => Math.min(current + 1, entriesRef.current.length - 1));
    }, skipVersion > 0 ? 0 : bootTiming.jitter(timing.lineMs + timing.pauseMs));
  }, [clearTimer, onLaunch, skipVersion]);

  return (
    <View style={styles.sequenceContainer}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        {entries.slice(0, index + 1).map((entry) => {
          const textStyle = [styles.line, entry.spaced ? styles.spacedLine : null];
          if (entry.leader) {
            return (
              <DotLeaderLine
                key={entry.id}
                label={entry.label}
                status={entry.status}
                waiting={entry.waiting}
                typewrite={!entry.status}
                color={entry.color ?? 'white'}
                charDelayMs={bootTiming.sections[entry.section].charMs}
                statusDelayMs={entry.delayStatus ? bootTiming.jitter(bootTiming.sections.calibration.pauseMs) : 0}
                onComplete={() => completeEntry(entry)}
                style={[styles.leader, entry.spaced ? styles.spacedLine : null]}
                textStyle={styles.line}
              />
            );
          }
          return (
            <TerminalText
              key={entry.id}
              text={entry.label}
              color={entry.color ?? 'white'}
              charDelayMs={bootTiming.sections[entry.section].charMs}
              onComplete={() => completeEntry(entry)}
              style={textStyle}
            />
          );
        })}
      </ScrollView>
      {showRetry && session.error ? (
        <TerminalText text={`! ${session.error}`} color="red" style={styles.error} />
      ) : null}
      {showRetry ? (
        <TerminalButton label="retry" align="right" color="white" loading={retrying} onPress={onRetry} />
      ) : null}
    </View>
  );
}

function BootContent({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const { selectedPlant, setFirstMeetingAfterPairing } = usePlant();
  const [session, setSession] = useState<PairingSession | null>(null);
  const [error, setError] = useState('');
  const [retrying, setRetrying] = useState(false);
  const [pollVersion, setPollVersion] = useState(0);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    let interval: ReturnType<typeof setInterval> | null = null;

    const request = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const response = await pairingApi.get(sessionId);
        if (!active) return;
        setSession(response.session);
        setError('');
        if (response.session.status !== 'waiting' && interval !== null) {
          clearInterval(interval);
          interval = null;
        }
      } catch (caught) {
        if (active) setError(messageFrom(caught));
      } finally {
        inFlight = false;
      }
    };

    void request();
    interval = setInterval(() => void request(), 500);
    return () => {
      active = false;
      if (interval !== null) clearInterval(interval);
    };
  }, [sessionId, pollVersion]);

  const retry = async () => {
    if (!session) return;
    setRetrying(true);
    setError('');
    try {
      const response = await plantsApi.pair(session.plantId);
      router.replace({ pathname: '/boot', params: { sessionId: response.session.id } } as any);
    } catch (caught) {
      setError(messageFrom(caught));
      setRetrying(false);
    }
  };

  const launch = useCallback(() => {
    setFirstMeetingAfterPairing(true);
    router.replace('/status' as any);
  }, [router, setFirstMeetingAfterPairing]);

  if (!selectedPlant) return <Redirect href={'/pair' as any} />;

  if (!session) {
    return (
      <View style={styles.loading}>
        <TerminalText text={`pairing ${selectedPlant.deviceId ?? ''}...`} color="white" waiting />
        {error ? <TerminalText text={`! ${error}`} color="red" /> : null}
        <View style={styles.spacer} />
        {error ? (
          <TerminalButton label="retry" align="right" color="white" onPress={() => setPollVersion((value) => value + 1)} />
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <BootSequence session={session} onLaunch={launch} onRetry={retry} retrying={retrying} />
      {error ? (
        <TerminalText text={`! ${error}`} color="red" style={styles.error} />
      ) : null}
    </View>
  );
}

export default function Boot() {
  const router = useRouter();
  const params = useLocalSearchParams<{ sessionId?: string }>();
  const sessionId = typeof params.sessionId === 'string' ? params.sessionId : '';
  if (!sessionId) return <Redirect href={'/pair' as any} />;
  return (
    <TerminalScreen variant="boot">
      <TerminalButton
        label="back"
        align="left"
        color="white"
        onPress={() => router.replace({ pathname: '/pair', params: { diagnostics: '1' } } as any)}
      />
      <BootContent key={sessionId} sessionId={sessionId} />
    </TerminalScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  sequenceContainer: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 16,
  },
  loading: {
    flex: 1,
  },
  spacer: {
    flex: 1,
  },
  line: {
    fontSize: 16,
    lineHeight: 22,
  },
  leader: {
    minHeight: 22,
  },
  spacedLine: {
    marginTop: 16,
  },
  error: {
    marginTop: 8,
    fontSize: 14,
  },
});
