const crypto = require('crypto');
const plantModel = require('../models/plant.model');
const pairingSessionModel = require('../models/pairing-session.model');
const deviceStateModel = require('../models/device-state.model');
const databaseConfig = require('../config/database');
const packageJson = require('../../package.json');
const configurationService = require('./configuration.service');
const HttpError = require('../utils/http-error');

const PAIRING_TIMEOUT_MS = 90000;
const ONLINE_WINDOW_MS = 30000;
const DATASTREAMS = Object.freeze([
  { key: 'M', name: 'moisture' },
  { key: 'P', name: 'pump' },
  { key: 'S', name: 'cycle' },
  { key: 'W', name: 'warning' },
  { key: 'C', name: 'command' },
  { key: 'D', name: 'diagnostics' },
  { key: 'G', name: 'configuration' }
]);
const STEP_DEFINITIONS = Object.freeze([
  { key: 'gateway_serial', label: 'ESP32 gateway serial' },
  { key: 'wifi', label: 'WiFi gateway connection' },
  { key: 'uno_link', label: 'Uno UART link' },
  { key: 'soil_sensor', label: 'Soil sensor input' },
  { key: 'pump_relay', label: 'Pump relay output' },
  { key: 'calibration', label: 'Soil calibration' },
  { key: 'configuration', label: 'Applied watering configuration' }
]);
const DEVICE_STEP_KEYS = new Set(STEP_DEFINITIONS.map((step) => step.key));

function normalizeDeviceId(deviceId) {
  if (typeof deviceId !== 'string' || deviceId.trim().length === 0 || deviceId.trim().length > 128) {
    throw new HttpError(400, 'deviceId must be a non-empty string of at most 128 characters');
  }
  return deviceId.trim();
}

function parsePlantId(rawId) {
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new HttpError(400, 'Plant id must be a positive integer');
  }
  return id;
}

async function serialize(session) {
  if (!session) return undefined;
  const plant = await plantModel.findById(session.plantId);
  return {
    id: session.id,
    plantId: session.plantId,
    deviceId: session.deviceId,
    status: session.status,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    connection: session.connection,
    steps: session.steps,
    datastreams: DATASTREAMS,
    mode: plant && plant.autoMode ? 'auto' : 'manual',
    error: session.error
  };
}

async function expire(session) {
  if (!session || session.status !== 'waiting') return session;
  const cutoff = new Date(Date.now() - PAIRING_TIMEOUT_MS).toISOString();
  await pairingSessionModel.expireBefore(cutoff, { id: session.id });
  return pairingSessionModel.findById(session.id);
}

async function updateConfigurationStep(session, desired, applied, timestamp) {
  const synced = configurationService.isSynced(desired, applied);
  const step = session.steps.find((candidate) => candidate.key === 'configuration');
  const detail = synced
    ? `Uno reported applied desired configuration: ${configurationService.describe(applied)}`
    : `Waiting for desired ${configurationService.describe(desired)}`;
  const value = applied ? configurationService.describe(applied) : null;
  const status = synced ? 'ok' : 'pending';

  if (step && (step.detail !== detail || step.value !== value || step.status !== status)) {
    await pairingSessionModel.updateStep(
      session.id,
      'configuration',
      { detail, status, value },
      timestamp
    );
    return pairingSessionModel.findById(session.id);
  }
  return session;
}

async function evaluate(session) {
  if (!session || session.status !== 'waiting') return session;
  session = await expire(session);
  if (!session || session.status !== 'waiting') return session;

  const plant = await plantModel.findById(session.plantId);
  if (!plant || plant.deviceId !== session.deviceId) {
    await pairingSessionModel.markFailed(session.id, 'device assignment changed', new Date().toISOString());
    return pairingSessionModel.findById(session.id);
  }

  const timestamp = new Date().toISOString();
  const state = await deviceStateModel.findByDeviceId(session.deviceId);
  const desired = configurationService.desiredForPlant(plant);
  const applied = state ? state.applied : null;
  const synced = configurationService.isSynced(desired, applied);
  session = await updateConfigurationStep(session, desired, applied, timestamp);

  const lastSeenMs = state && state.lastSeenAt ? Date.parse(state.lastSeenAt) : NaN;
  const lastMoistureMs = state && state.lastMoistureAt ? Date.parse(state.lastMoistureAt) : NaN;
  const online = Number.isFinite(lastSeenMs) && Date.now() - lastSeenMs <= ONLINE_WINDOW_MS;
  const currentMoisture = Number.isFinite(lastMoistureMs)
    && lastMoistureMs >= Date.parse(session.createdAt);
  const allStepsOk = session.steps.every((step) => step.status === 'ok');
  const wifiConnected = session.steps.some((step) => step.key === 'wifi' && step.status === 'ok');

  if (allStepsOk && synced && online && currentMoisture && wifiConnected) {
    await pairingSessionModel.markConnected(session.id, timestamp);
    return pairingSessionModel.findById(session.id);
  }

  return session;
}

async function createForPlant(rawPlantId, userId, host) {
  const plantId = parsePlantId(rawPlantId);
  const plant = await plantModel.findByIdForUser(plantId, Number(userId));
  if (!plant) throw new HttpError(404, 'Plant not found');
  if (!plant.deviceId) throw new HttpError(409, 'Assign a device ID to this plant before pairing');
  if (typeof host !== 'string' || host.trim().length === 0 || host.length > 255) {
    throw new HttpError(400, 'A valid request Host header is required');
  }

  const timestamp = new Date().toISOString();
  const id = crypto.randomUUID();
  await pairingSessionModel.create({
    id,
    plantId,
    deviceId: plant.deviceId,
    connection: {
      host: host.trim(),
      version: packageJson.version,
      configPath: databaseConfig.filename
    },
    steps: STEP_DEFINITIONS.map((step) => ({
      ...step,
      detail: 'Waiting for a real device report'
    })),
    timestamp
  });

  return serialize(await pairingSessionModel.findById(id));
}

async function getForUser(rawSessionId, userId) {
  if (typeof rawSessionId !== 'string' || rawSessionId.length < 1 || rawSessionId.length > 128) {
    throw new HttpError(400, 'Pairing session id is invalid');
  }
  let session = await pairingSessionModel.findByIdForUser(rawSessionId, Number(userId));
  if (!session) throw new HttpError(404, 'Pairing session not found');
  session = await evaluate(session);
  return serialize(session);
}

async function getWaitingForDevice(rawDeviceId) {
  const deviceId = normalizeDeviceId(rawDeviceId);
  const cutoff = new Date(Date.now() - PAIRING_TIMEOUT_MS).toISOString();
  await pairingSessionModel.expireBefore(cutoff, { deviceId });
  let session = await pairingSessionModel.findLatestWaitingByDeviceId(deviceId);
  if (!session) return undefined;
  session = await evaluate(session);
  return session && session.status === 'waiting' ? session : undefined;
}

function normalizeStepReport(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new HttpError(400, 'A pairing step report object is required');
  }
  const { key, status, detail, value } = input;
  if (typeof key !== 'string' || !DEVICE_STEP_KEYS.has(key) || key === 'configuration') {
    throw new HttpError(400, 'A supported device diagnostic step key is required');
  }
  if (status !== 'ok' && status !== 'fail') {
    throw new HttpError(400, 'Step status must be ok or fail');
  }
  if (typeof detail !== 'string' || detail.trim().length === 0 || detail.length > 500) {
    throw new HttpError(400, 'Step detail must be a non-empty string of at most 500 characters');
  }
  if (value !== null && value !== undefined && !['string', 'number', 'boolean'].includes(typeof value)) {
    throw new HttpError(400, 'Step value must be a string, number, boolean, or null');
  }
  const normalizedValue = value === null || value === undefined ? null : String(value);
  if (normalizedValue !== null && normalizedValue.length > 240) {
    throw new HttpError(400, 'Step value must be at most 240 characters');
  }

  return {
    key,
    status,
    detail: detail.trim(),
    value: normalizedValue
  };
}

async function recordStep(rawSessionId, input) {
  const deviceId = normalizeDeviceId(input && input.deviceId);
  const report = normalizeStepReport(input);
  let session = await pairingSessionModel.findById(rawSessionId);
  if (!session || session.deviceId !== deviceId) {
    throw new HttpError(404, 'Pairing session not found for this device');
  }
  session = await expire(session);
  if (session.status !== 'waiting') {
    throw new HttpError(409, 'Pairing session is no longer waiting');
  }

  const plant = await plantModel.findById(session.plantId);
  if (!plant || plant.deviceId !== deviceId) {
    throw new HttpError(409, 'Pairing session device assignment changed');
  }

  const timestamp = new Date().toISOString();
  await pairingSessionModel.updateStep(session.id, report.key, report, timestamp);
  if (report.status === 'fail') {
    await pairingSessionModel.markFailed(
      session.id,
      `${report.key} failed: ${report.detail}`,
      timestamp
    );
  }

  session = await pairingSessionModel.findById(session.id);
  session = await evaluate(session);
  return serialize(session);
}

async function handleDeviceReport(deviceId) {
  await getWaitingForDevice(deviceId);
}

module.exports = {
  PAIRING_TIMEOUT_MS,
  ONLINE_WINDOW_MS,
  DATASTREAMS,
  STEP_DEFINITIONS,
  createForPlant,
  getForUser,
  getWaitingForDevice,
  recordStep,
  handleDeviceReport
};
