const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');

const { connectDB } = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const showRoutes = require('./routes/showRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const adminRoutes = require('./routes/adminRoutes');
const { mongoSanitize } = require('./utils/sanitize');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const app = express();

/**
 * Jashwanth (252U1R7084) - Checkpoint 1
 * Express application setup, security headers, CORS, rate limiting, static
 * frontend hosting and API route composition.
 */
if (process.env.NODE_ENV === 'production' || process.env.VERCEL) app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null
      }
    },
    crossOriginEmbedderPolicy: false
  })
);

const configuredOrigins = (
  process.env.CORS_ORIGINS ||
  process.env.RENDER_EXTERNAL_URL ||
  process.env.CLIENT_URL ||
  `http://localhost:${process.env.PORT || 5000}`
)
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

/**
 * Checks whether the browser Origin header matches the host serving the page.
 * Browsers send Origin on same-origin POST/fetch requests, so same-host
 * requests must be permitted regardless of localhost vs 127.0.0.1 or proxy URL.
 */
function isSameOriginRequest(origin, req) {
  const hostHeader = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  if (!hostHeader) return false;
  try {
    const parsed = new URL(origin);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.host === hostHeader;
  } catch {
    return false;
  }
}

app.use(
  cors((req, callback) => {
    const origin = req.headers.origin;
    const normalizedOrigin = origin ? origin.trim().replace(/\/+$/, '') : '';
    const allowed =
      !origin ||
      isSameOriginRequest(normalizedOrigin, req) ||
      configuredOrigins.includes(normalizedOrigin);

    if (allowed) {
      return callback(null, {
        origin: true,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization']
      });
    }

    return callback(Object.assign(new Error('Origin is not allowed by CORS.'), { statusCode: 403 }));
  })
);

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_MAX || 500),
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) =>
    res.status(429).json({
      success: false,
      message: 'Too many requests. Please wait a few minutes and try again.'
    })
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT_MAX || 100),
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) =>
    res.status(429).json({
      success: false,
      message: 'Too many authentication attempts. Please try again later.'
    })
});

app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(cookieParser());
app.use(mongoSanitize);

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
}

app.use(['/api/auth/login', '/api/auth/register'], authLimiter);

// Ensure MongoDB connects lazily in serverless runtimes (such as Vercel) where
// app.js is invoked without server.js running startup bootstrap.
app.use('/api', async (_req, _res, next) => {
  if (process.env.NODE_ENV === 'test' || mongoose.connection.readyState === 1 || !process.env.MONGODB_URI) {
    return next();
  }
  try {
    await connectDB();
    return next();
  } catch (error) {
    return next(error);
  }
});

/**
 * Public health check used by checkpoint 1 and deployment monitors.
 * It reveals only high-level connection state, never connection credentials.
 */
app.get('/api/health', (_req, res) => {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  const databaseState = states[mongoose.connection.readyState] || 'unknown';
  const healthy = mongoose.connection.readyState === 1;
  res.status(healthy ? 200 : 503).json({
    success: healthy,
    message: healthy ? 'API and MongoDB are healthy.' : 'API is running but MongoDB is not connected.',
    service: 'movie-ticket-booking',
    environment: process.env.NODE_ENV || 'development',
    uptimeSeconds: Math.floor(process.uptime()),
    database: databaseState,
    timestamp: new Date().toISOString()
  });
});

app.use('/api', generalLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/shows', showRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/admin', adminRoutes);

// Serve the complete static frontend from /public.
app.get('/pages/index.html', (_req, res) => res.redirect(301, '/'));
app.use(
  express.static(path.join(__dirname, 'public'), {
    extensions: ['html'],
    maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0
  })
);

// API 404s stay JSON. Browser 404s receive the styled error page.
app.use('/api', notFound);
app.use((req, res, next) => {
  if (req.method === 'GET' && req.accepts('html')) {
    return res.status(404).sendFile(path.join(__dirname, 'public', 'pages', '404.html'));
  }
  return next();
});

app.use(notFound);
app.use(errorHandler);

module.exports = app;
