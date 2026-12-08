const sensorReadingModel = require('../models/sensor-reading.model');
const plantModel = require('../models/plant.model');
const plantService = require('./plant.service');
const HttpError = require('../utils/http-error');

function normalizeTimestamp(timestamp) {
  if (typeof timestamp !== 'string' || Number.isNaN(Date.parse(timestamp))) {
    throw new HttpError(400, 'timestamp must be a valid date string');
  }
  return new Date(timestamp).toISOString();
}

async function storeReading(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new HttpError(400, 'A sensor reading object is required');
  }

  const { deviceId, rawValue, moisturePercent, timestamp } = input;
  if (typeof deviceId !== 'string' || deviceId.trim().length === 0 || deviceId.trim().length > 128) {
    throw new HttpError(400, 'deviceId must be a non-empty string of at most 128 characters');
  }
  if (typeof rawValue !== 'number' || !Number.isFinite(rawValue)) {
    throw new HttpError(400, 'rawValue must be a finite number');
  }
  if (typeof moisturePercent !== 'number' || !Number.isFinite(moisturePercent) || moisturePercent < 0 || moisturePercent > 100) {
    throw new HttpError(400, 'moisturePercent must be a number between 0 and 100');
  }

  const reading = await sensorReadingModel.create({
    deviceId: deviceId.trim(),
    rawValue,
    moisturePercent,
    timestamp: normalizeTimestamp(timestamp)
  });

  const normalizedDeviceId = deviceId.trim();
  const plants = await plantModel.findAllByDeviceId(normalizedDeviceId);
  if (plants.length === 0) {
    return {
      reading,
      plant: null,
      wateringNeeded: false,
      command: 'NONE'
    };
  }

  const wateringNeeded = plants.some((plant) => (
    plantService.isAutomaticWateringNeeded(plant, moisturePercent)
  ));
  for (const plant of plants) {
    await plantModel.updateMoisture(plant.id, moisturePercent);
  }
  const updatedPlant = await plantModel.findById(plants[0].id);

  return {
    reading,
    plant: updatedPlant,
    wateringNeeded,
    command: 'NONE'
  };
}

module.exports = {
  storeReading
};
