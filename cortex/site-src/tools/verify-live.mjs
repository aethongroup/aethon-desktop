// Bind the published bytes to the bytes this run built, so a check cannot pass on something else.
// Nothing here resolves an asset by version: every file is the local build's own file, and the served
// copy must hash to it. The index is compared first, because it is what names the ?v= values; a stale
// index with fresh assets (or the reverse) fails here.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const LIVE = process.env.LIVE;
if (!LIVE) {
  console.error('FAIL: LIVE is not set. This script measures the site you name, and a default would measure production while claiming to measure a build. Example: LIVE=https://<deployment>.cortex-datum.pages.dev node verify-live.mjs');
  process.exit(1);
}
const root = process.env.ROOT || 'public';
const md5 = (b) => createHash('md5').update(b).digest('hex');
const get = async (u) => { const r = await fetch(u + (u.includes('?') ? '&' : '?') + 'cb=' + Math.random().toString(36).slice(2)); return { status: r.status, buf: Buffer.from(await r.arrayBuffer()) }; };
const fails = [];
const localIndex = readFileSync(root + '/index.html');
const liveIndex = await get(LIVE + '/');
if (liveIndex.status !== 200) fails.push(`index: HTTP ${liveIndex.status}`);
if (md5(localIndex) !== md5(liveIndex.buf)) fails.push(`index: served ${md5(liveIndex.buf)} != built ${md5(localIndex)}`);
const html = liveIndex.buf.toString('utf8');
const refs = [...html.matchAll(/(?:src|href)="\/([A-Za-z0-9_.-]+\.(?:js|css))(\?v=[0-9]+)?"/g)].map((m) => m[1] + (m[2] || ''));
for (const ref of new Set(refs)) {
  const file = ref.split('?')[0];
  const local = readFileSync(root + '/' + file);
  const live = await get(LIVE + '/' + ref);
  if (live.status !== 200) { fails.push(`${ref}: HTTP ${live.status}`); continue; }
  if (md5(local) !== md5(live.buf)) fails.push(`${ref}: served ${md5(live.buf)} != built ${md5(local)}`);
  else console.log(`ok ${ref} -> ${md5(local)}`);
}
// An inline script covered by a CSP sha256 is blocked outright if one character changes, and the page
// still renders - the logic simply never runs. Every inline script served must be covered by the
// header's own hashes, or the deploy is wrong even when the bytes match.
{
  const csp = (html.match(/script-src([^;]*)/) || [, ''])[1];
  const listed = new Set([...csp.matchAll(/'sha256-([A-Za-z0-9+/=]+)'/g)].map((m) => m[1]));
  const inline = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  for (const [i, body] of inline.entries()) {
    const h = createHash('sha256').update(body).digest('base64');
    if (!listed.has(h)) fails.push(`inline script ${i} is not covered by the CSP (sha256-${h})`);
  }
  if (inline.length && listed.size === 0) fails.push('CSP has no script hashes but inline scripts are served');
  console.log(`ok inline scripts covered by CSP -> ${inline.length}/${inline.length}`);
  if (!/must not outlive the app/.test(html)) fails.push('opening layer remover missing from the first HTML');
}
// A hash proves which bytes are live; these assert what those bytes contain, so a deploy that ships
// the right file without the change still fails. One line per shipped change: [name, pattern, haystack, mustBePresent].
{
  const vOf = (name) => (html.match(new RegExp(name.replace('.', '\\.') + '\\?v=(\\d+)')) || [])[1];
  const appJs = (await get(LIVE + '/app.js?v=' + vOf('app.js'))).buf.toString('utf8');
  const appCss = (await get(LIVE + '/app.css?v=' + vOf('app.css'))).buf.toString('utf8');
  const changes = [
    ['opening screen in the first HTML', /id="cortexboot"/, html, true],
    ['opening mark is a data URI', /id="cortexboot"[^>]*><img src="data:image\/png;base64,/, html, true],
    ['grid short labels', /shortKey/, appJs, true],
    ['bilingual legal key removed', /\u0627\u0644\u062e\u0635\u0648\u0635\u064a\u0629 \u00b7 Privacy/, appJs, false],
    ['shared legal slot', /data-datum-legal/, appJs, true],
    ['window scroll cue', /has-more/, appCss, true],
    ['icon plates removed', /\.itile::after\s*\{\s*content:\s*none/, appCss, true],
    ['glass phone sheet', /data-ui="phone"\] \.window\.sheet/, appCss, true],
    ['build stamp in the page', /<meta name="build" content="20\d{12}">/, html, true],
    ['build label reads the stamp', /web v.*·|meta\[name="build"\]/, appJs, true],
  ];
  // The stamp the page carries must be the same one the service worker caches under, or a returning
  // user keeps the old build while the page says it is new.
  const pageStamp = (html.match(/<meta name="build" content="(20\d{12})">/) || [])[1];
  const swStamp = (readFileSync(root + '/sw.js', 'utf8').match(/cortex-(20\d{12})/) || [])[1];
  if (!pageStamp || pageStamp !== swStamp) fails.push(`build stamp: page ${pageStamp} != service worker ${swStamp}`);
  else console.log(`ok build stamp page == sw ${pageStamp}`);
  for (const [name, re, hay, want] of changes) {
    const has = re.test(hay);
    if (has !== want) fails.push(`change: ${name} ${want ? 'missing' : 'still present'}`);
    else console.log(`ok change: ${name} ${want ? 'present' : 'absent'}`);
  }
}
for (const f of ['aethon-splash.js', 'sw.js', 'manifest.webmanifest']) {
  const local = readFileSync(root + '/' + f);
  const live = await get(LIVE + '/' + f);
  if (md5(local) !== md5(live.buf)) fails.push(`${f}: served ${md5(live.buf)} != built ${md5(local)}`);
  else console.log(`ok ${f} -> ${md5(local)}`);
}
const health = JSON.parse((await get(LIVE + '/api/health')).buf.toString('utf8'));
const sw = readFileSync(root + '/sw.js', 'utf8');
// 14 digits: the cache name is the build stamp, and at 12 it collided for two builds in one minute.
const stamp = (sw.match(/20\d{12}/) || [])[0];
if (!stamp) fails.push('sw.js carries no 14-digit build stamp, so a deploy may not invalidate the old cache');
else if (health.build !== stamp) fails.push(`health build ${health.build} != this build's stamp ${stamp}`);
else console.log(`ok /api/health build ${health.build} matches this build`);
if (fails.length) { console.error('verify-live FAILED:'); for (const f of fails) console.error(' - ' + f); process.exit(1); }
console.log('verify-live: every served byte is this build');
