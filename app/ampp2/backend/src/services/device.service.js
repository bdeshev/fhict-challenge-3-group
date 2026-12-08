const plantModel = require('../models/plant.model');
const sensorReadingModel = require('../models/sensor-reading.model');
const wateringStatusModel = require('../models/watering-status.model');
const wateringHistoryModel = require('../models/watering-history.model');
const notificationModel = require('../models/notification.model');
const deviceCommandModel = require('../models/device-command.model');
const deviceStateModel = require('../models/device-state.model');
const configurationService = require('./configuration.service');
const pairingService = require('./pairing.service');
const expoPushService = require('./expo-push.service');
const HttpError = require('../utils/http-error');

const DEFAULT_DEVICE_ID = 'powerpins-01';
const EVENT_CODES = new Set(['M', 'P', 'S', 'W', 'C', 'G']);

function normalizeDeviceId(deviceId) {
  if (typeof deviceId !== 'string' || deviceId.trim().length === 0 || deviceId.trim().length > 128) {
    throw new HttpError(400, 'deviceId must be a non-empty string of at most 128 characters');
  }
  return deviceId.trim();
}

async function requirePlants(deviceId) {
  const plants = await plantModel.findAllByDeviceId(deviceId);
  if (plants.length === 0) throw new HttpError(404, `No plant is assigned to device ${deviceId}`);
  return plants;
}

function validateAppliedConfiguration(input) {
  if (typeof input.threshold !== 'number' || !Number.isFinite(input.threshold)
    || input.threshold < 0 || input.threshold > 100) {
    throw new HttpError(400, 'Applied threshold must be a number between 0 and 100');
  }
  if (typeof input.autoMode !== 'boolean') {
    throw new HttpError(400, 'Applied autoMode must be a boolean');
  }
  for (const [field, range] of Object.entries(configurationService.RANGES)) {
    if (!Number.isInteger(input[field]) || input[field] < range.min || input[field] > range.max) {
      throw new HttpError(400, `Applied ${field} must be an integer between ${range.min} and ${range.max}`);
    }
  }
  if (!Number.isSafeInteger(input.revision) || input.revision < 0) {
    throw new HttpError(400, 'Applied revision must be a non-negative integer');
  }
  if (input.firmwareVersion !== undefined && input.firmwareVersion !== null
    && (typeof input.firmwareVersion !== 'string' || input.firmwareVersion.length < 1
      || input.firmwareVersion.length > 64)) {
    throw new HttpError(400, 'firmwareVersion must be a string of at most 64 characters');
  }

  return {
    configuration: {
      threshold: input.threshold,
      autoMode: input.autoMode,
      burstMs: input.burstMs,
      soakMs: input.soakMs,
      maxBursts: input.maxBursts,
      revision: input.revision
    },
    firmwareVersion: input.firmwareVersion || null
  };
}

async function storeEvent(input, fallbackDeviceId) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new HttpError(400, 'A device event object is required');
  }

  const deviceId = normalizeDeviceId(input.deviceId || fallbackDeviceId);
  const code = typeof input.c === 'string' ? input.c.toUpperCase() : '';
  if (!EVENT_CODES.has(code)) {
    throw new HttpError(400, 'c must be one of M, P, S, W, C, G');
  }

  let appliedReport;
  if (code === 'G') {
    appliedReport = validateAppliedConfiguration(input);
  } else {
    const value = input.v;
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new HttpError(400, 'v must be a finite number');
    }
    if (code === 'M' && (value < 0 || value > 100)) {
      throw new HttpError(400, 'Moisture must be between 0 and 100');
    }
    if (code === 'P' && value !== 0 && value !== 1) {
      throw new HttpError(400, 'Pump state must be 0 or 1');
    }
    if (code === 'W' && value !== 1) {
      throw new HttpError(400, 'Warning value must be 1');
    }
    if (code === 'C' && (!Number.isSafeInteger(value) || value < 1)) {
      throw new HttpError(400, 'Command id must be a positive integer');
    }
  }

  const plants = await plantModel.findAllByDeviceId(deviceId);
  const timestamp = new Date().toISOString();
  if (plants.length === 0) {
    await deviceStateModel.touch(deviceId, timestamp, { moisture: code === 'M' });
    return {
      received: true,
      plant: null
    };
  }

  const primary = plants[0];
  let reading;
  const notifications = [];

  if (code === 'M') {
    reading = await sensorReadingModel.create({
      deviceId,
      rawValue: input.v,
      moisturePercent: input.v,
      timestamp
    });
    for (const plant of plants) {
      await plantModel.updateMoisture(plant.id, input.v);
    }
    const state = await deviceStateModel.findByDeviceId(deviceId);
    const highestThreshold = Math.max(...plants.map((plant) => plant.threshold));
    if (state && state.pumpAttention && input.v >= highestThreshold) {
      await deviceStateModel.setPumpAttention(deviceId, false, timestamp);
    }
  } else if (code === 'P') {
    const isWatering = input.v === 1;
    await wateringStatusModel.create({ deviceId, isWatering, timestamp });
    for (const plant of plants) {
      if (isWatering) {
        await plantModel.updateWateringState(plant.id, true);
        await wateringHistoryModel.startReported(plant.id, { automatic: plant.autoMode });
      } else {
        const active = await wateringHistoryModel.findActiveByPlantId(plant.id);
        if (active) await wateringHistoryModel.complete(active.id, plant.id);
        else await plantModel.updateWateringState(plant.id, false);
      }
    }
  } else if (code === 'C') {
    const command = await deviceCommandModel.markAccepted(input.v, deviceId);
    if (!command) throw new HttpError(404, 'Watering command not found');
    for (const plant of plants) {
      await wateringHistoryModel.startReported(plant.id, {
        automatic: false,
        duration: Math.ceil(command.durationMs / 1000)
      });
    }
  } else if (code === 'W') {
    await deviceStateModel.setPumpAttention(deviceId, true, timestamp);
    for (const plant of plants) {
      const notification = await notificationModel.create({
        userId: plant.userId,
        title: 'Pump needs attention',
        message: `${plant.name} is still dry after its maximum watering bursts. Check the pump and water supply.`,
        type: 'warning'
      });
      notifications.push({ plant, notification });
    }
  } else if (code === 'G') {
    await deviceStateModel.storeApplied(
      deviceId,
      appliedReport.configuration,
      appliedReport.firmwareVersion,
      timestamp
    );
  }

  await deviceStateModel.touch(deviceId, timestamp, { moisture: code === 'M' });

  if (code === 'W') {
    for (const entry of notifications) {
      await expoPushService.sendWarning(entry);
    }
  }
  if (code === 'M' || code === 'G') {
    await pairingService.handleDeviceReport(deviceId);
  }

  return {
    received: true,
    reading,
    plant: await plantModel.findById(primary.id)
  };
}

async function getPendingCommand(rawDeviceId) {
  const deviceId = normalizeDeviceId(rawDeviceId);
  await requirePlants(deviceId);
  return deviceCommandModel.findPending(deviceId);
}

async function getPoll(rawDeviceId) {
  const deviceId = normalizeDeviceId(rawDeviceId);
  const plants = await requirePlants(deviceId);
  const command = await deviceCommandModel.findPending(deviceId);
  const session = await pairingService.getWaitingForDevice(deviceId);
  return {
    command: command || null,
    pairingSessionId: session ? session.id : null,
    configuration: configurationService.desiredForPlant(plants[0])
  };
}

module.exports = {
  DEFAULT_DEVICE_ID,
  storeEvent,
  getPendingCommand,
  getPoll
};
