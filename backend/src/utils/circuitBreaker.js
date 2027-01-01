// ============================================================
// LSC ExamHub - Enterprise Circuit Breaker Utility
// Protects Redis, SMTP, WhatsApp Webhook & S3/R2 external I/O
// using CLOSED -> OPEN -> HALF_OPEN resilience state transitions.
// ============================================================

const breakers = new Map();

class CircuitBreaker {
  constructor(name, options = {}) {
    this.name = String(name || 'default');
    this.failureThreshold = Math.max(1, Number(options.failureThreshold || 5));
    this.resetTimeoutMs = Math.max(500, Number(options.resetTimeoutMs || 30000));
    this.halfOpenMaxCalls = Math.max(1, Number(options.halfOpenMaxCalls || 2));

    this.state = 'CLOSED'; // CLOSED | OPEN | HALF_OPEN
    this.consecutiveFailures = 0;
    this.halfOpenAttempts = 0;
    this.halfOpenSuccesses = 0;
    this.totalCalls = 0;
    this.totalFailures = 0;
    this.totalSuccesses = 0;
    this.rejectedCalls = 0;
    this.openedAt = null;
    this.lastFailureAt = null;
    this.lastError = null;
  }

  _canAttempt() {
    if (this.state === 'CLOSED') return true;
    if (this.state === 'OPEN') {
      if (this.openedAt && Date.now() - this.openedAt >= this.resetTimeoutMs) {
        this.state = 'HALF_OPEN';
        this.halfOpenAttempts = 0;
        this.halfOpenSuccesses = 0;
        return true;
      }
      return false;
    }
    if (this.state === 'HALF_OPEN') {
      if (this.halfOpenAttempts < this.halfOpenMaxCalls) {
        return true;
      }
      return false;
    }
    return false;
  }

  _recordSuccess() {
    this.totalSuccesses += 1;
    this.lastError = null;
    if (this.state === 'HALF_OPEN') {
      this.halfOpenSuccesses += 1;
      if (this.halfOpenSuccesses >= this.halfOpenMaxCalls) {
        this.state = 'CLOSED';
        this.consecutiveFailures = 0;
        this.halfOpenAttempts = 0;
        this.halfOpenSuccesses = 0;
        this.openedAt = null;
      }
    } else {
      this.consecutiveFailures = 0;
    }
  }

  _recordFailure(err) {
    this.totalFailures += 1;
    this.consecutiveFailures += 1;
    this.lastFailureAt = Date.now();
    this.lastError = err?.message ? String(err.message).slice(0, 240) : 'Operation failed';

    if (this.state === 'HALF_OPEN' || this.consecutiveFailures >= this.failureThreshold) {
      this.state = 'OPEN';
      this.openedAt = Date.now();
      this.halfOpenAttempts = 0;
      this.halfOpenSuccesses = 0;
    }
  }

  async execute(fn, fallbackFn = null) {
    this.totalCalls += 1;
    if (!this._canAttempt()) {
      this.rejectedCalls += 1;
      const openErr = new Error(`Circuit breaker "${this.name}" is OPEN.`);
      openErr.code = 'CIRCUIT_OPEN';
      if (typeof fallbackFn === 'function') {
        return fallbackFn(openErr);
      }
      throw openErr;
    }

    if (this.state === 'HALF_OPEN') {
      this.halfOpenAttempts += 1;
    }

    try {
      const result = await fn();
      this._recordSuccess();
      return result;
    } catch (err) {
      this._recordFailure(err);
      if (typeof fallbackFn === 'function') {
        return fallbackFn(err);
      }
      throw err;
    }
  }

  reset() {
    this.state = 'CLOSED';
    this.consecutiveFailures = 0;
    this.halfOpenAttempts = 0;
    this.halfOpenSuccesses = 0;
    this.openedAt = null;
    this.lastError = null;
  }

  getSnapshot() {
    // Reflect automatic time transition into HALF_OPEN when inspected
    if (this.state === 'OPEN' && this.openedAt && Date.now() - this.openedAt >= this.resetTimeoutMs) {
      this.state = 'HALF_OPEN';
      this.halfOpenAttempts = 0;
      this.halfOpenSuccesses = 0;
    }
    return {
      name: this.name,
      state: this.state,
      consecutiveFailures: this.consecutiveFailures,
      totalCalls: this.totalCalls,
      totalSuccesses: this.totalSuccesses,
      totalFailures: this.totalFailures,
      rejectedCalls: this.rejectedCalls,
      failureThreshold: this.failureThreshold,
      resetTimeoutMs: this.resetTimeoutMs,
      lastFailureAt: this.lastFailureAt ? new Date(this.lastFailureAt).toISOString() : null,
      lastError: this.lastError,
    };
  }
}

function getCircuitBreaker(name, options = {}) {
  const key = String(name || 'default');
  if (!breakers.has(key)) {
    breakers.set(key, new CircuitBreaker(key, options));
  }
  return breakers.get(key);
}

function getAllCircuitBreakerStates() {
  const out = {};
  for (const [k, br] of breakers.entries()) {
    out[k] = br.getSnapshot();
  }
  return out;
}

module.exports = {
  CircuitBreaker,
  getCircuitBreaker,
  getAllCircuitBreakerStates,
};
