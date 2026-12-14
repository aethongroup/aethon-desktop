#!/usr/bin/env node
/* Which refusals are worth paying to ask about again.
 *
 * Measured 2026-12-14 over six days of LUCID's usage table: 172 build rows were "gemini-3.5-flash http429",
 * another 36 were the same refusal from a second full pass over the same chain, and with the 503s that was
 * 320 of 344 failures on a route that runs 438 times a day. Not one of them produced an answer. A 429 is a key
 * saying no; asking the same key again 400ms later buys the same no for the same price. A 5xx is a provider
 * having a bad moment, and one more attempt is worth its cost.
 *
 * The policy is a function so it can be tested, and the two places that depend on it are asserted from the
 * source: the 429 branch must break out, and the second Gemini pass must be guarded by the flag that branch
 * sets. Removing either one fails this test rather than quietly restoring the spend.
 */
import { readFileSync } from 'node:fs';

const src = readFileSync('lucid-web/_worker.js', 'utf8');
const m = src.match(/const retryable = \(status\) => \[[^\]]*\]\.includes\(status\);/);
if (!m) { console.log('FAIL: the retry policy is not in the worker any more'); process.exit(1); }
const retryable = new Function('return (' + m[0].replace(/^const retryable = /, '').replace(/;$/, '') + ')')();

let bad = 0;
const check = (name, got, want) => {
  const ok = got === want;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + ' -> ' + got + (ok ? '' : ' (expected ' + want + ')'));
  if (!ok) bad++;
};

check('a 429 is not retried: the key has said no', retryable(429), false);
check('a 503 is retried once more: the provider is having a bad moment', retryable(503), true);
check('a 500 is retried', retryable(500), true);
check('a 502 is retried', retryable(502), true);
check('a 504 is retried', retryable(504), true);
check('a 400 is not retried: the request is wrong, not the moment', retryable(400), false);
check('a 402 is not retried: a payment requirement does not clear in 400ms', retryable(402), false);

/* The two places the policy is applied. */
check('a 429 breaks out of the model loop instead of consuming its attempts',
  /if \(r\.status === 429\) \{ quotaHit = true; break; \}/.test(src), true);
check('the second Gemini pass is skipped once a key has refused',
  /if \(!quotaHit\) \{/.test(src), true);
check('the second pass is still there for a document-less answer',
  /'gemini retry'/.test(src), true);

if (bad) { console.log('\nFAIL: ' + bad + ' case(s) wrong'); process.exit(1); }
console.log('\nPASS: a refusal is not retried, a bad moment is, and both places that apply the policy are present');
