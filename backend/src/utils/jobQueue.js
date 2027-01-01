// ============================================================
// LSC ExamHub - Resilient Background Job Queue
// Asynchronous non-blocking worker queue with bounded concurrency,
// exponential backoff retries, dead-letter ledger, and optional
// Redis persistence (REDIS_URL) with automatic in-memory fallback.
// ============================================================

const crypto = require('crypto');
const { resolveRedisUrl, runRedisCommands } = require('./redisClient');

class BackgroundJobQueue {
  constructor(name = 'default', options = {}) {
    this.name = name;
    this.concurrency = Math.max(1, Number(options.concurrency || 4));
    this.maxRetries = Math.max(0, Number(options.maxRetries || 3));
    this.baseRetryDelayMs = Math.max(50, Number(options.baseRetryDelayMs || 300));
    this.maxDeadLetters = Math.max(10, Number(options.maxDeadLetters || 200));

    this.handlers = new Map();
    this.pending = [];
    this.activeCount = 0;
    this.completedCount = 0;
    this.failedCount = 0;
    this.deadLetters = [];
    this.drainWaiters = [];
    this.retryTimers = new Set();
  }

  registerHandler(type, handlerFn) {
    if (!type || typeof handlerFn !== 'function') {
      throw new Error('Job handler requires valid type name and function.');
    }
    this.handlers.set(type, handlerFn);
  }

  enqueue(type, payload = {}, opts = {}) {
    const job = {
      id: `JOB-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      type,
      payload,
      attempts: 0,
      maxRetries: typeof opts.maxRetries === 'number' ? opts.maxRetries : this.maxRetries,
      queuedAt: Date.now(),
    };

    this.pending.push(job);

    // Optional mirror push to Redis for cross-process visibility when configured
    if (resolveRedisUrl()) {
      runRedisCommands([['LPUSH', `lsc_q:${this.name}`, JSON.stringify({ id: job.id, type: job.type, queuedAt: job.queuedAt })]]).catch(() => {});
    }

    setImmediate(() => this._pump());
    return { jobId: job.id, type: job.type, status: 'QUEUED', queuedAt: new Date(job.queuedAt).toISOString() };
  }

  _resolveDrainIfIdle() {
    if (
      this.pending.length === 0 &&
      this.activeCount === 0 &&
      this.retryTimers.size === 0 &&
      this.drainWaiters.length > 0
    ) {
      while (this.drainWaiters.length) {
        const resolve = this.drainWaiters.shift();
        resolve();
      }
    }
  }

  _pump() {
    while (this.activeCount < this.concurrency && this.pending.length > 0) {
      const job = this.pending.shift();
      this.activeCount += 1;
      this._processJob(job);
    }
    this._resolveDrainIfIdle();
  }

  async _processJob(job) {
    try {
      const handler = this.handlers.get(job.type);
      if (!handler) {
        throw new Error(`No handler registered for job type "${job.type}"`);
      }
      job.attempts += 1;
      await handler(job.payload, job);
      this.completedCount += 1;
    } catch (err) {
      if (job.attempts <= job.maxRetries) {
        const delay = this.baseRetryDelayMs * Math.pow(2, job.attempts - 1);
        const timer = setTimeout(() => {
          this.retryTimers.delete(timer);
          this.pending.push(job);
          this._pump();
        }, delay);
        this.retryTimers.add(timer);
        if (typeof timer.unref === 'function') timer.unref();
      } else {
        this.failedCount += 1;
        this.deadLetters.push({
          id: job.id,
          type: job.type,
          attempts: job.attempts,
          error: err?.message || 'Job failed',
          failedAt: new Date().toISOString(),
        });
        if (this.deadLetters.length > this.maxDeadLetters) {
          this.deadLetters.shift();
        }
      }
    } finally {
      this.activeCount = Math.max(0, this.activeCount - 1);
      if (resolveRedisUrl()) {
        runRedisCommands([['RPOP', `lsc_q:${this.name}`]]).catch(() => {});
      }
      this._pump();
    }
  }

  waitUntilIdle(timeoutMs = 10000) {
    if (this.pending.length === 0 && this.activeCount === 0 && this.retryTimers.size === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve(), timeoutMs);
      this.drainWaiters.push(() => {
        clearTimeout(t);
        resolve();
      });
    });
  }

  getStats() {
    return {
      name: this.name,
      concurrency: this.concurrency,
      pending: this.pending.length,
      active: this.activeCount,
      completed: this.completedCount,
      failed: this.failedCount,
      deadLetterCount: this.deadLetters.length,
    };
  }
}

const defaultQueue = new BackgroundJobQueue('lsc_main', {
  concurrency: 4,
  maxRetries: 3,
  baseRetryDelayMs: 400,
});

module.exports = {
  BackgroundJobQueue,
  defaultQueue,
};
