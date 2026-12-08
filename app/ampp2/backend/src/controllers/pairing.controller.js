const pairingService = require('../services/pairing.service');
const { sendSuccess } = require('../utils/api-response');

async function create(req, res, next) {
  try {
    const session = await pairingService.createForPlant(
      req.params.id,
      req.auth.userId,
      req.get('host')
    );
    sendSuccess(res, { session }, 201);
  } catch (error) {
    next(error);
  }
}

async function get(req, res, next) {
  try {
    const session = await pairingService.getForUser(req.params.sessionId, req.auth.userId);
    sendSuccess(res, { session });
  } catch (error) {
    next(error);
  }
}

async function reportStep(req, res, next) {
  try {
    const session = await pairingService.recordStep(req.params.sessionId, req.body);
    sendSuccess(res, { session });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  create,
  get,
  reportStep
};
