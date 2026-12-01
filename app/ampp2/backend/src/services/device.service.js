const plantModel = require('../models/plant.model');
const sensorReadingModel = require('../models/sensor-reading.model');
const wateringStatusModel = require('../models/watering-status.model');
const wateringHistoryModel = require('../models/watering-history.model');
const notificationModel = require('../models/notification.model');
const deviceCommandModel = require('../models/device-command.model');
const HttpError = require('../utils/http-error');

const DEFAULT_DEVICE_ID = 'powerpins-01';

function normalizeDeviceId(deviceId) {
  if (typeof deviceId !== 'string' || deviceId.trim().length === 0 || deviceId.trim().length > 128) {
    throw new HttpError(400, 'deviceId must be a non-empty string of at most 128 characters');
  }
  return deviceId.trim();
}

async function requirePlant(deviceId) {
  const plant = await plantModel.findByDeviceId(deviceId);
  if (!plant) throw new HttpError(404, `No plant is assigned to device ${deviceId}`);
  return plant;
}

async function storeEvent(input, fallbackDeviceId) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new HttpError(400, 'A device event object is required');
  }

  const deviceId = normalizeDeviceId(input.deviceId || fallbackDeviceId);
  const code = typeof input.c === 'string' ? input.c.toUpperCase() : '';
  const value = input.v;
  if (!['M', 'P', 'S', 'W', 'C'].includes(code)) {
    throw new HttpError(400, 'c must be one of M, P, S, W, C');
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new HttpError(400, 'v must be a finite number');
  }
  if (code === 'M' && (value < 0 || value > 100)) {
    throw new HttpError(400, 'Moisture must be between 0 and 100');
  }
  if (code === 'P' && value !== 0 && value !== 1) {
    throw new HttpError(400, 'Pump state must be 0 or 1');
  }
  if (code === 'C' && (!Number.isSafeInteger(value) || value < 1)) {
    throw new HttpError(400, 'Command id must be a positive integer');
  }

  const plant = await requirePlant(deviceId);
  const timestamp = new Date().toISOString();
  let reading;

  if (code === 'M') {
    reading = await sensorReadingModel.create({
      deviceId,
      rawValue: value,
      moisturePercent: value,
      timestamp
    });
    await plantModel.updateMoisture(plant.id, value);
  } else if (code === 'P') {
    const isWatering = value === 1;
    await wateringStatusModel.create({ deviceId, isWatering, timestamp });
    if (isWatering) {
      await plantModel.updateWateringState(plant.id, true);
      await wateringHistoryModel.startReported(plant.id, { automatic: plant.autoMode });
    } else {
      const active = await wateringHistoryModel.findActiveByPlantId(plant.id);
      if (active) await wateringHistoryModel.complete(active.id, plant.id);
      else await plantModel.updateWateringState(plant.id, false);
    }
  } else if (code === 'C') {
    const command = await deviceCommandModel.markAccepted(value, deviceId);
    if (!command) throw new HttpError(404, 'Watering command not found');
    await wateringHistoryModel.startReported(plant.id, {
      automatic: false,
      duration: Math.ceil(command.durationMs / 1000)
    });
  } else if (code === 'W') {
    await notificationModel.create({
      userId: plant.userId,
      title: 'Pump needs attention',
      message: `${plant.name} is still dry after its maximum watering bursts. Check the pump and water supply.`,
      type: 'warning'
    });
  }

  return {
    received: true,
    reading,
    plant: await plantModel.findById(plant.id)
  };
}

async function getPendingCommand(rawDeviceId) {
  const deviceId = normalizeDeviceId(rawDeviceId);
  await requirePlant(deviceId);
  return deviceCommandModel.findPending(deviceId);
}

module.exports = {
  DEFAULT_DEVICE_ID,
  storeEvent,
  getPendingCommand
};
