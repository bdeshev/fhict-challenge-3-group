const plantModel = require('../models/plant.model');
const plantInformationService = require('./plant-information.service');
const deviceCommandModel = require('../models/device-command.model');
const HttpError = require('../utils/http-error');

const MANUAL_WATERING_DURATION_MS = 3000;

async function startManualWatering(rawPlantId, userId) {
  const plantId = Number(rawPlantId);
  if (!Number.isSafeInteger(plantId) || plantId < 1) {
    throw new HttpError(400, 'Plant id must be a positive integer');
  }

  const plant = await plantModel.findByIdForUser(plantId, Number(userId));
  if (!plant) {
    throw new HttpError(404, 'Plant not found');
  }
  if (!plant.deviceId) {
    throw new HttpError(409, 'Assign a device ID to this plant before watering it');
  }
  if (plant.isWatering) {
    throw new HttpError(409, 'Plant is already being watered');
  }

  const command = await deviceCommandModel.create(plant.deviceId, MANUAL_WATERING_DURATION_MS);
  if (!command) {
    throw new HttpError(409, 'A watering command is already waiting for this device');
  }

  return {
    plant: await plantInformationService.enrichOne(plant),
    commandId: command.id,
    durationMs: MANUAL_WATERING_DURATION_MS
  };
}

module.exports = {
  startManualWatering
};
