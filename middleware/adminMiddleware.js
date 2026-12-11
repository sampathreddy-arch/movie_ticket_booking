const ApiError = require('../utils/ApiError');

/**
 * Y. Navadeep (252U1R7100) - Checkpoint 4
 * Role-based authorization. A valid non-admin token must receive 403, not 401.
 */
function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.'));
    }
    if (!roles.includes(req.user.role)) {
      return next(new ApiError(403, 'Administrator access is required for this operation.'));
    }
    return next();
  };
}

function requireAdmin(req, _res, next) {
  if (!req.user) return next(new ApiError(401, 'Authentication required.'));
  if (req.user.role !== 'admin') {
    return next(new ApiError(403, 'Administrator access is required.'));
  }
  return next();
}

module.exports = { authorize, requireAdmin };
