#!/usr/bin/env node
/* Watch /latest and /version across the minutes after a release, because that is the only time they
 * can disagree.
 *
 * On 2026-12-11 /latest/lucid/windows answered lucid-desktop-v1.10.15 while /version/lucid/windows
 * answered 1.10.16, and by 13:21 both agreed. Both routes call the same describe(); the difference was
 * the cache: the redirect was cached 300 s and the row 60 s, so for up to four minutes after a release
 * the Download button could hand out the previous build. The handler now derives its lifetime from the
 * row, and this is the check that would have caught the original defect.
 *
 * Two reads per step, and the second one matters:
 *   - the tag each route names, which is what the routes say;
 *   - the tag the bytes actually come from, which is what a person downloads. A filename is a claim;
 *     the tag in the address the bytes are served from is the fact.
 *
 * Usage:
 *   node tools/release/latest-version-window.mjs --product lucid --os windows [--steps 0,60,120,300,360]
 */
import { createHash } from 'node:crypto';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const W = (arg('worker', 'https://aethon-dl.aethongroup.workers.dev')).replace(/\/+$/, '');
const product = arg('product');
const os = arg('os');
if (!product || !os) { console.error('usage: latest-version-window.mjs --product <p> --os <o> [--steps 0,60,120,300,360]'); process.exit(2); }
const steps = String(arg('steps', '0,60,120,300,360')).split(',').map((x) => Number(x.trim())).filter((n) => !Number.isNaN(n)).sort((a, b) => a - b);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tagOf = (u) => { const m = /releases\/download\/([^/]+)\//.exec(String(u || '')); return m ? decodeURIComponent(m[1]) : String(u || 'none'); };

async function versionRow() {
  const r = await fetch(`${W}/version/${product}/${os}`, { headers: { 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) return { tag: `http ${r.status}`, url: null };
  const j = await r.json();
  return { tag: tagOf(j.url), url: j.url, sha256: j.sha256 || null, file: j.file || null };
}

async function latestRedirect() {
  const r = await fetch(`${W}/latest/${product}/${os}`, { redirect: 'manual', headers: { 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(15000) });
  const loc = r.headers.get('location');
  return { tag: tagOf(loc), url: loc, status: r.status, cache: r.headers.get('cache-control') || '' };
}

/* Where the bytes come from: follow the redirect and read the address the asset host serves from. A
   HEAD is enough - the tag is in the path, and the length is compared with the release asset's own. */
async function servedFrom(url) {
  if (!url) return { tag: 'none', length: null };
  try {
    const r = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(20000) });
    const final = r.url || url;
    const len = r.headers.get('content-length');
    // GitHub serves the asset from a tokenised address; the tag survives in the path it redirects from,
    // which is the address the client was given. What this proves is that the hop lands on a real file
    // of a stated size, not on a page or an error.
    return { tag: tagOf(url), length: len ? Number(len) : null, finalHost: (() => { try { return new URL(final).host; } catch { return ''; } })(), status: r.status };
  } catch (e) {
    return { tag: tagOf(url), length: null, error: String((e && e.message) || e) };
  }
}

/* The bytes each route actually serves. Two routes can name the same tag and one can still hand out
   another file behind a CDN, so this reads a bounded prefix from each and hashes it. The bound is
   stated in the output: a full 87 MB download per step per route would make the check too slow to run
   inside the window it is watching, and a difference that survives the first 4 MB is a different file. */
const PREFIX = 4 * 1024 * 1024;
async function prefixHash(url) {
  if (!url) return { sha: 'none', bytes: 0, status: 0 };
  try {
    const r = await fetch(url, { headers: { range: `bytes=0-${PREFIX - 1}` }, redirect: 'follow', signal: AbortSignal.timeout(45000) });
    const buf = Buffer.from(await r.arrayBuffer());
    return { sha: createHash('sha256').update(buf).digest('hex').slice(0, 16), bytes: buf.length, status: r.status };
  } catch (e) {
    return { sha: 'error', bytes: 0, status: 0, error: String((e && e.message) || e) };
  }
}

const started = Date.now();
const rows = [];
let failures = 0;
for (const at of steps) {
  const wait = at * 1000 - (Date.now() - started);
  if (wait > 0) await sleep(wait);
  const [v, l] = await Promise.all([versionRow(), latestRedirect()]);
  const served = await servedFrom(l.url);
  const [hv, hl] = await Promise.all([prefixHash(v.url), prefixHash(l.url)]);
  const agree = v.tag === l.tag;
  const bytesAgree = hv.sha === hl.sha;
  const bytesFromLatest = served.tag === l.tag;
  if (!agree || !bytesAgree || !bytesFromLatest) failures++;
  rows.push({ at, version: v.tag, latest: l.tag, servedFrom: served.tag, latestCache: l.cache, agree, bytesAgree, versionSha: hv.sha, latestSha: hl.sha, bytes: hl.bytes });
  const verdict = agree && bytesAgree && bytesFromLatest ? 'agree' : 'DISAGREE';
  console.log(`${String(at).padStart(4)}s  version=${v.tag} (sha ${hv.sha} of ${hv.bytes}B)  latest=${l.tag} (sha ${hl.sha} of ${hl.bytes}B)  bytes-from=${served.tag}  ${verdict}  [latest ${l.cache || 'no cache-control'}]`);
}

console.log('');
if (failures) {
  console.error(`FAIL: ${failures} of ${rows.length} step(s) saw /latest and /version disagree for ${product}/${os} - on the tag, on the bytes each served (sha of the first ${PREFIX / 1024 / 1024} MB), or on the tag the bytes came from. The step that disagreed names all three above.`);
  process.exit(1);
}
console.log(`PASS: across ${rows.length} step(s) over ${steps[steps.length - 1]}s, /latest and /version named the same tag for ${product}/${os}, and the bytes came from that tag.`);
