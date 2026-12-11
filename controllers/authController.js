const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { signToken, setAuthCookie, clearAuthCookie } = require('../utils/token');

/**
 * Sampath (252U1R7060) - Checkpoint 2 (registration)
 * Manish (252U1R7070) - Checkpoint 3 (login, JWT, logout)
 */
const register = asyncHandler(async (req, res) => {
  const { name, email, password, phone } = req.body;

  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  // role is hard-coded. A caller can never self-register as administrator.
  const user = await User.create({
    name,
    email,
    password,
    phone: phone || '',
    role: 'user'
  });

  const token = signToken(user);
  setAuthCookie(res, token);

  res.status(201).json({
    success: true,
    message: 'Registration successful.',
    token,
    user: user.toJSON()
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    // Deliberately generic to avoid account enumeration.
    throw new ApiError(401, 'Invalid email or password.');
  }

  const token = signToken(user);
  setAuthCookie(res, token);

  res.status(200).json({
    success: true,
    message: 'Login successful.',
    token,
    user: user.toJSON()
  });
});

const logout = asyncHandler(async (req, res) => {
  clearAuthCookie(res);
  res.status(200).json({
    success: true,
    message: 'Logged out successfully.'
  });
});

const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    user: req.user.toJSON()
  });
});

module.exports = { register, login, logout, getMe };
