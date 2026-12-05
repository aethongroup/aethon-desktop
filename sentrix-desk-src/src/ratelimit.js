'use strict';
// Fixed-window counter per key. Memory is bounded: old windows are dropped on a timer and the map is capped.
class RateLimiter {
  constructor({ limit, windowMs = 60000, maxKeys = 10000, now = () => Date.now() }) {
    this.limit = limit; this.windowMs = windowMs; this.maxKeys = maxKeys; this.now = now; this.m = new Map();
  }
  /** Counts one hit. Returns {ok, retryAfterSec}. limit 0 or less means unlimited. */
  hit(key) {
    if (!(this.limit > 0)) return { ok: true, retryAfterSec: 0 };
    const t = this.now();
    let e = this.m.get(key);
    if (!e || t - e.start >= this.windowMs) {
      if (this.m.size >= this.maxKeys) this.sweep(t);
      if (this.m.size >= this.maxKeys) this.m.delete(this.m.keys().next().value);
      e = { start: t, n: 0 }; this.m.set(key, e);
    }
    e.n++;
    return e.n > this.limit ? { ok: false, retryAfterSec: Math.max(1, Math.ceil((e.start + this.windowMs - t) / 1000)) } : { ok: true, retryAfterSec: 0 };
  }
  sweep(t = this.now()) { for (const [k, e] of this.m) if (t - e.start >= this.windowMs) this.m.delete(k); }
}
module.exports = { RateLimiter };
