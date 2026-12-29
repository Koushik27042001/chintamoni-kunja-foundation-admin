const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const dotenv = require('dotenv');
const connectDB = require('./config/db');
const { checkHealth } = require('./controllers/healthController');

// Load environment variables
dotenv.config();

if (process.env.NODE_ENV === 'production' && Buffer.byteLength(process.env.JWT_SECRET || '') < 32) {
  throw new Error('Production requires a JWT_SECRET of at least 32 bytes.');
}

// Connect to MongoDB Atlas
const databaseStartup = connectDB();

const app = express();

// Enable trust proxy (essential for Render and reverse proxies)
app.set('trust proxy', 1);

// Security Headers (configured to allow cross-origin API and asset access)
app.use(
  helmet({
    crossOriginResourcePolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);

// HTTP Response Compression
app.use(compression());

// Production CORS Configuration
const allowedOrigins = new Set([
  ...(process.env.CLIENT_URL || '').split(',').map((origin) => origin.trim().replace(/\/$/, '')),
  ...(process.env.NODE_ENV === 'production' ? [] : [
    'http://localhost:5173',
    'http://localhost:3000',
    'http://localhost:4173',
  ]),
].filter(Boolean));

const corsOptions = {
  origin: (origin, callback) => callback(null, !origin || allowedOrigins.has(origin)),
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Body Parser Middleware
app.use(express.json({
  limit: '10mb',
  verify: (req, res, buffer) => {
    const path = req.path.replace(/\/+/g, '/');
    if (req.method === 'POST' && /^\/(?:api\/)?payment\/webhook\/?$/i.test(path)) {
      req.rawBody = buffer;
    }
  },
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// NoSQL Injection Sanitizer Middleware (Strips $ operators and prohibited field paths)
const { noSqlSanitizer } = require('./middleware/noSqlSanitizer');
app.use(noSqlSanitizer);

// URL Sanitizer Middleware (Eliminates accidental double slashes e.g. //donations -> /donations)
app.use((req, res, next) => {
  if (req.url && req.url.includes('//')) {
    req.url = req.url.replace(/\/+/g, '/');
  }
  next();
});

// Health Check Routes (Required for Render health monitoring probes)
const handleHealthCheck = (req, res) => {
  const mongoose = require('mongoose');
  const dbStatus = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  res.status(200).json({
    status: 'healthy',
    environment: process.env.NODE_ENV || 'production',
    database: dbStatus,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
};

app.get('/health', handleHealthCheck);

// Route Controllers
const authRoutes = require('./routes/authRoutes');
const itemRoutes = require('./routes/itemRoutes');
const contactRoutes = require('./routes/contactRoutes');
const memberRoutes = require('./routes/memberRoutes');
const donationRoutes = require('./routes/donationRoutes');
const agentRoutes = require('./routes/agentRoutes');
const eventRoutes = require('./routes/eventRoutes');
const blogRoutes = require('./routes/blogRoutes');
const galleryRoutes = require('./routes/galleryRoutes');
const backupRoutes = require('./routes/backupRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const devoteeRoutes = require('./routes/devoteeRoutes');
const batchRoutes = require('./routes/batchRoutes');
const bookRoutes = require('./routes/bookRoutes');
const dispatchRoutes = require('./routes/dispatchRoutes');
const returnRoutes = require('./routes/returnRoutes');
const settlementRoutes = require('./routes/settlementRoutes');
const aiRoutes = require('./routes/aiRoutes');

const { requireAdmin } = require('./middleware/authMiddleware');

function mountRoutes(path, router, allowPublic = () => false) {
  const guard = (req, res, next) => {
    if (process.env.NODE_ENV === 'production' && !req.secure) {
      return res.status(403).json({ success: false, message: 'HTTPS is required.' });
    }
    if (allowPublic(req)) return next();
    res.set('Cache-Control', 'no-store');
    return requireAdmin(req, res, next);
  };

  app.use(['/api' + path, path], guard, router);
}

const matches = (req, method, path) =>
  req.method === method && req.path.replace(/\/$/, '').toLowerCase() === path;
const publicRead = (req) => req.method === 'GET' || req.method === 'HEAD';

mountRoutes('/auth', authRoutes, (req) => matches(req, 'POST', '/login'));
mountRoutes('/items', itemRoutes);
mountRoutes('/contact', contactRoutes, req => matches(req, 'POST', ''));
mountRoutes('/members', memberRoutes);
mountRoutes('/donations', donationRoutes);
mountRoutes('/payment', paymentRoutes, (req) =>
  matches(req, 'GET', '/config') || matches(req, 'POST', '/webhook')
);
mountRoutes('/devotees', devoteeRoutes);
mountRoutes('/batches', batchRoutes);
mountRoutes('/books', bookRoutes);
mountRoutes('/dispatch', dispatchRoutes);
mountRoutes('/returns', returnRoutes);
mountRoutes('/settlements', settlementRoutes);
mountRoutes('/ai', aiRoutes);
mountRoutes('/agents', agentRoutes);
mountRoutes('/events', eventRoutes, publicRead);
mountRoutes('/blogs', blogRoutes, publicRead);
mountRoutes('/gallery', galleryRoutes, publicRead);
mountRoutes('/backup', backupRoutes);

// Welcome Root Route
app.get('/', (req, res) => {
  res.json({
    name: 'Sri Sri Chintamoni Kunja Foundation API',
    status: 'active',
    version: '1.0.0',
  });
});

// 404 Route Handler for undefined routes
app.use('/api/*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `API Route not found: ${req.originalUrl}`,
  });
});

// Centralized Error Handling Middleware
app.use((err, req, res, next) => {
  const statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  console.error(`❌ [Error ${statusCode}]: ${err.message}`);
  
  res.status(statusCode).json({
    success: false,
    message: process.env.NODE_ENV === 'production' ? 'Request could not be processed.' : err.message,
    ...(process.env.NODE_ENV !== 'production' && { stack: err.stack }),
  });
});

// Start Server on 0.0.0.0 (Mandatory for Render container binding)
const PORT = process.env.PORT || 5000;
const HOST = '0.0.0.0';

const server = app.listen(PORT, HOST, () => {
  console.log(`🚀 Production server running on http://${HOST}:${PORT}`);
  console.log(`🌿 Environment: ${process.env.NODE_ENV || 'production'}`);
});

async function logHealthReport() {
  try {
    const report = await checkHealth();
    const log = report.status === 'healthy' ? console.log : console.warn;
    log('[Health]', JSON.stringify(report));
  } catch {
    console.error('[Health] Could not generate the health report.');
  }
}

databaseStartup.then(logHealthReport);
const healthReportTimer = setInterval(logHealthReport, 5 * 60 * 1000);
healthReportTimer.unref();

// Graceful Shutdown for zero-downtime rolling deploys on Render
const handleGracefulShutdown = (signal) => {
  clearInterval(healthReportTimer);
  console.log(`\n🛑 Received ${signal}. Starting graceful shutdown...`);
  server.close(async () => {
    console.log('🔒 Closed remaining HTTP connections.');
    try {
      const mongoose = require('mongoose');
      await mongoose.connection.close(false);
      console.log('📦 Closed MongoDB connection.');
      process.exit(0);
    } catch (err) {
      console.error('Error closing database:', err.message);
      process.exit(1);
    }
  });

  // Force shutdown if connections do not close within 10s
  setTimeout(() => {
    console.error('⚠️ Forcing shutdown after timeout.');
    process.exit(1);
  }, 10000);
};

process.on('SIGTERM', () => handleGracefulShutdown('SIGTERM'));
process.on('SIGINT', () => handleGracefulShutdown('SIGINT'));
