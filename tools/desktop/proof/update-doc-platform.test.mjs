#!/usr/bin/env node
// The per-product document answers with the row for this platform, and refuses when it cannot.
//
// WHY. Every Windows app except LUCID asked /version/<product>/windows, a Worker route that returned 13 edge
// 504s in five minutes under load on 2026-12-24 while the static /version/<product>.json answered 120 of 120 at
// 40-way with a 0.94s mean (a real client, 6,588 of 6,588). The static document carries every platform under
// .platforms and no top-level version, so a reader that only looks for a top-level version finds no row - and
// an updater that reports "no row" as "you are up to date" tells a person their app is current because the
// reader could not read. That is the failure this file exists to prevent, in both directions: the row must be
// picked when the platform is named, and the answer must be a refusal when it is not.
//
// Run: node tools/desktop/proof/update-doc-platform.test.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.ROOT || path.resolve(here, '../../..');
const require = createRequire(import.meta.url);
const reader = require(path.join(root, 'tools/desktop/shared/update-check.cjs'));

let failures = 0;
const ok = (name, cond, detail) => {
  if (cond) console.log('ok   ' + name);
  else { failures += 1; console.log('FAIL ' + name + (detail ? '\n       ' + detail : '')); }
};

const NOW = 1_700_000_000_000;
const fresh = { generated: new Date(NOW - 60_000).toISOString(), staleAfter: new Date(NOW + 3_600_000).toISOString() };
const stale = { generated: new Date(NOW - 9 * 3_600_000).toISOString(), staleAfter: new Date(NOW - 3_600_000).toISOString() };
const doc = (extra) => JSON.stringify({
  product: 'orion', ...fresh, ...extra,
  platforms: {
    windows: { version: '0.6.9', file: 'ORION-0.6.9-x64.exe', url: 'https://example/ORION-0.6.9-x64.exe', sha256: 'a'.repeat(64) },
    linux: { version: '0.6.9', file: 'ORION-0.6.9-x86_64.AppImage' },
  },
});

const app = { getPath: () => fs.mkdtempSync('/tmp/pvs-platform-') };
const run = async (body, platform) => {
  const getOnce = async () => ({ kind: 'ok', status: 200, body, etag: '"e1"' });
  return reader.check({ app: { getPath: () => fs.mkdtempSync('/tmp/pvs-platform-') }, url: 'https://x/version/orion.json',
    manual: true, getOnce, now: () => NOW, platform });
};

const win = await run(doc(), 'windows');
ok('a per-product document answers with the row for the platform asked',
  win.kind === 'ok' && win.row && win.row.version === '0.6.9' && win.row.file === 'ORION-0.6.9-x64.exe',
  JSON.stringify({ kind: win.kind, row: win.row }));

const lin = await run(doc(), 'linux');
ok('and a different platform gets a different row',
  lin.kind === 'ok' && lin.row && lin.row.file === 'ORION-0.6.9-x86_64.AppImage',
  JSON.stringify({ kind: lin.kind, row: lin.row }));

const noPlat = await run(doc());
ok('the same document with no platform named is refused, not read as current',
  noPlat.kind === 'unreadable' && /platform/.test(noPlat.message || ''),
  JSON.stringify({ kind: noPlat.kind, message: noPlat.message }));

const missing = await run(doc(), 'mac');
ok('a platform the document does not carry is refused, naming the ones it does',
  missing.kind === 'unreadable' && /windows/.test(missing.message || '') && /mac/.test(missing.message || ''),
  JSON.stringify({ kind: missing.kind, message: missing.message }));

const old = await run(doc(stale), 'windows');
ok('a per-product document past its staleAfter is stale, not an answer',
  old.kind === 'stale', JSON.stringify({ kind: old.kind, message: old.message }));

const flat = await run(JSON.stringify({ version: '1.0.1', url: 'https://example/x' }), 'windows');
ok('a flat document still answers as before', flat.kind === 'ok' && flat.row && flat.row.version === '1.0.1',
  JSON.stringify({ kind: flat.kind, row: flat.row }));

if (failures) { console.log(`\nupdate-doc-platform: ${failures} check(s) failed`); process.exit(1); }
console.log('\nupdate-doc-platform: all checks passed');
