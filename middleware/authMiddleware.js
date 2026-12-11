const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { getBearerToken } = require('../utils/token');

/**
 * Y. Navadeep (252U1R7100) - Checkpoint 4
 * Access Rule: no token / invalid token => 401. The current user is reloaded
 * from MongoDB so a deleted account or a changed role is enforced immediately.
 */
const protect = asyncHandler(async (req, _res, next) => {
  const bearer = getBearerToken(req);
  const token = bearer || req.cookies?.token;

  if (!token) {
    throw new ApiError(401, 'Authentication required. Please log in.');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new ApiError(401, 'Session expired. Please log in again.');
    }
    throw new ApiError(401, 'Invalid authentication token.');
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new ApiError(401, 'The account for this token no longer exists.');
  }

  req.user = user;
  req.authSource = bearer ? 'bearer' : 'cookie';
  next();
});

/** Attach req.user when a token exists, but allow guests through. */
const optionalAuth = asyncHandler(async (req, _res, next) => {
  const bearer = getBearerToken(req);
  const token = bearer || req.cookies?.token;
  if (!token) return next();

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.sub);
    if (user) req.user = user;
  } catch (_error) {
    // Guests are allowed on public routes; protected routes use protect().
  }
  return next();
});

module.exports = { protect, optionalAuth };
