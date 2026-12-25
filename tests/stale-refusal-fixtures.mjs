#!/usr/bin/env node
/* THE STALE REFUSAL, PROVED BY CONSTRUCTION RATHER THAN BY WAITING FOR PRODUCTION TO SLIP.
 *
 * The live row (windows-self-update-stale-refusal.yml) can only run when the real document has actually gone
 * stale, and the generator renews it about every hour, so that row may wait a long time for its chance. This
 * test does not wait: it serves the documents the reader will meet, over a real socket, and reads the answers
 * through the shipped modules - tools/desktop/shared/update-check.cjs (the policy every desktop shell vendors)
 * and lucid-desk-src/update-doc.cjs (the verdict the LUCID card renders).
 *
 * THREE DOCUMENTS, so the refusal can only be about one thing:
 *   stale, naming a NEWER build      -> the app must offer nothing, and say the document is stale
 *   fresh, naming a NEWER build      -> the app must offer it (so the refusal is about the stamp, not about
 *                                       the document having something to say)
 *   fresh, naming an OLDER build     -> the app must say current, which is a verdict and not a refusal
 *
 * What this does not prove: the Electron window, the card's pixels, or the installer. Those belong to the
 * proof rows. What it proves is the judgement, which is the part that decides whether a person is offered
 * anything at all.
 *
 *   node tests/stale-refusal-fixtures.mjs
 */
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const policy = require('../tools/desktop/shared/update-check.cjs');
const doc = require('../lucid-desk-src/update-doc.cjs');

const HOUR = 3600 * 1000;
const now = Date.parse('2026-12-25T00:30:00.000Z');
const iso = (ms) => new Date(ms).toISOString();

const row = (version) => ({ state: 'build', version, url: 'https://example.invalid/' + version + '.exe', sha256: 'a'.repeat(64), file: version + '.exe' });
const document = (stamp, version) => ({
  product: 'lucid', label: 'LUCID', generated: stamp.generated, staleAfter: stamp.staleAfter,
  platforms: { windows: row(version) }
});

const STALE = { generated: iso(now - 3 * HOUR), staleAfter: iso(now - 2 * HOUR) };
const FRESH = { generated: iso(now - 60 * 1000), staleAfter: iso(now + 90 * 60 * 1000) };

const fixtures = {
  '/stale-newer': document(STALE, '1.10.161'),
  '/fresh-newer': document(FRESH, '1.10.161'),
  '/fresh-older': document(FRESH, '1.10.100')
};

let pass = 0, fail = 0;
const t = (name, ok, detail) => { if (ok) { pass++; console.log('ok   ' + name); } else { fail++; console.log('FAIL ' + name + (detail ? ' -> ' + detail : '')); } };

const server = createServer((req, res) => {
  const body = fixtures[req.url.split('?')[0]];
  if (!body) { res.writeHead(404); return res.end('no'); }
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port;
const userData = mkdtempSync(join(tmpdir(), 'stale-refusal-'));
const app = { getPath: () => userData };
const ask = async (path) => {
  const r = await policy.check({ app, url: base + path, manual: true, now: () => now, platform: 'windows' });
  return { r, v: doc.decideFromCheck(r, null, '1.10.160', { product: 'lucid', os: 'windows', now }) };
};

/* 1. STALE, NAMING A NEWER BUILD: nothing offered, and the reason is the stamp. */
{
  const { r, v } = await ask('/stale-newer');
  t('a stale document is refused by the reader, not read as a row', r.kind === 'stale', JSON.stringify({ kind: r.kind, message: r.message }));
  t('the refusal names the stamp it went stale at', typeof r.message === 'string' && r.message.includes(STALE.staleAfter), r.message);
  t('the verdict is unknown, not current and not available', v.status === 'unknown', v.status);
  t('the verdict carries no version and no url, so nothing can be downloaded', !v.version && !v.url, JSON.stringify({ version: v.version, url: v.url }));
  t('the verdict says which way it failed', v.errorKind === 'stale', v.errorKind);
}

/* 2. FRESH, NAMING A NEWER BUILD: offered. This is the control that keeps the refusal about staleness. */
{
  const { r, v } = await ask('/fresh-newer');
  t('a fresh document naming a newer build is read as a row', r.kind === 'ok', r.kind);
  t('and the verdict offers it', v.status === 'available' && v.version === '1.10.161', JSON.stringify({ status: v.status, version: v.version }));
  t('with the url and the digest the download needs', !!v.url && !!v.sha256Url, JSON.stringify({ url: v.url, sha: v.sha256Url }));
}

/* 3. FRESH, NAMING AN OLDER BUILD: a verdict, not a refusal - "current" is not "cannot answer". */
{
  const { v } = await ask('/fresh-older');
  t('a fresh document naming an older build says current', v.status === 'current', JSON.stringify({ status: v.status, version: v.version }));
  t('and it is not dressed up as a stale refusal', v.errorKind !== 'stale' && !v.error, String(v.errorKind) + ' / ' + String(v.error));
}

server.close();
try { rmSync(userData, { recursive: true, force: true }); } catch {}
console.log('stale-refusal fixtures: ' + pass + '/' + (pass + fail) + ' - ' + fail + ' failed');
process.exit(fail ? 1 : 0);
