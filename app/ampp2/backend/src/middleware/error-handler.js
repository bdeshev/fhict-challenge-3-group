const { sendError } = require('../utils/api-response');

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  const statusCode = err.statusCode || err.status || 500;
  if (statusCode >= 500) console.error(err);
  const message = statusCode >= 500 ? 'Internal server error' : err.message;
  sendError(res, statusCode, message || 'Request failed');
}

module.exports = errorHandler;
