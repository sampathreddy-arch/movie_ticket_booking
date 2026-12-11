require('dotenv').config();
const app = require('./app');
const { connectDB, disconnectDB } = require('./config/db');
const User = require('./models/User');
const Show = require('./models/Show');
const Booking = require('./models/Booking');

/**
 * Jashwanth (252U1R7084) - Checkpoint 1
 * Startup checks environment variables, connects to MongoDB Atlas first, then
 * starts the HTTP server. The process fails loudly when configuration is wrong.
 */
function validateEnvironment() {
  const missing = ['MONGODB_URI', 'JWT_SECRET'].filter((key) => !process.env[key]);
  if (missing.length) {
    console.error(`Missing required environment variable(s): ${missing.join(', ')}`);
    console.error('Copy .env.example to .env and fill in the values.');
    process.exit(1);
  }

  if (process.env.JWT_SECRET.length < 32) {
    console.error('JWT_SECRET must be at least 32 characters.');
    process.exit(1);
  }
  if (process.env.NODE_ENV === 'production' && !process.env.RENDER_EXTERNAL_URL && !process.env.CORS_ORIGINS) {
    console.warn('Warning: configure CORS_ORIGINS with your deployed frontend origin in production.');
  }
}

async function start() {
  validateEnvironment();

  try {
    await connectDB();
    // Build the unique email and partial unique seat indexes before accepting
    // traffic. Without this, the first requests could race the index build and
    // the database-level Data Rule guarantee would not yet be active.
    await Promise.all([User.init(), Show.init(), Booking.init()]);
    const port = Number(process.env.PORT) || 5000;
    const server = app.listen(port, process.env.RENDER ? '0.0.0.0' : undefined, () => {
      console.log('--------------------------------------------------');
      console.log(`Movie Ticket Booking System running at http://localhost:${port}`);
      console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`Health check: http://localhost:${port}/api/health`);
      console.log('--------------------------------------------------');
    });

    server.on('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        console.error(`Port ${port} is already in use. Set a different PORT in .env.`);
        process.exit(1);
      }
      console.error('HTTP server error:', error);
    });

    const shutdown = async (signal) => {
      console.log(`\n${signal} received. Closing server...`);
      server.close(async () => {
        await disconnectDB();
        process.exit(0);
      });
      setTimeout(() => process.exit(1), 10000).unref();
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error('Application failed to start:', error.message);
    process.exit(1);
  }
}

start();
