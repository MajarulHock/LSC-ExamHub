// ============================================================
// LSC ExamHub - Cluster-Ready Pluggable Rate Limiting Middleware
// Supports distributed Redis stores (via REDIS_URL RESP2 client) with
// zero-dependency bounded TTL in-memory fallback for single-node hosts.
// ============================================================

const net = require('net');
const tls = require('tls');
const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');

class BoundedMemoryRateStore {
  constructor(windowMs, maxEntries = 20000) {
    this.windowMs = windowMs;
    this.maxEntries = maxEntries;
    this.hits = new Map();
    this.pruneTimer = setInterval(() => this.pruneExpired(), Math.min(windowMs, 60000));
    if (typeof this.pruneTimer.unref === 'function') this.pruneTimer.unref();
  }

  init(options) {
    if (options?.windowMs) this.windowMs = options.windowMs;
  }

  pruneExpired() {
    const now = Date.now();
    for (const [k, entry] of this.hits.entries()) {
      if (entry.resetTime <= now) {
        this.hits.delete(k);
      }
    }
  }

  increment(key) {
    const now = Date.now();
    let entry = this.hits.get(key);
    if (!entry || entry.resetTime <= now) {
      if (this.hits.size >= this.maxEntries) {
        const firstKey = this.hits.keys().next().value;
        if (firstKey !== undefined) this.hits.delete(firstKey);
      }
      entry = { totalHits: 1, resetTime: now + this.windowMs };
      this.hits.set(key, entry);
    } else {
      entry.totalHits += 1;
    }
    return {
      totalHits: entry.totalHits,
      resetTime: new Date(entry.resetTime),
    };
  }

  decrement(key) {
    const entry = this.hits.get(key);
    if (entry && entry.totalHits > 0) {
      entry.totalHits -= 1;
    }
  }

  resetKey(key) {
    this.hits.delete(key);
  }
}

/**
 * Lightweight zero-dependency Redis RESP2 store supporting cluster synchronization
 * via REDIS_URL (e.g. redis://:password@127.0.0.1:6379/0 or rediss://...)
 */
class RedisRateLimitStore {
  constructor({ redisUrl, prefix = 'lsc_rl:', windowMs = 900000 }) {
    this.redisUrl = redisUrl;
    this.prefix = prefix;
    this.windowMs = windowMs;
    this.fallback = new BoundedMemoryRateStore(windowMs);
  }

  init(options) {
    if (options?.windowMs) this.windowMs = options.windowMs;
    this.fallback.init(options);
  }

  async runRedisCommands(commandList) {
    const parsed = new URL(this.redisUrl);
    const isTls = parsed.protocol === 'rediss:';
    const host = parsed.hostname || '127.0.0.1';
    const port = parseInt(parsed.port || (isTls ? '6380' : '6379'), 10);
    const password = parsed.password ? decodeURIComponent(parsed.password) : null;
    const username = parsed.username ? decodeURIComponent(parsed.username) : null;
    const db = parsed.pathname && parsed.pathname.length > 1 ? parseInt(parsed.pathname.slice(1), 10) : 0;

    const encodeCmd = (parts) =>
      `*${parts.length}\r\n` + parts.map((p) => `$${Buffer.byteLength(String(p))}\r\n${String(p)}\r\n`).join('');

    return new Promise((resolve, reject) => {
      const rejectUnauthorized = process.env.REDIS_TLS_REJECT_UNAUTHORIZED !== 'false';
      const socket = isTls
        ? tls.connect({ host, port, rejectUnauthorized })
        : net.createConnection({ host, port });

      socket.setTimeout(1200);
      let raw = '';
      let expectedReplies = 0;

      socket.once('connect', () => {
        const cmds = [];
        if (password) {
          cmds.push(encodeCmd(username ? ['AUTH', username, password] : ['AUTH', password]));
          expectedReplies++;
        }
        if (db > 0) {
          cmds.push(encodeCmd(['SELECT', db]));
          expectedReplies++;
        }
        for (const parts of commandList) {
          cmds.push(encodeCmd(parts));
          expectedReplies++;
        }
        socket.write(cmds.join(''));
      });

      socket.on('data', (chunk) => {
        raw += chunk.toString('utf8');
        if (!raw.endsWith('\r\n')) return;
        const lines = raw.split('\r\n').filter(Boolean);
        const errLine = lines.find((line) => line.startsWith('-'));
        if (errLine) {
          socket.destroy();
          return reject(new Error(errLine.slice(1)));
        }
        if (lines.length >= expectedReplies) {
          socket.destroy();
          resolve(lines.slice(-commandList.length));
        }
      });

      socket.once('timeout', () => {
        socket.destroy();
        reject(new Error('Redis timeout'));
      });
      socket.once('error', (err) => {
        socket.destroy();
        reject(err);
      });
    });
  }

  async runRedisIncr(fullKey) {
    const replies = await this.runRedisCommands([
      ['INCR', fullKey],
      ['PEXPIRE', fullKey, this.windowMs, 'NX'],
      ['PTTL', fullKey],
    ]);
    const incrLine = replies[0] || '';
    const pttlLine = replies[2] || '';
    if (!incrLine.startsWith(':')) {
      throw new Error('Unexpected Redis RESP INCR response');
    }
    const totalHits = parseInt(incrLine.slice(1), 10) || 1;
    const ttlMs = pttlLine.startsWith(':')
      ? Math.max(1000, parseInt(pttlLine.slice(1), 10))
      : this.windowMs;
    return { totalHits, resetTime: new Date(Date.now() + ttlMs) };
  }

  async increment(key) {
    if (!this.redisUrl) {
      return this.fallback.increment(key);
    }
    try {
      return await this.runRedisIncr(`${this.prefix}${key}`);
    } catch {
      return this.fallback.increment(key);
    }
  }

  async decrement(key) {
    this.fallback.decrement(key);
    if (this.redisUrl) {
      try {
        await this.runRedisCommands([['DECR', `${this.prefix}${key}`]]);
      } catch {
        // Fallback already decremented safely
      }
    }
  }

  async resetKey(key) {
    this.fallback.resetKey(key);
    if (this.redisUrl) {
      try {
        await this.runRedisCommands([['DEL', `${this.prefix}${key}`]]);
      } catch {
        // Fallback key already cleared
      }
    }
  }
}

function createStore(prefix, windowMs) {
  if (env.rateLimit?.redisUrl) {
    return new RedisRateLimitStore({
      redisUrl: env.rateLimit.redisUrl,
      prefix,
      windowMs,
    });
  }
  return new BoundedMemoryRateStore(windowMs);
}

// General API rate limiter
const generalLimiter = rateLimit({
  windowMs: env.rateLimit.windowMs, // 15 minutes
  limit: env.nodeEnv === 'development' ? 100000 : Math.max(env.rateLimit.max || 2000, 2000),
  standardHeaders: true,
  legacyHeaders: false,
  store: createStore('lsc_gen:', env.rateLimit.windowMs),
  skip: () => env.nodeEnv === 'development',
  message: {
    success: false,
    message: 'Too many requests from this IP. Please try again later.',
    code: 'RATE_LIMIT_EXCEEDED',
    errors: ['Rate limit exceeded.'],
  },
});

// Brute-force protection limiter for authentication endpoints (counts failed/burst attempts)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: env.nodeEnv === 'development' ? 5000 : Math.max(env.rateLimit.authMax || 100, 100),
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  store: createStore('lsc_auth:', 15 * 60 * 1000),
  skip: () => env.nodeEnv === 'development',
  message: {
    success: false,
    message: 'Too many authentication attempts. Please wait 15 minutes before trying again.',
    code: 'AUTH_RATE_LIMIT_EXCEEDED',
    errors: ['Rate limit exceeded on authentication endpoint.'],
  },
});

module.exports = {
  generalLimiter,
  authLimiter,
  BoundedMemoryRateStore,
  RedisRateLimitStore,
};
