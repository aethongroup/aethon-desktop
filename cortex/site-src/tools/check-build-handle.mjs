#!/usr/bin/env node
import { createHash } from 'node:crypto';
/* The build id a deployment answers to: one value, read three ways from the live host.
 *
 * /api/health is the only thing an auditor can ask "which deployment am I reading" when a routes or
 * Functions change ships no new build id - version.json and sw.js then stay identical, and the page stamp
 * does not move. On 2026-12-10 CORTEX's /api/health answered build:"" while the page stamp read va3e5016,
 * so the one handle that could identify a deployment answered nothing.
 *
 * This reads the id from /api/health, from /version.json, and from the page's <meta name="build">, and
 * requires all three to be the same non-empty string. A missing id on any of them fails.
 *
 *   node tools/check-build-handle.mjs --base https://cortex-datum.pages.dev
 *   node tools/check-build-handle.mjs --base ... --expect-empty   # red-branch proof, see below
 *
 * --expect-empty passes only when /api/health answers an empty build while the other two carry one. It is
 * how this check is shown to read the real field rather than a value it made up: run it against a host
 * with the defect and it must say PROVEN.
 */
const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('--base=')) || '').slice('--base='.length)
  || (args.includes('--base') ? args[args.indexOf('--base') + 1] : '');
const expectEmpty = args.includes('--expect-empty');
if (!base) { console.error('usage: check-build-handle.mjs --base <url> [--expect-empty]'); process.exit(2); }

const fail = (m) => { console.error('FAIL: ' + m); process.exit(1); };

async function get(path) {
  const res = await fetch(base + path, { headers: { 'cache-control': 'no-cache' } });
  return { status: res.status, type: res.headers.get('content-type') || '', body: await res.text() };
}

let health, version, page;
try {
  health = await get('/api/health');
  version = await get('/version.json');
  page = await get('/');
} catch (e) {
  fail(`cannot read ${base}: ${e.message}`);
}
if (health.status !== 200 || !health.type.includes('application/json')) fail(`/api/health answered ${health.status} ${health.type}, not a 200 JSON`);
if (version.status !== 200) fail(`/version.json answered ${version.status}`);

let healthBuild = null, versionBuild = null;
try { healthBuild = JSON.parse(health.body).build; } catch { fail('/api/health did not parse as JSON: ' + health.body.slice(0, 80)); }
try { versionBuild = JSON.parse(version.body).build; } catch { fail('/version.json did not parse as JSON: ' + version.body.slice(0, 80)); }
const meta = page.body.match(/<meta name="build" content="([^"]*)"/);
const pageBuild = meta ? meta[1] : null;

const show = (v) => (typeof v === 'string' ? JSON.stringify(v) : String(v));
console.log(`   /api/health build=${show(healthBuild)}  /version.json build=${show(versionBuild)}  page meta build=${show(pageBuild)}`);

if (expectEmpty) {
  // The red branch: the host must show the defect this check exists for, or the check is not reading it.
  if (healthBuild === '' && typeof versionBuild === 'string' && versionBuild !== '' && pageBuild === versionBuild) {
    console.log(`PROVEN: /api/health answers an empty build while the page stamp reads ${pageBuild}, which is the defect this check is for`);
    process.exit(0);
  }
  console.log(`NOT PROVEN: expected /api/health to answer an empty build on a host whose page stamp carries one, and it answered ${show(healthBuild)}. The check is not reading what it claims.`);
  process.exit(1);
}

if (typeof versionBuild !== 'string' || versionBuild === '') fail(`/version.json carries no build id (${show(versionBuild)}), so there is nothing to match`);
if (pageBuild !== versionBuild) fail(`the page stamp says ${show(pageBuild)} and /version.json says ${show(versionBuild)}`);
if (typeof healthBuild !== 'string' || healthBuild === '') fail(`/api/health answers build=${show(healthBuild)} while the page stamp reads ${pageBuild}: the only handle that names a deployment is blank`);
if (healthBuild !== versionBuild) fail(`/api/health says ${show(healthBuild)} and the page stamp says ${show(versionBuild)}: two answers for one deployment`);
/* The shell key is the other half of the same fact, and it was stale on the live site until 10 Dec: the
 * page said app.js?v=5226-56776a14 while app.js hashed 3570e12b, and because the service worker's cache key
 * strips the query, that counter is the only thing that moves a returning visitor onto new bytes. A stale
 * key is invisible in every "same build" check - the id, version.json and sw.js all agreed - and it looked
 * like a caching complaint. So: the hash inside each ?v= token has to be the first 8 hex of the file the
 * host actually serves. */
const keyOf = (name) => {
  const m = page.body.match(new RegExp(name.replace('.', '\\.') + '\\?v=(\\d+)-([0-9a-f]{8})'));
  return m ? { counter: m[1], hash: m[2] } : null;
};
for (const file of ['app.js', 'app.css']) {
  const key = keyOf(file);
  if (!key) { console.log(`   ${file}: the page carries no ${file}?v=<counter>-<hash> key`); continue; }
  let body;
  try {
    const res = await fetch(`${base}/${file}`, { headers: { 'cache-control': 'no-cache' } });
    if (res.status !== 200) fail(`the host answered ${res.status} for /${file}, so its shell key cannot be checked`);
    body = Buffer.from(await res.arrayBuffer());
  } catch (e) { fail(`cannot read /${file}: ${e.message}`); }
  const sha8 = createHash('sha256').update(body).digest('hex').slice(0, 8);
  console.log(`   ${file}: page says ?v=${key.counter}-${key.hash}, the served file hashes ${sha8}`);
  if (key.hash !== sha8) fail(`the page pins ${file} at ?v=${key.counter}-${key.hash} and the host serves ${sha8}: a returning visitor is held on the old bundle by the service worker, because the cache key strips the query and this counter is the only signal`);
}
console.log(`PASS: /api/health, /version.json and the page stamp all say ${versionBuild}, and the shell keys name the served bytes`);
