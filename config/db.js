const mongoose = require('mongoose');

/**
 * Jashwanth (252U1R7084) - Checkpoint 1
 * Central MongoDB connection. Works with MongoDB Atlas replica sets, which are
 * required for the multi-seat booking transactions used by this project.
 */
async function connectDB(uri = process.env.MONGODB_URI) {
  if (!uri) {
    throw new Error(
      'MONGODB_URI is missing. Copy .env.example to .env and add your MongoDB Atlas connection string.'
    );
  }

  mongoose.set('strictQuery', true);

  try {
    const connection = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      maxPoolSize: 10
    });

    console.log(`MongoDB connected: ${connection.connection.host} / ${connection.connection.name}`);
    return connection;
  } catch (error) {
    console.error('MongoDB connection failed:', error.message);
    throw error;
  }
}

async function disconnectDB() {
  await mongoose.disconnect();
}

module.exports = { connectDB, disconnectDB };
