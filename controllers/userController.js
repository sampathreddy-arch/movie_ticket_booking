const User = require('../models/User');
const Booking = require('../models/Booking');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Mokshith (252U1R7074) - authorized user-profile CRUD.
 * Ownership checks allow a user to manage only their own profile; administrators
 * may manage any non-privileged account. Roles can never be changed here.
 */
const listUsers = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  const search = String(req.query.search || '').trim();

  const query = {};
  if (req.query.role === 'user' || req.query.role === 'admin') {
    query.role = req.query.role;
  }
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    query.$or = [{ name: regex }, { email: regex }, { phone: regex }];
  }

  const [users, total] = await Promise.all([
    User.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(query)
  ]);

  res.status(200).json({
    success: true,
    data: users,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1
    }
  });
});

const getUser = asyncHandler(async (req, res) => {
  const isSelf = req.user._id.toString() === req.params.id;
  if (!isSelf && req.user.role !== 'admin') {
    throw new ApiError(403, 'You can only view your own profile.');
  }

  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found.');

  const activeBookings = await Booking.distinct('bookingId', {
    userId: user._id,
    bookingStatus: 'active'
  });

  res.status(200).json({
    success: true,
    user: user.toJSON(),
    stats: { activeBookings: activeBookings.length }
  });
});

const updateUser = asyncHandler(async (req, res) => {
  const isSelf = req.user._id.toString() === req.params.id;
  if (!isSelf && req.user.role !== 'admin') {
    throw new ApiError(403, 'You can only update your own profile.');
  }

  const user = await User.findById(req.params.id).select('+password');
  if (!user) throw new ApiError(404, 'User not found.');

  const { name, email, phone, password, currentPassword } = req.body;
  if (name !== undefined) user.name = name;
  if (phone !== undefined) user.phone = phone;

  if (email !== undefined && email.toLowerCase() !== user.email) {
    const duplicate = await User.findOne({ email: email.toLowerCase(), _id: { $ne: user._id } });
    if (duplicate) throw new ApiError(409, 'An account with this email already exists.');
    user.email = email.toLowerCase();
  }

  if (password) {
    // Self-service password changes require the existing password. An admin
    // resetting another user's password does not, but the old password cannot
    // be read or exposed.
    if (isSelf) {
      if (!currentPassword) {
        throw new ApiError(400, 'Current password is required to set a new password.');
      }
      const matches = await user.comparePassword(currentPassword);
      if (!matches) throw new ApiError(400, 'Current password is incorrect.');
    }
    user.password = password;
  }

  await user.save();
  res.status(200).json({
    success: true,
    message: 'Profile updated successfully.',
    user: user.toJSON()
  });
});

const deleteUser = asyncHandler(async (req, res) => {
  const isSelf = req.user._id.toString() === req.params.id;
  if (!isSelf && req.user.role !== 'admin') {
    throw new ApiError(403, 'You can only delete your own account.');
  }

  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found.');

  if (user.role === 'admin') {
    const adminCount = await User.countDocuments({ role: 'admin' });
    if (adminCount <= 1) {
      throw new ApiError(409, 'The last administrator account cannot be deleted.');
    }
  }

  await user.deleteOne();
  res.status(200).json({
    success: true,
    message: 'Account deleted successfully. Historical bookings are retained.'
  });
});

module.exports = { listUsers, getUser, updateUser, deleteUser };
