/**
 * Role 1 - Jashwanth (252U1R7084)
 * Database connection module.
 * Connects to MongoDB Atlas using MONGODB_URI from .env.
 * Includes clear error handling and connection logging.
 */
const mongoose = require('mongoose');

const connectDB = async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not set. Please configure it in your .env file.');
  }

  try {
    mongoose.set('strictQuery', true);
    const conn = await mongoose.connect(uri, {
      // Mongoose 8 uses sensible defaults; options kept minimal.
      serverSelectionTimeoutMS: 10000,
    });
    console.log(`MongoDB connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    // Provide actionable hints for common Atlas issues.
    if (error.message.includes('ENOTFOUND') || error.message.includes('getaddrinfo')) {
      console.error('Hint: Check your internet connection and the cluster hostname in MONGODB_URI.');
    } else if (error.message.toLowerCase().includes('authentication')) {
      console.error('Hint: Check your MongoDB username/password and URL-encode special characters.');
    } else if (error.message.toLowerCase().includes('ip')) {
      console.error('Hint: Add your IP address to the MongoDB Atlas Network Access list.');
    }
    throw new Error('MongoDB connection failed. Check MONGODB_URI and Atlas network access.');
  }
};

module.exports = { connectDB, disconnectDB: () => mongoose.disconnect() };
