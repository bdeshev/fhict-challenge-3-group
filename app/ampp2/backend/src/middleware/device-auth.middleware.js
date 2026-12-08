const { sendError } = require('../utils/api-response');

function authenticateDevice(req, res, next) {
  const expected = process.env.DEVICE_API_KEY;
  if (!expected) return next(new Error('DEVICE_API_KEY must be set in the environment'));
  if (req.get('authorization') !== `Bearer ${expected}`) {
    return sendError(res, 401, 'Invalid device API key');
  }
  return next();
}

module.exports = authenticateDevice;
