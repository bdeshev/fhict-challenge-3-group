import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { plantsApi } from '../../src/api';
import { usePlant } from '../../src/context/PlantContext';
import type { AvailableDevice, Plant } from '../../src/types';
import {
  TerminalButton,
  TerminalInput,
  TerminalMenuList,
  TerminalScreen,
  TerminalText,
  useTerminalScreen,
} from '../../src/components/terminal';

function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : 'plant creation failed';
}

export default function NewPlant() {
  const router = useRouter();
  const params = useLocalSearchParams<{ deviceId?: string; pair?: string }>();
  const pairAfterCreate = params.pair === '1';
  const initialDeviceId = typeof params.deviceId === 'string' ? params.deviceId : '';
  const { selectPlant } = usePlant();
  const { skipVersion } = useTerminalScreen();
  const [name, setName] = useState('');
  const [species, setSpecies] = useState('');
  const [threshold, setThreshold] = useState('30');
  const [deviceId, setDeviceId] = useState(initialDeviceId);
  const [autoMode, setAutoMode] = useState(false);
  const [devices, setDevices] = useState<AvailableDevice[]>([]);
  const [createdPlant, setCreatedPlant] = useState<Plant | null>(null);
  const [devicesLoading, setDevicesLoading] = useState(true);
  const [deviceOpen, setDeviceOpen] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [promptComplete, setPromptComplete] = useState(false);
  const [nameComplete, setNameComplete] = useState(false);
  const [speciesComplete, setSpeciesComplete] = useState(false);
  const [thresholdComplete, setThresholdComplete] = useState(false);

  const loadDevices = useCallback(async () => {
    setDevicesLoading(true);
    setError('');
    try {
      const response = await plantsApi.availableDevices();
      setDevices(response.devices);
    } catch (caught) {
      setDevices([]);
      setError(messageFrom(caught));
    } finally {
      setDevicesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  const deviceItems = useMemo(() => [
    { id: 'none', label: 'no device' },
    ...devices.map((device) => ({
      id: device.deviceId,
      label: `${device.deviceId} / ${device.online ? 'online' : 'offline'}`,
    })),
  ], [devices]);

  const goBack = () => {
    if (pairAfterCreate) {
      router.replace({ pathname: '/pair', params: { diagnostics: '1' } } as any);
    } else {
      router.back();
    }
  };

  const submit = async () => {
    setError('');
    if (!name.trim() || !species.trim() || !threshold.trim()) {
      setError('name, species, and threshold are required');
      return;
    }
    const numericThreshold = Number(threshold);
    if (!Number.isFinite(numericThreshold) || numericThreshold < 0 || numericThreshold > 100) {
      setError('threshold must be between 0 and 100');
      return;
    }
    if (pairAfterCreate && !deviceId) {
      setError('select a device to pair');
      return;
    }

    setSaving(true);
    try {
      let plant = createdPlant;
      if (!plant) {
        const response = await plantsApi.create({
          name: name.trim(),
          species: species.trim(),
          deviceId: deviceId || undefined,
          threshold: numericThreshold,
          autoMode,
        });
        plant = response.plant;
        setCreatedPlant(plant);
      }
      if (pairAfterCreate) {
        selectPlant(plant, { firstMeetingAfterPairing: false });
        const pairing = await plantsApi.pair(plant.id);
        router.replace({ pathname: '/boot', params: { sessionId: pairing.session.id } } as any);
      } else {
        router.back();
      }
    } catch (caught) {
      setError(messageFrom(caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <TerminalScreen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
        <TerminalButton label="back" align="left" onPress={goBack} />
        <ScrollView style={styles.list} contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
          <TerminalText text="system >> create plant" onComplete={() => setPromptComplete(true)} />
          {promptComplete ? (
            <TerminalInput
              prefix=">> plant.name = "
              value={name}
              onChangeText={setName}
              onPrefixComplete={() => setNameComplete(true)}
              typewriterPrefix={skipVersion === 0}
              autoCapitalize="words"
              maxLength={100}
            />
          ) : null}
          {nameComplete ? (
            <TerminalInput
              prefix=">> plant.species = "
              value={species}
              onChangeText={setSpecies}
              onPrefixComplete={() => setSpeciesComplete(true)}
              typewriterPrefix={skipVersion === 0}
              autoCapitalize="words"
              maxLength={100}
            />
          ) : null}
          {speciesComplete ? (
            <TerminalInput
              prefix=">> plant.threshold = "
              value={threshold}
              onChangeText={setThreshold}
              onPrefixComplete={() => setThresholdComplete(true)}
              typewriterPrefix={skipVersion === 0}
              keyboardType="decimal-pad"
            />
          ) : null}
          {thresholdComplete ? (
            <View style={styles.section}>
              <TerminalButton
                label={`device: ${deviceId || 'no device'}`}
                align="left"
                onPress={() => setDeviceOpen((open) => !open)}
              />
              {deviceOpen ? (
                <TerminalMenuList
                  items={deviceItems}
                  selectedId={deviceId || 'none'}
                  onChange={(id) => {
                    setDeviceId(id === 'none' ? '' : id);
                    setDeviceOpen(false);
                  }}
                  onSelect={() => {}}
                  style={styles.dropdown}
                />
              ) : null}
              <TerminalText text="system >> mode" style={styles.modeHeading} />
              <TerminalMenuList
                items={[{ id: 'auto', label: 'auto' }, { id: 'manual', label: 'manual' }]}
                selectedId={autoMode ? 'auto' : 'manual'}
                onChange={(id) => setAutoMode(id === 'auto')}
                onSelect={() => {}}
              />
            </View>
          ) : null}
          {devicesLoading ? <TerminalText text="system >> scanning available devices" waiting /> : null}
          {error ? <TerminalText text={`! ${error}`} color="red" style={styles.error} /> : null}
          {!devicesLoading && error && devices.length === 0 ? (
            <TerminalButton label="retry device scan" align="left" onPress={loadDevices} />
          ) : null}
          {thresholdComplete && !devicesLoading ? (
            <View style={styles.actions}>
              <TerminalButton
                label={pairAfterCreate ? 'create & pair' : 'create plant'}
                align="right"
                loading={saving}
                disabled={saving}
                onPress={submit}
              />
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </TerminalScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 24,
  },
  section: {
    marginTop: 12,
  },
  dropdown: {
    marginBottom: 12,
  },
  modeHeading: {
    marginTop: 12,
  },
  error: {
    marginTop: 12,
  },
  actions: {
    marginTop: 16,
    alignItems: 'flex-end',
  },
});
