import express from 'express';
import dotenv from 'dotenv';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { createRequire } from 'module';
import { rateLimit } from 'express-rate-limit';
import mongoose, {
  connectMongo,
  testDatabaseConnection,
  closeDatabasePool,
} from './config/database.js';
import homeRoutes from './routes/homeRoutes.js';
import authRoutes from './routes/authRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import wishlistRoutes from './routes/wishlistRoutes.js';
import catalogRoutes from './routes/catalogRoutes.js';
import packageRoutes from './routes/packageRoutes.js';
import { fetchDatabasePackageByIdOrSlug } from './services/packageCustomizationService.js';
import { processDueGuideNotifications } from './services/bookingService.js';
import { notFoundHandler, errorHandler } from './middleware/errorMiddleware.js';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 5000);
if (!Number.isInteger(PORT) || PORT <= 0 || PORT > 65535) {
  throw new Error(`[Startup] Invalid PORT configuration: "${process.env.PORT}"`);
}

console.log(`[Startup] Initializing VOYANTRA backend (NODE_ENV=${process.env.NODE_ENV || 'development'}, PORT=${PORT})...`);

app.set('trust proxy', 1);

const normalizeOrigin = (origin) =>
  String(origin || '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/\/+$/, '');

const envOrigins = String(process.env.CLIENT_URL || '')
  .split(',')
  .concat(String(process.env.CORS_ORIGINS || '').split(','))
  .concat(String(process.env.VERCEL_PREVIEW_ORIGINS || '').split(','))
  .map(normalizeOrigin)
  .filter(Boolean);

const devOrigins =
  process.env.NODE_ENV === 'production' && process.env.ALLOW_LOCALHOST_CORS !== 'true'
    ? []
    : [
        'http://localhost:5173',
        'http://localhost:4173',
        'http://127.0.0.1:5173',
        'http://127.0.0.1:4173',
      ];

const approvedOrigins = [
  'https://voyantra-self.vercel.app',
  'https://voyantra-p7k7m9wb9-vishu-cc01.vercel.app',
  ...devOrigins,
  ...envOrigins,
];

const allowedOrigins = new Set(approvedOrigins);
const trustedPreviewPattern = /^https:\/\/voyantra-[a-z0-9-]+-vishu-cc01\.vercel\.app$/i;

const isOriginAllowed = (origin) => {
  const normalized = normalizeOrigin(origin);
  if (!normalized) return true;
  if (allowedOrigins.has(normalized)) return true;
  if (trustedPreviewPattern.test(normalized)) return true;
  return false;
};

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) {
      return callback(null, true);
    }
    const normalized = normalizeOrigin(origin);
    if (isOriginAllowed(normalized)) {
      return callback(null, true);
    }
    const err = new Error(`Origin ${normalized} not allowed by CORS policy.`);
    err.statusCode = 403;
    err.isOperational = true;
    return callback(err);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  optionsSuccessStatus: 204,
};

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(cors(corsOptions));
app.options('/{*splat}', cors(corsOptions));

app.use(
  express.json({
    limit: '2mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.get('/', (_req, res) => {
  res.json({
    success: true,
    service: 'VOYANTRA API',
    tagline: 'Your Journey, Your Way.',
    status: 'online',
  });
});

app.get('/api/health', async (_req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  if (!process.env.MONGODB_URI || !dbReady) {
    return res.status(503).json({
      success: false,
      status: 'unavailable',
      database: process.env.MONGODB_URI ? 'connecting_or_disconnected' : 'not_configured',
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  }
  return res.status(200).json({
    success: true,
    status: 'ok',
    database: 'connected',
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/ready', async (_req, res) => {
  try {
    await testDatabaseConnection();
    res.json({
      success: true,
      status: 'ready',
      database: 'connected',
      provider: 'mongodb',
    });
  } catch (error) {
    console.error('[Readiness] Database check failed:', error.message);
    res.status(503).json({
      success: false,
      status: 'unavailable',
      message: 'Database connection unavailable.',
    });
  }
});

// Ensure MongoDB is connected before handling database-dependent API routes
const ensureDatabaseReady = async (req, res, next) => {
  if (mongoose.connection.readyState === 1) {
    return next();
  }
  try {
    await connectMongo();
    return next();
  } catch (error) {
    console.error(`[DB Guard] Unavailable for ${req.method} ${req.originalUrl}:`, error.message);
    return res.status(503).json({
      success: false,
      message: 'Database connection unavailable. Please try again shortly.',
    });
  }
};

app.use('/api', (req, res, next) => {
  if (
    req.path === '/health' ||
    req.path === '/ready' ||
    req.path === '/packages/checkout-config' ||
    req.path.endsWith('/itinerary-pdf')
  ) {
    return next();
  }
  return ensureDatabaseReady(req, res, next);
});

// Mount Gemini AI package details & preview-quote endpoints with native MongoDB caching & rate limiting
const require = createRequire(import.meta.url);
const voyantraAi = require('./voyantra-ai/index.cjs');
const aiGuard = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'rate_limited' },
});
const lazyNativeDb = {
  collection(name) {
    if (!mongoose.connection.db) {
      throw new Error('Database connection unavailable.');
    }
    return mongoose.connection.db.collection(name);
  },
};
const defaultCatalogLookup = voyantraAi.catalogLookup(lazyNativeDb);
voyantraAi.mount(app, {
  db: lazyNativeDb,
  guard: aiGuard,
  lookup: async (id) => {
    const fromCatalog = await defaultCatalogLookup(id);
    if (fromCatalog) return fromCatalog;
    const pkg = await fetchDatabasePackageByIdOrSlug(id);
    if (!pkg) return null;
    return {
      id,
      name: pkg.title,
      destination: pkg.destination_name || 'India',
      days: Number(pkg.duration_days || 4),
      nights: Number(pkg.duration_nights || 3),
      summary: pkg.subtitle || pkg.description || '',
      includes:
        (pkg.inclusions || []).map((i) => i.label || i).join(' · ') || 'Stay · Meals · Transfers',
      policies: pkg.cancellation_policy ? [pkg.cancellation_policy] : [],
      adultPaise:
        (pkg.currency || 'INR') === 'INR' && typeof pkg.base_price === 'number'
          ? Math.round(pkg.base_price * 100)
          : null,
    };
  },
});

console.log('[Startup] Registering API routes and error handlers...');
app.use('/api', homeRoutes);
app.use('/api', catalogRoutes);
app.use('/api/packages', packageRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/wishlist', wishlistRoutes);

app.use(notFoundHandler);
app.use(errorHandler);
console.log('[Startup] API routes registered.');

const startServer = () => {
  console.log(`[Startup] Binding HTTP server on 0.0.0.0:${PORT}...`);
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log('Server running on port ' + PORT);
  });

  if (process.env.MONGODB_URI) {
    console.log('[Startup] Initiating non-blocking MongoDB Atlas connection...');
    connectMongo()
      .then(() => {
        console.log('[Startup] MongoDB Atlas initialization complete.');
      })
      .catch((err) => {
        console.error('[Server] Initial MongoDB connection failed:', err.message);
      });
  } else {
    console.warn('[Server] MONGODB_URI is not set; database-backed routes and /api/health will return 503.');
  }

  let guideWorkerInterval = null;
  if (process.env.NODE_ENV !== 'test') {
    const runGuideWorker = () => {
      if (mongoose.connection.readyState !== 1) return;
      processDueGuideNotifications().catch((err) => {
        console.error('[GuideWorker] Error processing due guide notifications:', err.message);
      });
    };
    setTimeout(runGuideWorker, 15000);
    guideWorkerInterval = setInterval(runGuideWorker, 15 * 60 * 1000);
    console.log('[Startup] Guide notification scheduler armed.');
  }

  const shutdown = async (signal) => {
    console.log(`[Server] Received ${signal}. Shutting down gracefully...`);
    if (guideWorkerInterval) clearInterval(guideWorkerInterval);
    server.close(async () => {
      try {
        await closeDatabasePool();
        console.log('[Server] MongoDB connection closed.');
        process.exit(0);
      } catch (err) {
        console.error('[Server] Error closing MongoDB connection:', err.message);
        process.exit(1);
      }
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
};

startServer();

export default app;
