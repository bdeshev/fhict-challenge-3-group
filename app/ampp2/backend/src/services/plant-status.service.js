const plantService = require('./plant.service');
const deviceStateModel = require('../models/device-state.model');
const deviceCommandModel = require('../models/device-command.model');
const configurationService = require('./configuration.service');
const { ONLINE_WINDOW_MS } = require('./pairing.service');

function isOnline(state) {
  if (!state || !state.lastSeenAt) return false;
  const lastSeen = Date.parse(state.lastSeenAt);
  return Number.isFinite(lastSeen) && Date.now() - lastSeen <= ONLINE_WINDOW_MS;
}

async function listAvailableDevices(userId) {
  const states = await deviceStateModel.findAvailableForUser(Number(userId));
  return states.map((state) => ({
    deviceId: state.deviceId,
    lastSeenAt: state.lastSeenAt || null,
    online: isOnline(state)
  }));
}

async function getForUser(rawPlantId, userId) {
  const plant = await plantService.getForUser(rawPlantId, userId);
  const state = plant.deviceId
    ? await deviceStateModel.findByDeviceId(plant.deviceId)
    : undefined;
  const pendingCommand = plant.deviceId
    ? await deviceCommandModel.findPending(plant.deviceId)
    : null;
  const online = isOnline(state);
  const desired = configurationService.desiredForPlant(plant);
  const applied = state ? state.applied : null;

  const warnings = [];
  if (plant.moisture !== null && plant.moisture < plant.threshold) {
    warnings.push({ key: 'soil_moisture', state: 'low' });
  }
  if (state && state.pumpAttention) {
    warnings.push({ key: 'pump_attention', state: 'active' });
  }

  let reason = null;
  if (!plant.deviceId) reason = 'no device assigned';
  else if (!online) reason = 'device offline';
  else if (plant.moisture === null) reason = 'moisture unavailable';
  else if (plant.moisture >= plant.threshold) reason = 'moisture is not below threshold';
  else if (plant.isWatering) reason = 'plant is already being watered';
  else if (pendingCommand) reason = 'a watering command is already pending';

  return {
    plant,
    device: {
      deviceId: plant.deviceId || null,
      online,
      lastSeenAt: state && state.lastSeenAt ? state.lastSeenAt : null,
      pendingCommand: pendingCommand || null
    },
    warnings,
    watering: {
      possible: reason === null,
      reason
    },
    configuration: {
      desired,
      applied,
      synced: configurationService.isSynced(desired, applied)
    }
  };
}

module.exports = {
  getForUser,
  listAvailableDevices,
  isOnline
};
