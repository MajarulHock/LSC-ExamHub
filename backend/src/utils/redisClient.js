// ============================================================
// LSC ExamHub - Zero-Dependency Redis RESP2 TCP/TLS Client
// Shared by RedisRateLimitStore, CacheService, and JobQueue,
// guarded by a resilient Circuit Breaker (`redis`).
// ============================================================

const net = require('net');
const tls = require('tls');
const { getCircuitBreaker } = require('./circuitBreaker');

function resolveRedisUrl(overrideUrl = null) {
  const direct = overrideUrl || process.env.REDIS_URL;
  if (direct && String(direct).trim()) return String(direct).trim();
  const host = process.env.REDIS_HOST;
  if (!host || !String(host).trim()) return '';
  const port = process.env.REDIS_PORT || '6379';
  const pass = process.env.REDIS_PASSWORD ? `:${encodeURIComponent(process.env.REDIS_PASSWORD)}@` : '';
  const proto = String(process.env.REDIS_TLS || '').toLowerCase() === 'true' ? 'rediss' : 'redis';
  return `${proto}://${pass}${String(host).trim()}:${port}`;
}

function encodeRespCommand(parts) {
  return (
    `*${parts.length}\r\n` +
    parts.map((p) => `$${Buffer.byteLength(String(p), 'utf8')}\r\n${String(p)}\r\n`).join('')
  );
}

/**
 * Parse as many complete RESP2 frames as are buffered.
 * Returns { values: [...], complete: boolean } or throws on '-' error reply.
 */
function parseRespFrames(buf, expectedCount) {
  const values = [];
  let offset = 0;

  while (offset < buf.length && values.length < expectedCount) {
    const prefix = String.fromCharCode(buf[offset]);
    const lineEnd = buf.indexOf('\r\n', offset);
    if (lineEnd === -1) break;

    if (prefix === '+' || prefix === ':' || prefix === '-') {
      const payload = buf.slice(offset + 1, lineEnd).toString('utf8');
      if (prefix === '-') {
        const err = new Error(payload || 'Redis error');
        err.isRespError = true;
        throw err;
      }
      values.push(prefix === ':' ? parseInt(payload, 10) : payload);
      offset = lineEnd + 2;
      continue;
    }

    if (prefix === '$') {
      const len = parseInt(buf.slice(offset + 1, lineEnd).toString('ascii'), 10);
      if (len === -1) {
        values.push(null);
        offset = lineEnd + 2;
        continue;
      }
      const dataStart = lineEnd + 2;
      const dataEnd = dataStart + len;
      if (buf.length < dataEnd + 2) break; // wait for complete bulk body + CRLF
      values.push(buf.slice(dataStart, dataEnd).toString('utf8'));
      offset = dataEnd + 2;
      continue;
    }

    // Unsupported/simple line fallback
    values.push(buf.slice(offset, lineEnd).toString('utf8'));
    offset = lineEnd + 2;
  }

  return { values, complete: values.length >= expectedCount };
}

function execRawRedisPipeline(redisUrl, commandList, timeoutMs = 1500) {
  if (!redisUrl) {
    return Promise.reject(new Error('REDIS_URL not configured'));
  }

  const parsed = new URL(redisUrl);
  const isTls = parsed.protocol === 'rediss:';
  const host = parsed.hostname || '127.0.0.1';
  const port = parseInt(parsed.port || (isTls ? '6380' : '6379'), 10);
  const password = parsed.password ? decodeURIComponent(parsed.password) : null;
  const username = parsed.username ? decodeURIComponent(parsed.username) : null;
  const db = parsed.pathname && parsed.pathname.length > 1 ? parseInt(parsed.pathname.slice(1), 10) : 0;

  return new Promise((resolve, reject) => {
    const rejectUnauthorized = process.env.REDIS_TLS_REJECT_UNAUTHORIZED !== 'false';
    const socket = isTls
      ? tls.connect({ host, port, rejectUnauthorized })
      : net.createConnection({ host, port });

    socket.setTimeout(timeoutMs);
    const chunks = [];
    let expectedReplies = 0;
    let settled = false;

    const done = (err, res) => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch (_) {}
      if (err) reject(err);
      else resolve(res);
    };

    socket.once('connect', () => {
      const cmds = [];
      if (password) {
        cmds.push(encodeRespCommand(username ? ['AUTH', username, password] : ['AUTH', password]));
        expectedReplies++;
      }
      if (db > 0) {
        cmds.push(encodeRespCommand(['SELECT', db]));
        expectedReplies++;
      }
      for (const parts of commandList) {
        cmds.push(encodeRespCommand(parts));
        expectedReplies++;
      }
      socket.write(cmds.join(''));
    });

    socket.on('data', (chunk) => {
      chunks.push(chunk);
      const buf = Buffer.concat(chunks);
      try {
        const parsedRes = parseRespFrames(buf, expectedReplies);
        if (parsedRes.complete) {
          done(null, parsedRes.values.slice(-commandList.length));
        }
      } catch (respErr) {
        done(respErr);
      }
    });

    socket.once('timeout', () => done(new Error('Redis TCP timeout')));
    socket.once('error', (err) => done(err));
  });
}

async function runRedisCommands(commandList, overrideUrl = null) {
  const url = resolveRedisUrl(overrideUrl);
  if (!url) {
    const err = new Error('Redis is not configured');
    err.code = 'REDIS_NOT_CONFIGURED';
    throw err;
  }
  const breaker = getCircuitBreaker('redis', { failureThreshold: 4, resetTimeoutMs: 15000, halfOpenMaxCalls: 2 });
  return breaker.execute(() => execRawRedisPipeline(url, commandList));
}

module.exports = {
  resolveRedisUrl,
  encodeRespCommand,
  parseRespFrames,
  runRedisCommands,
};
