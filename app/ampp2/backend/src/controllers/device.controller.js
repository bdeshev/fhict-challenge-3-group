const deviceService = require('../services/device.service');
const { sendSuccess } = require('../utils/api-response');

async function report(req, res, next) {
  try {
    const result = await deviceService.storeEvent(req.body);
    sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
}

async function legacyReport(req, res, next) {
  try {
    const result = await deviceService.storeEvent(req.body, deviceService.DEFAULT_DEVICE_ID);
    sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
}

async function getPoll(req, res, next) {
  try {
    const result = await deviceService.getPoll(req.query.deviceId);
    sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
}

async function getCommand(req, res, next) {
  try {
    const command = await deviceService.getPendingCommand(req.query.deviceId);
    sendSuccess(res, { command: command || null });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  report,
  legacyReport,
  getCommand,
  getPoll
};
