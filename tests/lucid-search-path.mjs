/* The search path, guarded. A refactor once left the page asking a path that answered empty, and the
   model then answered from memory as if the lookup had worked. Two things are asserted here: the page
   builds the request the worker actually serves, and an empty answer has a branch that tells the model
   it could not check. Both are static on purpose - a test that needs the network to answer is not a
   guard, it is a coincidence. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const web = join(here, '..', 'lucid-web');
const app = readFileSync(join(web, 'app.js'), 'utf8');
const html = readFileSync(join(web, 'index.html'), 'utf8');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

ok(/fetch\(apiUrl\('\/api\/search\?q=' \+ encodeURIComponent\(q\)\)\)/.test(app),
  'the page asks /api/search with the query encoded');
ok(/apiUrl\('\/api\/search/.test(app) && /api\/search/.test(app),
  'the search request goes through apiUrl so a packaged app reaches the host');
ok(/returned no results/.test(app) && /unverified/.test(app),
  'an empty lookup has a branch that says it could not check');
ok(/aiMsg\.searchFailed = 1/.test(app),
  'the empty lookup is recorded on the message, not silently dropped');
ok(/function tooThin/.test(app) && /aiMsg\.sources && aiMsg\.sources\.length && tooThin/.test(app),
  'a one-word reply on a search turn is not shipped as the answer');
ok(/function clipTitle/.test(app) && /clipTitle\(s\.title, 52\)/.test(app),
  'source titles are cut at a word boundary through clipTitle');
ok(!/data-datum-legal/.test(html),
  'no legal row is drawn in the app: the shared span is gone (his rule, 2026-12-12)');
ok(/datumhq\.pages\.dev\/datum-account\.js/.test(html),
  'datum-account.js is loaded once on the page');

console.log(fails ? `${fails} check(s) failed` : 'search path: all checks pass');
process.exit(fails ? 1 : 0);
