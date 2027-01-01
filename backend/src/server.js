// ============================================================
// LSC ExamHub - Server Entrypoint
// ============================================================

const app = require('./app');
const env = require('./config/env');
const prisma = require('./config/database');
const { ensureFullSchemaSync } = require('./utils/schemaSync');

const server = app.listen(env.port, async () => {
  try {
    // Verify database connectivity and sync additive schema columns
    await prisma.$connect();
    await ensureFullSchemaSync(prisma);
    console.log(`====================================================`);
    console.log(`🎓 LSC ExamHub Backend Server (Learn Study Center)`);
    console.log(`🚀 API active on: http://localhost:${env.port}${env.apiPrefix}`);
    console.log(`🛡️  Security headers, CORS & Rate limiting enabled`);
    console.log(`🗄️  Connected to MySQL on port 3306`);
    console.log(`====================================================`);
  } catch (error) {
    console.error('❌ Database connection failed on startup:', error.message);
  }
});

// Keep HTTP connections responsive under concurrent multi-device requests
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`❌ Port ${env.port} is already in use by another process.`);
    console.error(`💡 Tip: Run 'npm run clean:ports' or node scripts/free-ports.js`);
    process.exit(1);
  } else {
    console.error('❌ Server startup error:', err);
    process.exit(1);
  }
});

// Graceful shutdown handling
process.on('SIGTERM', () => {
  console.log('SIGTERM received. Shutting down gracefully...');
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT received. Shutting down gracefully...');
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
});
