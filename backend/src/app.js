// ============================================================
// LSC ExamHub - Express Application Bootstrap
// ============================================================

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const path = require('path');
const zlib = require('zlib');
const env = require('./config/env');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const { generalLimiter } = require('./middleware/rateLimiter');
const { vulgarLinkMiddleware } = require('./utils/linkFilter');
const { handleMcpRequest } = require('./utils/seoAndSecurity');
const { cacheInvalidationMiddleware, getCacheStats } = require('./utils/cacheService');
const { defaultQueue } = require('./utils/jobQueue');
const { getAllCircuitBreakerStates } = require('./utils/circuitBreaker');

// Route modules
const authRoutes = require('./modules/auth/auth.routes');
const studentRoutes = require('./modules/students/student.routes');
const courseRoutes = require('./modules/courses/course.routes');
const materialRoutes = require('./modules/materials/material.routes');
const subscriptionRoutes = require('./modules/subscriptions/subscription.routes');
const questionRoutes = require('./modules/questions/question.routes');
const examRoutes = require('./modules/exams/exam.routes');
const attemptRoutes = require('./modules/attempts/attempt.routes');
const resultRoutes = require('./modules/results/result.routes');
const performanceRoutes = require('./modules/performance/performance.routes');
const retakeRoutes = require('./modules/retakes/retake.routes');
const omrRoutes = require('./modules/omr/omr.routes');
const notificationRoutes = require('./modules/notifications/notification.routes');
const auditRoutes = require('./modules/audit/audit.routes');
const settingsRoutes = require('./modules/settings/settings.routes');
const userRoutes = require('./modules/users/user.routes');
const assignmentRoutes = require('./modules/assignments/assignment.routes');
const deletionRequestRoutes = require('./modules/deletion-requests/deletion-request.routes');
const curriculumRoutes = require('./modules/curriculum/curriculum.routes');
const branchRoutes = require('./modules/branches/branch.routes');
const postRoutes = require('./modules/posts/post.routes');
const inquiryRoutes = require('./modules/inquiries/inquiry.routes');
const certificateRoutes = require('./modules/certificates/certificate.routes');
const onlineClassRoutes = require('./modules/online-classes/onlineClass.routes');
const bulkRoutes = require('./modules/bulk/bulk.routes');
const bulkImportRoutes = require('./modules/bulk/bulkImport.routes');
const couponRoutes = require('./modules/coupons/coupon.routes');

const app = express();
app.set('trust proxy', 1);

// Native HTTP Gzip compression for JSON & text responses >= 1 KB
app.use((req, res, next) => {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (req.method === 'HEAD' || !/\bgzip\b/i.test(acceptEncoding)) {
    return next();
  }

  const origSend = res.send.bind(res);
  res.send = (body) => {
    if (
      res.headersSent ||
      res.getHeader('Content-Encoding') ||
      res.statusCode === 204 ||
      res.statusCode === 304 ||
      body === undefined ||
      body === null
    ) {
      return origSend(body);
    }

    let raw = body;
    let implicitType = null;
    if (typeof body === 'object' && !Buffer.isBuffer(body)) {
      if (!res.getHeader('Content-Type')) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      raw = JSON.stringify(body);
    } else if (typeof body === 'string') {
      implicitType = 'text/html; charset=utf-8';
    }

    const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw), 'utf8');
    if (buf.length < 1024) {
      return origSend(body);
    }

    if (!res.getHeader('Content-Type') && implicitType) {
      res.setHeader('Content-Type', implicitType);
    }

    zlib.gzip(buf, { level: zlib.constants.Z_BEST_SPEED }, (err, compressed) => {
      if (err || res.headersSent) {
        return origSend(body);
      }
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', String(compressed.length));
      return res.end(compressed);
    });
    return res;
  };

  return next();
});

// Security HTTP headers (Next.js App Router + dynamic QR/preview safe CSP)
const SECURITY_CSP_DIRECTIVES = {
  defaultSrc: ["'self'"],
  baseUri: ["'self'"],
  objectSrc: ["'none'"],
  frameAncestors: ["'self'"],
  scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
  styleSrc: ["'self'", "'unsafe-inline'"],
  imgSrc: ["'self'", 'data:', 'blob:', 'https:', 'http:'],
  fontSrc: ["'self'", 'data:'],
  connectSrc: ["'self'", 'https:', 'http:'],
  frameSrc: ["'self'", 'https://maps.google.com', 'https://www.google.com'],
  formAction: ["'self'"],
};

app.use(
  helmet({
    crossOriginResourcePolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    contentSecurityPolicy: {
      directives: SECURITY_CSP_DIRECTIVES,
    },
  })
);
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=(self)');
  next();
});

// CORS configuration (supports localhost, 127.0.0.1, configured origins, and local LAN phones/tablets)
const allowedOrigins = [
  ...(Array.isArray(env.corsOrigins) ? env.corsOrigins : [env.corsOrigin]),
  'http://localhost:3000',
  'http://127.0.0.1:3000',
].filter(Boolean);
const localNetworkRegex = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})(:\d+)?$/i;

app.use(
  cors((req, callback) => {
    const origin = req.header('Origin');
    const forwardedHost = (req.header('x-forwarded-host') || req.header('host') || '').split(',')[0].trim();
    const sameHostHttp = forwardedHost ? `http://${forwardedHost}` : '';
    const sameHostHttps = forwardedHost ? `https://${forwardedHost}` : '';

    if (
      !origin ||
      allowedOrigins.includes(origin) ||
      localNetworkRegex.test(origin) ||
      (forwardedHost && (origin === sameHostHttp || origin === sameHostHttps))
    ) {
      return callback(null, {
        origin: true,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Refresh-Token'],
        exposedHeaders: ['X-New-Access-Token'],
      });
    }
    return callback(new Error('Origin not permitted by CORS'));
  })
);

// Body parsers (preserve rawBody bytes for payment webhook HMAC verification)
app.use(
  express.json({
    limit: '10mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser(env.cookieSecret));

// Static uploads folder with cache headers
app.use(
  '/uploads',
  express.static(path.join(__dirname, '../uploads'), {
    maxAge: '7d',
    etag: true,
    lastModified: true,
  })
);

// Prevent browser/CDN HTTP caching of dynamic authenticated or live API responses
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

// General rate limiter
app.use('/api', generalLimiter);

// Automatic vulgar/adult link detection & rejection across write payloads
app.use('/api', vulgarLinkMiddleware);

// Automatic namespace cache invalidation on mutating API calls
app.use('/api', cacheInvalidationMiddleware);

// Health check endpoint (includes cluster worker ID, cache, queue & circuit breaker health)
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    system: 'LSC ExamHub API',
    organization: 'Learn Study Center',
    pid: process.pid,
    workerId: process.env.LSC_WORKER_ID || 'single',
    cache: getCacheStats(),
    queue: defaultQueue.getStats(),
    circuitBreakers: getAllCircuitBreakerStates(),
    timestamp: new Date().toISOString(),
  });
});

// Mount versioned REST APIs
const api = express.Router();
api.use('/auth', authRoutes);
api.use('/students', studentRoutes);
api.use('/courses', courseRoutes);
api.use('/curriculum', curriculumRoutes);
api.use('/materials', materialRoutes);
api.use('/subscriptions', subscriptionRoutes);
api.use('/my-subscription', (req, res, next) => {
  req.url = '/my-subscription' + (req.url === '/' ? '' : req.url);
  subscriptionRoutes(req, res, next);
});
api.use('/subscription-plans', (req, res, next) => {
  if (req.url === '' || req.url === '/') {
    req.url = '/plans';
  } else if (!req.url.startsWith('/plans')) {
    req.url = '/plans' + req.url;
  }
  subscriptionRoutes(req, res, next);
});
api.use('/payments', (req, res, next) => {
  req.url = '/payments' + req.url;
  subscriptionRoutes(req, res, next);
});
api.use('/questions', questionRoutes);
api.use('/', attemptRoutes); // Mount before /exams so POST /exams/:id/start avoids double authenticate
api.use('/exams', examRoutes);
api.use('/results', resultRoutes);
api.use('/performance', performanceRoutes);
api.use('/retake-requests', retakeRoutes);
api.use('/retakes', retakeRoutes);
api.use('/omr', omrRoutes);
api.use('/notifications', notificationRoutes);
api.use('/audit-logs', auditRoutes);
api.use('/settings', settingsRoutes);
api.use('/users', userRoutes);
api.use('/user-requests', (req, res, next) => {
  req.url = '/requests' + req.url;
  userRoutes(req, res, next);
});
api.use('/assignments', assignmentRoutes);
api.use('/deletion-requests', deletionRequestRoutes);
api.use('/branches', branchRoutes);
api.use('/posts', postRoutes);
api.use('/inquiries', inquiryRoutes);
api.use('/certificates', certificateRoutes);
api.use('/online-classes', onlineClassRoutes);
api.use('/bulk', bulkImportRoutes);
api.use('/bulk-delete', bulkRoutes);
api.use('/coupons', couponRoutes);
api.all('/mcp', handleMcpRequest);

app.use(env.apiPrefix, api);

// 404 handler
app.use(notFoundHandler);

// Central error handler
app.use(errorHandler);

module.exports = app;
