// ============================================================
// LSC ExamHub - Unified Production Entrypoint (Single Port / Socket)
// Serves Next.js Frontend + Express REST API + Uploads on ONE server
// Compatible with Hostinger Node.js App, Passenger, VPS, Railway & Render
// ============================================================

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const express = require('express');
const next = require('next');

// Capture hosting-platform PORT (numeric port OR Unix socket path) BEFORE loading .env
const hostProvidedPort = process.env.PORT;

// Ensure production environment unless explicitly overridden
if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'production';
}

// 1. Load single root .env & assemble DATABASE_URL if DB_* fields are provided
require('./backend/src/config/env');

// 2. Ensure upload folders exist on fresh server deployments
const uploadDirs = [
  'backend/uploads',
  'backend/uploads/certificates',
  'backend/uploads/materials',
  'backend/uploads/omr-scans',
  'backend/uploads/student-documents',
  'backend/uploads/posts',
  'backend/uploads/logos',
];
for (const dir of uploadDirs) {
  fs.mkdirSync(path.join(__dirname, dir), { recursive: true });
}

// 3. Auto-generate Prisma Client if missing on fresh Hostinger upload
const prismaClientEntry = path.join(__dirname, 'node_modules', '.prisma', 'client', 'index.js');
const backendPrismaEntry = path.join(__dirname, 'backend', 'node_modules', '.prisma', 'client', 'index.js');
if (!fs.existsSync(prismaClientEntry) && !fs.existsSync(backendPrismaEntry)) {
  console.log('⚙️  Generating Prisma Client for this server environment...');
  execSync('npm --prefix backend run db:generate', { stdio: 'inherit', env: process.env });
}

// 4. Auto-build Next.js frontend if .next production build is missing on fresh upload
const dev = process.env.NODE_ENV === 'development' && process.env.FORCE_NEXT_DEV === '1';
const buildIdPath = path.join(__dirname, 'frontend', '.next', 'BUILD_ID');
if (!dev && !fs.existsSync(buildIdPath)) {
  console.log('⚙️  Building Next.js production frontend (first startup)...');
  execSync('npm --prefix frontend run build', { stdio: 'inherit', env: process.env });
}

const apiApp = require('./backend/src/app');
const prisma = require('./backend/src/config/database');
const mysqlPool = require('./db');
const { applySecurityHeaders, handleSeoAndAiRoutes } = require('./backend/src/utils/seoAndSecurity');
const { ensurePricingSchema } = require('./backend/src/utils/pricingHelper');
const { ensureBranchCourseSchema } = require('./backend/src/modules/branches/branchCourse.service');

const listenTarget = hostProvidedPort
  ? /^\d+$/.test(String(hostProvidedPort).trim())
    ? parseInt(String(hostProvidedPort).trim(), 10)
    : String(hostProvidedPort).trim()
  : 3000;

const nextApp = next({
  dev,
  dir: path.join(__dirname, 'frontend'),
});

const nextHandler = nextApp.getRequestHandler();

(async () => {
  try {
    await nextApp.prepare();

    const serverApp = express();
    serverApp.set('trust proxy', 1);
    serverApp.disable('x-powered-by');

    // Direct Express static fast-paths FIRST (immutable hashed assets & icons bypass middleware/Next router)
    serverApp.use(
      '/_next/static',
      express.static(path.join(__dirname, 'frontend', '.next', 'static'), {
        maxAge: '365d',
        immutable: true,
        etag: true,
        lastModified: true,
      })
    );
    serverApp.use(
      '/logo',
      express.static(path.join(__dirname, 'frontend', 'public', 'logo'), {
        maxAge: '7d',
        etag: true,
        lastModified: true,
      })
    );

    // Enforce global security headers and block sensitive dotfiles/server source paths
    serverApp.use(applySecurityHeaders);

    // Dynamic host-aware SEO, GEO (AI Search), Sitemap, and RFC 9116 Security endpoints
    serverApp.use(handleSeoAndAiRoutes);

    // Delegate API, uploaded files, and health routes directly to Express backend without stripping prefixes
    serverApp.use((req, res, nextFn) => {
      if (
        req.path === '/health' ||
        req.path === '/api' ||
        req.path.startsWith('/api/') ||
        req.path === '/uploads' ||
        req.path.startsWith('/uploads/')
      ) {
        return apiApp(req, res, nextFn);
      }
      return nextFn();
    });

    // CDN & Browser Asset Caching Headers (preserves bfcache while caching immutable assets)
    serverApp.use((req, res, nextFn) => {
      if (req.method === 'GET' || req.method === 'HEAD') {
        if (req.path.startsWith('/_next/static/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (req.path === '/service-worker.js') {
          res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
        } else if (req.path.startsWith('/logo/') || req.path === '/manifest.json') {
          res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
        }
      }
      return nextFn();
    });

    // Delegate all frontend routes, SSR dynamic pages, and _next/static assets to Next.js
    serverApp.all('*', (req, res) => nextHandler(req, res));

    const httpServer = serverApp.listen(listenTarget, async () => {
      try {
        // If Hostinger attached a fresh empty MySQL DB, push Prisma schema automatically once
        try {
          const [tables] = await mysqlPool.query("SHOW TABLES LIKE 'users'");
          if (Array.isArray(tables) && tables.length === 0) {
            console.log('⚙️  Empty MySQL database detected — syncing Prisma schema...');
            execSync('npx --prefix backend prisma db push --skip-generate', {
              stdio: 'inherit',
              env: process.env,
            });
          }
        } catch (schemaCheckErr) {
          console.warn('⚠️  Initial schema check skipped:', schemaCheckErr.message);
        }

        await prisma.$connect();
        await Promise.all([ensurePricingSchema(), ensureBranchCourseSchema(prisma)]);
        console.log('====================================================');
        console.log(`🎓 LSC ExamHub Unified Server Active on ${listenTarget}`);
        console.log(`🌐 Frontend + API + Uploads serving from same origin`);
        console.log(`🗄️  Database connection verified`);
        console.log('====================================================');
      } catch (dbErr) {
        console.error('❌ Database connection error on startup:', dbErr.message);
      }
    });

    httpServer.keepAliveTimeout = 65000;
    httpServer.headersTimeout = 66000;

    const shutdown = async () => {
      console.log('Shutting down unified server gracefully...');
      httpServer.close(async () => {
        await prisma.$disconnect().catch(() => {});
        await mysqlPool.end().catch(() => {});
        process.exit(0);
      });
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  } catch (err) {
    console.error('❌ Failed to start unified ExamHub server:', err);
    process.exit(1);
  }
})();
