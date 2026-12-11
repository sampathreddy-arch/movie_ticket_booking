require('dotenv').config();
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');

/**
 * Jashwanth / project security requirement:
 * There is no administrator registration endpoint. Admins are created only by
 * this CLI script using secrets from .env. The password is hashed by User's
 * pre-save hook and is never printed.
 */
function validateAdminEnvironment() {
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || '');
  const name = String(process.env.ADMIN_NAME || 'System Administrator').trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('ADMIN_EMAIL must be a valid email address in .env.');
  }
  if (
    password.length < 8 ||
    Buffer.byteLength(password) > 72 ||
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/\d/.test(password)
  ) {
    throw new Error(
      'ADMIN_PASSWORD must be 8-72 characters and contain uppercase, lowercase and a number.'
    );
  }
  return { email, password, name };
}

async function seedAdmin() {
  const { email, password, name } = validateAdminEnvironment();

  await connectDB();

  let admin = await User.findOne({ email }).select('+password');
  if (admin) {
    if (admin.role !== 'admin') throw new Error('Email belongs to a customer. Choose a separate admin address.');
    admin.name = name;
    admin.role = 'admin';
    admin.password = password;
    await admin.save();
    console.log(`Administrator updated securely: ${email}`);
  } else {
    admin = await User.create({ name, email, password, role: 'admin', phone: '' });
    console.log(`Administrator created securely: ${email}`);
  }

  console.log(`Admin user ID: ${admin._id}`);
  console.log('Password was hashed with bcrypt; no plain-text password was logged or stored.');
}

seedAdmin()
  .then(async () => {
    await disconnectDB();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error('Admin seed failed:', error.message);
    await disconnectDB().catch(() => {});
    process.exit(1);
  });
