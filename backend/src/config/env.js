// ============================================================
// LSC ExamHub - Centralized Environment Configuration
// ============================================================

const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// Load the single unified root .env file and support ${VAR} expansion (like Laravel .env)
const rootEnvPath = path.resolve(__dirname, '../../../.env');
if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
}
for (const [k, v] of Object.entries(process.env)) {
  if (typeof v === 'string' && v.includes('${')) {
    process.env[k] = v.replace(/\$\{([A-Z0-9_]+)\}/g, (_, ref) => process.env[ref] || '');
  }
}

// Assemble DATABASE_URL cleanly supporting both (DB_DATABASE/DB_USERNAME) and (DB_NAME/DB_USER)
const resolvedDbName = process.env.DB_DATABASE || process.env.DB_NAME;
const resolvedDbUser = process.env.DB_USERNAME || process.env.DB_USER;
if (!process.env.DATABASE_URL && resolvedDbName && resolvedDbUser) {
  const dbHost = process.env.DB_HOST || '127.0.0.1';
  const dbPort = process.env.DB_PORT || '3306';
  const dbUser = encodeURIComponent(resolvedDbUser);
  const dbPass = process.env.DB_PASSWORD !== undefined ? encodeURIComponent(process.env.DB_PASSWORD) : '';
  const authPart = dbPass ? `${dbUser}:${dbPass}` : dbUser;
  process.env.DATABASE_URL = `mysql://${authPart}@${dbHost}:${dbPort}/${resolvedDbName}`;
}

const rawCorsOrigin = [process.env.CORS_ORIGIN, process.env.APP_URL]
  .filter(Boolean)
  .join(',') || 'http://localhost:3000';
const corsOrigins = Array.from(
  new Set(
    rawCorsOrigin
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  )
);

module.exports = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  apiPrefix: process.env.API_PREFIX || '/api/v1',
  corsOrigin: corsOrigins[0] || 'http://localhost:3000',
  corsOrigins,
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'lsc_default_access_secret_2026',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'lsc_default_refresh_secret_2026',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '7d',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  },
  cookieSecret: process.env.COOKIE_SECRET || 'lsc_cookie_secret_2026',
  uploadDir: process.env.UPLOAD_DIR || './uploads',
  maxFileSizeMb: parseInt(process.env.MAX_FILE_SIZE_MB || '25', 10),
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
    max: parseInt(process.env.RATE_LIMIT_MAX || '2000', 10),
    authMax: parseInt(process.env.AUTH_RATE_LIMIT_MAX || '100', 10),
    redisUrl: (process.env.REDIS_URL || '').trim(),
  },
  payment: {
    webhookSecret: (process.env.PAYMENT_WEBHOOK_SECRET || process.env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
  },
  omr: {
    confidenceThreshold: parseFloat(process.env.OMR_CONFIDENCE_THRESHOLD || '0.75'),
    imageDpi: parseInt(process.env.OMR_IMAGE_DPI || '300', 10),
  }
};
