// door-retry.mjs - read the door, and give a transient failure a second chance.
//
// WHY THIS EXISTS. Measured 2026-12-24 with a tail on aethon-dl: at 40-way concurrency about one request
// in five was canceled at the edge and some of those reach the client as a bare 504 with no body. No path
// in the worker returns 504, the 504 rows in the request table carry no user agent while the 200s in the
// same bucket carry theirs, and at 8-way the same paths answered cleanly every time. So the failure is
// transient by nature and the reader is the right place to absorb it: a check that reads a route twice
// costs two requests, while a check that reports a 504 as a defect costs a person's afternoon.
//
// WHAT IT WILL NOT RETRY, on purpose:
// - 401, 403, 404, 409 and every other 4xx. Those are answers, not accidents. Retrying a refusal turns a
//   clear "no" into a slow "no" and hides the difference between a door that is busy and a door that has
//   stopped offering something.
// - 429. That is the account's daily allowance being spent, and a retry spends more of it to be told the
//   same thing. A 429 is reported as it arrives.
// - 500. A worker that threw is a defect with a stack behind it, and a retry hides the first one.
//
// WHAT IT RETRIES: 502, 503, 504, and connection-level failures (reset, refused, timed out, DNS). Those are
// the shapes an edge gives up in.
//
// THE COUNTERS ARE THE POINT. firstTry and retriedThenOk are reported separately so the number that says
// whether this worked is visible: if retriedThenOk is large the door is occasionally unlucky, and if it is
// zero while failures stay high the retry is not reaching the cause.

const TRANSIENT_STATUS = new Set([502, 503, 504]);
const TRANSIENT_ERROR = /ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|EPIPE|socket hang up|network|fetch failed|terminated|aborted/i;

export const stats = { attempts: 0, firstTry: 0, retriedThenOk: 0, failed: 0, transient: 0 };

export function resetStats() {
  stats.attempts = 0; stats.firstTry = 0; stats.retriedThenOk = 0; stats.failed = 0; stats.transient = 0;
}

export function summary() {
  return `door reads: ${stats.firstTry} first try, ${stats.retriedThenOk} retried then answered, ${stats.failed} failed after ${stats.attempts} attempt(s)`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* doorFetch(url, init, { tries, backoffMs })
   Returns the last response, whatever it is, so a caller that already handles a non-200 keeps working
   unchanged. Throws only if the final attempt threw. */
export async function doorFetch(url, init = {}, { tries = 3, backoffMs = 250 } = {}) {
  let lastResponse = null;
  let lastError = null;
  for (let attempt = 1; attempt <= tries; attempt++) {
    stats.attempts += 1;
    try {
      const res = await fetch(url, init);
      lastResponse = res;
      lastError = null;
      if (!TRANSIENT_STATUS.has(res.status)) {
        if (attempt === 1) stats.firstTry += 1; else stats.retriedThenOk += 1;
        return res;
      }
      stats.transient += 1;
      // Drain the body of a transient answer so the connection is not left half-read.
      try { await res.arrayBuffer(); } catch {}
    } catch (e) {
      lastError = e;
      lastResponse = null;
      if (!TRANSIENT_ERROR.test(String((e && e.message) || e))) {
        stats.failed += 1;
        throw e;
      }
      stats.transient += 1;
    }
    if (attempt < tries) await sleep(backoffMs * attempt + Math.floor(Math.random() * 100));
  }
  if (lastResponse) {
    stats.failed += 1;
    return lastResponse;
  }
  stats.failed += 1;
  throw lastError || new Error('the door did not answer');
}
