const ApiError = require('../utils/ApiError');

/** Consistent API 404 for unknown routes. */
function notFound(req, _res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

/**
 * Varun Kumar (252U1R7094) - Checkpoint 6
 * Centralized responses keep stack traces out of the API.
 */
function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let details = err.details;

  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Database validation failed.';
    details = Object.values(err.errors || {}).map((item) => ({
      field: item.path,
      message: item.message
    }));
  }

  if (err.name === 'VersionError') {
    statusCode = 409;
    message = 'Show changed during editing. Refresh and retry.';
  }

  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid value for ${err.path}.`;
  }

  if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyPattern || err.keyValue || {})[0];
    if (field === 'email') {
      message = 'An account with this email already exists.';
    } else if (field === 'seatNumber' || err.keyPattern?.seatNumber) {
      message = 'One or more selected seats are already booked. Please choose other seats.';
    } else {
      message = 'A duplicate record already exists.';
    }
    details = field ? [{ field, message }] : undefined;
  }

  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Invalid or expired session. Please log in again.';
  }

  if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Request body contains invalid JSON.';
  }

  if (statusCode >= 500) {
    console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err);
  }

  const response = {
    success: false,
    message: statusCode >= 500 && !(err instanceof ApiError)
      ? 'An unexpected server error occurred. Please try again.'
      : message
  };
  if (details) response.errors = details;

  res.status(statusCode).json(response);
}

module.exports = { notFound, errorHandler };
