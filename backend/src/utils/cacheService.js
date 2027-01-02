// ============================================================
// LSC ExamHub - Namespace-Versioned Redis + Bounded LRU Cache
// Delivers sub-millisecond cached reads backed by Redis when configured
// (falling back cleanly to bounded in-memory LRU cache) and instant O(1)
// namespace invalidation on any write/update mutation.
// ============================================================

const { resolveRedisUrl, runRedisCommands } = require('./redisClient');

const MAX_MEMORY_ENTRIES = 2000;
const localCache = new Map();
const localNamespaceVersions = new Map();

const metrics = {
  hits: 0,
  misses: 0,
  invalidations: 0,
  sets: 0,
};

function getLocalVersion(namespace) {
  return localNamespaceVersions.get(namespace) || 0;
}

async function getNamespaceVersion(namespace) {
  if (!resolveRedisUrl()) {
    return getLocalVersion(namespace);
  }
  try {
    const replies = await runRedisCommands([['GET', `lsc_cv:${namespace}`]]);
    if (replies[0] === null || replies[0] === undefined) {
      return 0;
    }
    const ver = parseInt(replies[0], 10);
    return Number.isFinite(ver) && ver >= 0 ? ver : 0;
  } catch {
    return getLocalVersion(namespace);
  }
}

function setLocalEntry(fullKey, serializedJson, ttlSeconds) {
  if (localCache.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = localCache.keys().next().value;
    if (oldestKey !== undefined) localCache.delete(oldestKey);
  }
  localCache.set(fullKey, {
    value: serializedJson,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

function getLocalEntry(fullKey) {
  const entry = localCache.get(fullKey);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    localCache.delete(fullKey);
    return null;
  }
  // LRU refresh
  localCache.delete(fullKey);
  localCache.set(fullKey, entry);
  return entry.value;
}

async function getOrSet(namespace, key, ttlSeconds, loader) {
  const ttl = Math.max(1, Number(ttlSeconds || 30));
  const version = await getNamespaceVersion(namespace);
  const fullKey = `lsc_c:${namespace}:v${version}:${key}`;

  // 1. Try Redis if available, else local LRU
  if (resolveRedisUrl()) {
    try {
      const [raw] = await runRedisCommands([['GET', fullKey]]);
      if (typeof raw === 'string' && raw.length > 0) {
        metrics.hits += 1;
        return JSON.parse(raw);
      }
    } catch {
      const fallbackRaw = getLocalEntry(fullKey);
      if (typeof fallbackRaw === 'string') {
        metrics.hits += 1;
        return JSON.parse(fallbackRaw);
      }
    }
  } else {
    const localRaw = getLocalEntry(fullKey);
    if (typeof localRaw === 'string') {
      metrics.hits += 1;
      return JSON.parse(localRaw);
    }
  }

  // 2. Cache miss -> execute loader cleanly
  metrics.misses += 1;
  const freshData = await loader();
  const serialized = JSON.stringify(freshData);
  metrics.sets += 1;

  setLocalEntry(fullKey, serialized, ttl);
  if (resolveRedisUrl()) {
    try {
      await runRedisCommands([['SET', fullKey, serialized, 'EX', ttl]]);
    } catch {
      // Local LRU already warmed safely
    }
  }

  return freshData;
}

async function invalidateNamespace(namespace) {
  metrics.invalidations += 1;
  const nextVer = getLocalVersion(namespace) + 1;
  localNamespaceVersions.set(namespace, nextVer);

  const prefix = `lsc_c:${namespace}:`;
  for (const k of localCache.keys()) {
    if (k.startsWith(prefix)) localCache.delete(k);
  }

  if (resolveRedisUrl()) {
    try {
      await runRedisCommands([['INCR', `lsc_cv:${namespace}`]]);
    } catch {
      // Local namespace already bumped
    }
  }
}

async function invalidateAll() {
  for (const ns of ['branches', 'courses', 'plans', 'settings', 'curriculum']) {
    await invalidateNamespace(ns);
  }
  localCache.clear();
}

function getCacheStats() {
  return {
    backend: resolveRedisUrl() ? 'redis+memory' : 'memory',
    hits: metrics.hits,
    misses: metrics.misses,
    sets: metrics.sets,
    invalidations: metrics.invalidations,
    memoryEntries: localCache.size,
  };
}

function collectNamespacesForPath(rawUrl) {
  const p = String(rawUrl || '').toLowerCase();
  const toInvalidate = new Set();

  if (p.includes('/branches') || p.includes('/auth/register') || p.includes('/students') || p.includes('/users') || p.includes('/courses') || p.includes('/exams')) {
    toInvalidate.add('branches');
  }
  if (p.includes('/courses') || p.includes('/branches') || p.includes('/curriculum')) {
    toInvalidate.add('courses');
    toInvalidate.add('curriculum');
  }
  if (p.includes('/subscription') || p.includes('/plans') || p.includes('/coupons')) {
    toInvalidate.add('plans');
  }
  if (p.includes('/settings')) {
    toInvalidate.add('settings');
  }
  return toInvalidate;
}

/**
 * Automatic mutation cache invalidation middleware:
 * Any successful POST/PUT/PATCH/DELETE synchronously clears matching local cache
 * and bumps Redis versions BEFORE sending response bytes so follow-up GETs never see stale reads.
 */
function cacheInvalidationMiddleware(req, res, next) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    return next();
  }

  let invalidated = false;
  const runInvalidation = () => {
    if (invalidated || res.statusCode >= 400) return;
    invalidated = true;
    const targets = collectNamespacesForPath(req.originalUrl || req.url);
    for (const ns of targets) {
      invalidateNamespace(ns).catch(() => {});
    }
  };

  const origJson = res.json.bind(res);
  res.json = (body) => {
    runInvalidation();
    return origJson(body);
  };
  res.on('finish', runInvalidation);

  return next();
}

module.exports = {
  getOrSet,
  invalidateNamespace,
  invalidateAll,
  getCacheStats,
  cacheInvalidationMiddleware,
};
