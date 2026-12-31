// ============================================================
// LSC ExamHub - Database Client Configuration
// ============================================================

const { PrismaClient } = require('@prisma/client');

function buildPooledDatabaseUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
  if (rawUrl.includes('connection_limit=')) return rawUrl;
  const separator = rawUrl.includes('?') ? '&' : '?';
  return `${rawUrl}${separator}connection_limit=20&pool_timeout=15`;
}

const pooledUrl = buildPooledDatabaseUrl(process.env.DATABASE_URL);

const prisma = new PrismaClient({
  ...(pooledUrl ? { datasources: { db: { url: pooledUrl } } } : {}),
  log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
});

module.exports = prisma;
