const { validationResult } = require('express-validator');
const ApiError = require('../utils/ApiError');

/**
 * Varun Kumar (252U1R7094) - Checkpoint 6
 * Converts express-validator results into consistent 400 responses.
 */
function handleValidationErrors(req, _res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  const errors = result.array().map((error) => ({
    field: error.path,
    message: error.msg
  }));
  return next(new ApiError(400, 'Please correct the highlighted fields.', errors));
}

module.exports = { handleValidationErrors };
