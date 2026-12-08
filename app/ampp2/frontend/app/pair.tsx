import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { plantsApi } from '../src/api';
import { usePlant } from '../src/context/PlantContext';
import type { AvailableDevice, Plant } from '../src/types';
import {
  TerminalButton,
  TerminalMenuList,
  TerminalScreen,
  TerminalText,
} from '../src/components/terminal';

function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : 'device scan failed';
}

export default function PairDevice() {
  const router = useRouter();
  const params = useLocalSearchParams<{ diagnostics?: string }>();
  const diagnostics = params.diagnostics === '1';
  const { selectPlant } = usePlant();
  const [promptComplete, setPromptComplete] = useState(false);
  const [plants, setPlants] = useState<Plant[]>([]);
  const [availableDevices, setAvailableDevices] = useState<AvailableDevice[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [pairing, setPairing] = useState(false);
  const [error, setError] = useState('');
  const [listVersion, setListVersion] = useState(0);
  const [emptyComplete, setEmptyComplete] = useState(false);
  const focusedRef = useRef(false);

  const load = useCallback(async (canNavigate: () => boolean = () => focusedRef.current) => {
    setLoading(true);
    setError('');
    setSelectedId(undefined);
    setEmptyComplete(false);
    try {
      const [plantResponse, deviceResponse] = await Promise.all([
        plantsApi.list(),
        plantsApi.availableDevices(),
      ]);
      const saved = plantResponse.plants.filter((plant) => Boolean(plant.deviceId));
      setPlants(saved);
      setAvailableDevices(deviceResponse.devices);
      if (saved.length === 1) setSelectedId(`plant-${saved[0].id}`);
      else if (saved.length === 0 && deviceResponse.devices.length === 1) {
        setSelectedId(`device-${deviceResponse.devices[0].deviceId}`);
      }
      setListVersion((version) => version + 1);
      if (canNavigate() && saved.length === 1 && !diagnostics) {
        selectPlant(saved[0], { firstMeetingAfterPairing: false });
        router.replace('/monitor' as any);
      }
    } catch (caught) {
      setPlants([]);
      setAvailableDevices([]);
      setError(`! ${messageFrom(caught)}`);
    } finally {
      setLoading(false);
    }
  }, [diagnostics, router, selectPlant]);

  useFocusEffect(useCallback(() => {
    focusedRef.current = true;
    void load();
    return () => {
      focusedRef.current = false;
    };
  }, [load]));

  const items = useMemo(() => [
    ...plants.map((plant) => ({
      id: `plant-${plant.id}`,
      label: `saved / ${plant.name} / ${plant.deviceId}`,
    })),
    ...availableDevices.map((device) => ({
      id: `device-${device.deviceId}`,
      label: `available / ${device.deviceId} / ${device.online ? 'online' : 'offline'}`,
    })),
  ], [plants, availableDevices]);

  const selectedPlant = useMemo(() => {
    if (!selectedId?.startsWith('plant-')) return null;
    return plants.find((plant) => `plant-${plant.id}` === selectedId) ?? null;
  }, [plants, selectedId]);

  const selectedDevice = useMemo(() => {
    if (!selectedId?.startsWith('device-')) return null;
    return availableDevices.find((device) => `device-${device.deviceId}` === selectedId) ?? null;
  }, [availableDevices, selectedId]);

  const openSaved = () => {
    if (!selectedPlant) return;
    selectPlant(selectedPlant, { firstMeetingAfterPairing: false });
    router.replace('/monitor' as any);
  };

  const pair = async () => {
    if (!selectedPlant) return;
    setPairing(true);
    setError('');
    try {
      const response = await plantsApi.pair(selectedPlant.id);
      if (!focusedRef.current) return;
      selectPlant(selectedPlant, { firstMeetingAfterPairing: false });
      router.replace({
        pathname: '/boot',
        params: { sessionId: response.session.id },
      } as any);
    } catch (caught) {
      setError(`! ${messageFrom(caught)}`);
    } finally {
      setPairing(false);
    }
  };

  const createAndPair = () => {
    if (!selectedDevice) return;
    router.replace({
      pathname: '/plants/new',
      params: { deviceId: selectedDevice.deviceId, pair: '1' },
    } as any);
  };

  const empty = plants.length === 0 && availableDevices.length === 0;

  return (
    <TerminalScreen>
      <TerminalButton label="menu" align="left" onPress={() => router.push({ pathname: '/menu', params: { from: 'pair' } } as any)} />
      <TerminalText text={diagnostics ? 'system >> pair device' : 'system >> saved devices'} onComplete={() => setPromptComplete(true)} />
      {promptComplete && loading ? (
        <TerminalText text="system >> scanning devices" waiting />
      ) : null}
      {promptComplete && !loading && items.length > 0 ? (
        <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
          <TerminalMenuList
            key={listVersion}
            items={items}
            selectedId={selectedId}
            onChange={setSelectedId}
            onSelect={() => {}}
          />
        </ScrollView>
      ) : null}
      {promptComplete && !loading && !error && empty ? (
        <TerminalText text="system >> no devices found" onComplete={() => setEmptyComplete(true)} />
      ) : null}
      {error ? <TerminalText text={error} color="red" /> : null}
      <View style={styles.spacer} />
      {promptComplete && !loading ? (
        <View style={styles.actions}>
          {error ? <TerminalButton label="retry" align="right" onPress={() => void load()} /> : null}
          {emptyComplete && !error && empty ? (
            <TerminalButton label="create plant" align="right" onPress={() => router.push('/plants/new')} />
          ) : null}
          {selectedPlant ? (
            <TerminalButton label="open saved" align="right" disabled={pairing} onPress={openSaved} />
          ) : null}
          {selectedPlant ? (
            <TerminalButton
              label={diagnostics ? 'run diagnostics' : 'pair again'}
              align="right"
              disabled={pairing}
              loading={pairing}
              onPress={pair}
            />
          ) : null}
          {selectedDevice ? (
            <TerminalButton label="create & pair" align="right" onPress={createAndPair} />
          ) : null}
        </View>
      ) : null}
    </TerminalScreen>
  );
}

const styles = StyleSheet.create({
  list: {
    flexGrow: 0,
    marginTop: 20,
  },
  listContent: {
    flexGrow: 0,
  },
  spacer: {
    flex: 1,
  },
  actions: {
    alignItems: 'flex-end',
  },
});
