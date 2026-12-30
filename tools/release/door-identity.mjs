#!/usr/bin/env node
/* One wrapper names every script it runs, so the door never sees an anonymous client from this lane.

 * WHY. On 2026-12-21 the site lane traced 6,497 neurons of the day's 21,000 - 30% of the allowance, on the most
 * expensive model - to one unnamed client, and the same fingerprint sat behind a 20,000-request-per-hour spike on
 * the download routes. It was our own i18n tooling: 33 files in tools/ reach the translate door, and 9 of them
 * sent neither a user agent nor a product header. A bill cannot say who spent it if the client will not say who
 * it is, and fixing that file by file means the next new script is anonymous again.
 *
 * HOW. This module is both the shared label helper and a preload: run any Node script through
 * tools/release/i18n-run.sh --product <name> <script> and every fetch() that reaches the door carries
 * user-agent and x-aethon-product, whether or not the script knows about this file. A header the script already
 * set is left alone, so a script that names itself keeps its own name.
 *
 * WHAT IT CANNOT DO. It patches globalThis.fetch only. A script that reaches the door through http.request, a
 * child process, or a compiled client is not covered by the Node half; the Python half covers urllib and requests
 * when PYTHONPATH is set the same way. tools/release/i18n-door-clients.mjs measures which files are still
 * unnamed rather than trusting this comment.
 */
import os from 'node:os';

const DOOR = /datum-tr\.aethongroup\.workers\.dev|\/translate(-instruct)?(\b|\/|\?|$)/;
const UA = 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)';

export const REPO = 'aethon-desktop';
export const labelFor = (product, script) => {
  const p = String(product || '').trim();
  if (!p) throw new Error('a product is required: a call with no product is booked as an anonymous client');
  return REPO + '/' + p.toLowerCase();
};

function installFetch() {
  const real = globalThis.fetch;
  if (typeof real !== 'function' || real.__doorNamed) return false;
  const named = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : (input && input.url) || String(input);
    if (!DOOR.test(url)) return real(input, init);
    const product = process.env.AETHON_PRODUCT;
    const headers = new Headers(init.headers || (input && input.headers) || {});
    if (!headers.has('user-agent')) headers.set('user-agent', UA);
    if (product && !headers.has('x-aethon-product')) headers.set('x-aethon-product', labelFor(product));
    if (!product && !headers.has('x-aethon-product')) {
      /* It still goes out, because refusing here would break a run somebody is watching, but it goes out
       * saying so: silence is what made this invisible for three days. */
      console.error('DOOR CALL WITH NO AETHON_PRODUCT: ' + url + ' - run it through tools/release/i18n-run.sh --product <name>');
    }
    if (input && typeof input === 'object' && typeof input.clone === 'function') {
      const req = new Request(input, { headers });
      return real(req, init);
    }
    return real(input, { ...init, headers });
  };
  named.__doorNamed = true;
  globalThis.fetch = named;
  return true;
}

/* Imported as a preload (--import), this runs; imported as a helper (import { labelFor }), it also runs and is
 * harmless, because a script that only wants the label has already told us which product it is for. */
export const installed = installFetch();
if (process.env.AETHON_PRODUCT === undefined && installed && !process.env.AETHON_QUIET) {
  /* One line, once, so a hand run that forgot the wrapper is visible without failing it. */
  console.error('door identity: no AETHON_PRODUCT in the environment; door calls from this process will be unnamed');
}
