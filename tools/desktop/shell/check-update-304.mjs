#!/usr/bin/env node
/* THE STATE FILE THAT PROVED THE BUG, PLANTED AGAINST EACH PRODUCT'S OWN COPY.

 * Measured 2026-12-23 on an installed Al-Hayat Room 1.5.77: update-check.json held
 * {"lastCheckAt":..., "etag":"\"7ebeca...\"", "lastVersion":""} while the feed named 1.5.78, and the app told the
 * person "The feed lists no build for this platform". An etag with no remembered version is a memory of having
 * asked, not a cache: the next check sends If-None-Match, the host answers 304 with no body, and the app has
 * nothing to say about what the document contains.

 * This fixture plants exactly that state and requires the shipped copy to do three things:
 *   1. an etag with no remembered version is discarded - the check goes out as a plain GET, with no If-None-Match;
 *   2. the 200 that follows is remembered: its row and its version, beside the etag;
 *   3. a later 304 hands that row back, so "unchanged" has something to mean.
 * It runs against the update-check.cjs a product actually ships, so a product whose vendored copy has drifted
 * back to the old behaviour fails here rather than in somebody's update dialog.

 * usage: node tools/desktop/shell/check-update-304.mjs <dir containing update-check.cjs> [more dirs]
 *        exit 0 all passed, 1 a case failed, 3 could not run (no module at that path).
 */
import { createRequire } from 'node:module';
import { existsSync, rmSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const dirs = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!dirs.length) { console.log('COULD-NOT-RUN: name at least one directory that carries update-check.cjs'); process.exit(3); }

let failures = 0;
const say = (ok, what, detail) => {
  if (ok) console.log('PASS ' + what);
  else { failures += 1; console.log('FAIL ' + what + (detail ? ' -> ' + detail : '')); }
};

for (const d of dirs.map((x) => resolve(x))) {
  const modPath = join(d, 'update-check.cjs');
  if (!existsSync(modPath)) { console.log('COULD-NOT-RUN: no update-check.cjs in ' + d); process.exit(3); }
  const require = createRequire(import.meta.url);
  delete require.cache[modPath];
  const m = require(modPath);
  const stateDir = join('/tmp', 'update-304-' + d.replace(/[^a-z0-9]+/gi, '-'));
  rmSync(stateDir, { recursive: true, force: true });
  const app = { getPath: () => stateDir };
  const row = { version: '9.9.9', file: 'X-9.9.9.exe', url: 'https://x/X-9.9.9.exe', sha256: 'abc' };

  // 1. the orphan etag: an etag, an empty version, nothing to revalidate against.
  const fs = require('node:fs');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(join(stateDir, 'update-check.json'), JSON.stringify({ lastCheckAt: 1, etag: '"orphan"', lastVersion: '' }));
  let sentEtag = 'not-called';
  const get = async (url, o) => { sentEtag = o && o.etag; return { kind: 'ok', status: 200, body: JSON.stringify(row), etag: '"row"' }; };
  const a = await m.check({ app, url: 'https://x/version/p/os', manual: true, getOnce: get, now: () => 1000 });
  say(a.kind === 'ok' && !sentEtag, d + ': an orphan etag is discarded and the check is a plain GET', 'sent etag=' + JSON.stringify(sentEtag));

  // 2. the 200 is remembered with its row.
  const st = JSON.parse(readFileSync(join(stateDir, 'update-check.json'), 'utf8'));
  say(st.lastVersion === '9.9.9' && st.lastRow && st.lastRow.file === 'X-9.9.9.exe', d + ': the row is remembered beside the etag', JSON.stringify(st));

  // 3. a 304 hands the row back.
  const get304 = async () => ({ kind: 'not-modified', status: 304 });
  const b = await m.check({ app, url: 'https://x/version/p/os', manual: true, getOnce: get304, now: () => 2000 });
  say(b.kind === 'not-modified' && b.row && b.row.version === '9.9.9', d + ': a 304 hands back the row the last 200 gave', JSON.stringify({ kind: b.kind, row: b.row && b.row.version }));

  // 4. A READ THAT DISAGREES BACKWARDS KEEPS THE NEWER ROW. Measured 2026-12-23: /version/ferry/win
  // answered 0.1.21 while the document said 0.1.23, and an app that trusted the read would tell a person
  // there is nothing newer than the build they already have.
  const getStale = async () => ({ kind: 'ok', status: 200, body: JSON.stringify({ ...row, version: '9.9.8', file: 'X-9.9.8.exe' }), etag: '"older"' });
  const c = await m.check({ app, url: 'https://x/version/p/os', manual: true, getOnce: getStale, now: () => 3000 });
  say(c.kind === 'ok' && c.row && c.row.version === '9.9.9', d + ': a stale read does not walk the row backwards', JSON.stringify({ row: c.row && c.row.version, fresh: c.fresh && c.fresh.version, disagreed: c.disagreed }));
  const st2 = JSON.parse(readFileSync(join(stateDir, 'update-check.json'), 'utf8'));
  say(st2.lastVersion === '9.9.9' && st2.staleReadVersion === '9.9.8', d + ': the stale read is recorded beside the row it lost to', JSON.stringify(st2));

  // 5. and a genuinely newer read wins, by number rather than by string: 9.9.10 beats 9.9.9.
  const getNew = async () => ({ kind: 'ok', status: 200, body: JSON.stringify({ ...row, version: '9.9.10', file: 'X-9.9.10.exe' }), etag: '"newer"' });
  const e2 = await m.check({ app, url: 'https://x/version/p/os', manual: true, getOnce: getNew, now: () => 4000 });
  say(e2.kind === 'ok' && e2.row && e2.row.version === '9.9.10', d + ': a newer read replaces the row', JSON.stringify({ row: e2.row && e2.row.version }));

  // 6. and the module is the one answering that question, so a caller cannot invent its own answer.
  say(typeof m.rememberedRow === 'function' && (m.rememberedRow(app) || {}).version === e2.row.version, d + ': rememberedRow() answers with the row the last check returned', JSON.stringify({ remembered: (m.rememberedRow(app) || {}).version, last: e2.row.version }));
  rmSync(stateDir, { recursive: true, force: true });
}

console.log(failures ? failures + ' case(s) failed' : 'ok: every copy discards an orphan etag, remembers the row, answers a 304 with it, and never walks the row backwards');
process.exit(failures ? 1 : 0);
