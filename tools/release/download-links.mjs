#!/usr/bin/env node
/* download-links.mjs - the download links our own apps carry must answer with the file they claim.
 *
 * Found 2026-12-21: PRISM's download sheet linked prism-axd.pages.dev/download?os=... and every one of them
 * answered 404. Nothing noticed, because the only check that looked at download surfaces measured the hub's
 * page and never the links inside an app's own tree. A dead link in an app is invisible to every build gate:
 * the build is fine, the page renders, and the person who clicks Download gets a 404.
 *
 * This walks the product trees in this repository, takes every link to one of our own hosts, and asks each one
 * for the first byte. A link passes when it answers 200 and the thing it answers with is a file - a binary
 * extension in the final URL, or a binary content-type. A link fails when it 404s, when it answers with HTML
 * where a file is claimed, or when it redirects somewhere that does neither.
 *
 * What it cannot measure it NAMES, because a coverage line that is printed is the difference between a check
 * and a claim: a link built at runtime (a template, a placeholder, a concatenation), a host it was told not to
 * probe, a tree it did not scan.
 *
 * Usage:
 *   node tools/release/download-links.mjs [--json] [--plant dead|live] [--tree DIR ...]
 *   node tools/release/download-links.mjs --selftest
 *
 * Exit: 0 every link answered with a file, 1 at least one did not, 3 nothing could be measured.
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, extname, relative } from 'node:path';
import { stripComments, kindOf } from './strip-comments.mjs';

const ROOT = process.cwd();
const argv = process.argv.slice(2);
const has = (n) => argv.includes('--' + n);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };

/* The hosts are ours. A link to someone else's site is not this check's business, and pretending it is would
 * make the check fail for reasons no product lane owns. */
const OURS = [/\.pages\.dev$/i, /\.workers\.dev$/i, /(^|\.)aethongroup\.com$/i];
const FILE_EXT = /\.(exe|dmg|deb|appimage|apk|zip|tar\.gz|tgz|msi|pkg|snap|aab)$/i;
const SKIP_EXT = new Set(['.png', '.jpg', '.jpeg', '.svg', '.webp', '.ico', '.woff', '.woff2', '.ttf', '.css', '.map']);
const SCAN_EXT = new Set(['.html', '.js', '.mjs', '.json', '.webmanifest']);
/* Named exclusions, because a coverage line is only honest if it says what it left out: .github holds workflow
 * files whose URLs are runner plumbing, docs and design-artifacts hold pages nobody installs from, ev6 through ev11 and qa are
 * harness scratch, and a red in any of them belongs to nobody. Listed rather than silently skipped, so a reader
 * can disagree with the boundary. */
const NOT_A_PRODUCT_TREE = ['node_modules', '.git', 'tools', 'tests', '.github', '.wrangler', 'docs',
  'design-artifacts', 'qa', 'shared', 'brand', 'gate-common', 'gate-input', 'android', 'ev6', 'ev7', 'ev8',
  'ev9', 'ev10', 'ev11'];

function hostOf(u) { try { return new URL(u).hostname; } catch { return ''; } }
function isOurs(u) { const h = hostOf(u); return !!h && OURS.some((re) => re.test(h)); }

/* A link that is built at runtime cannot be probed from the tree, and saying so is the point. */
function runtimeBuilt(s) {
  return /[<{$]|\{\{|%s|\$\{|\+\s*['"`]|platform|process\.platform|navigator\.platform/i.test(s);
}

/* A link that ends in a slash or an empty query is a PREFIX: the rest is concatenated in code, and probing the
 * prefix measures nothing. A link carrying ?os= is the opposite - the sheet picks a platform at runtime, and the
 * check can pick the same platforms, so each one is probed rather than excused. */
const PLATFORMS = ['windows', 'win', 'mac', 'mac-intel', 'linux', 'android'];
function isPrefix(u) {
  return /\/$/.test(u) || /[?&][a-z]+=$/.test(u) && !/[?&]os=$/.test(u);
}
function expand(u) {
  if (/[?&]os=$/.test(u)) return PLATFORMS.map((p) => u + p);
  return [u];
}

function downloadish(u) {
  const lower = u.toLowerCase();
  if (FILE_EXT.test(lower)) return true;
  if (/\/(download|dl|gh|releases\/download)(\/|\?|$)/.test(lower)) return true;
  if (/[?&]os=/.test(lower)) return true;
  return false;
}

function walk(dir, out = []) {
  let entries;
  try { entries = readdirSync(dir); } catch { return out; }
  for (const e of entries) {
    if (e === 'node_modules' || e === '.git' || e === 'dist' || e === 'build') continue;
    const p = join(dir, e);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p, out);
    else if (SCAN_EXT.has(extname(e).toLowerCase())) out.push(p);
  }
  return out;
}

function linksIn(file) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { return []; }
  /* CODE, NOT PROSE. On 2026-12-21 this check reported six dead PRISM links that were all inside a block comment
   * recording why the route was abandoned; the live sheet was already fixed. A link in a comment is not a link a
   * person can click, and a check whose sentence is not what it measures gets argued with until it is disabled. */
  text = stripComments(text, kindOf(file));
  const found = new Set();
  const re = /https?:\/\/[^\s"'`<>\\)]{4,300}/g;
  let m;
  while ((m = re.exec(text))) found.add(m[0].replace(/[,.;]+$/, ''));
  return [...found].filter(isOurs);
}

async function probe(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(url, { redirect: 'follow', signal: ctrl.signal, headers: { Range: 'bytes=0-0', 'User-Agent': 'download-links' } });
    const ct = (r.headers.get('content-type') || '').toLowerCase();
    const cd = (r.headers.get('content-disposition') || '').toLowerCase();
    const finalUrl = r.url || url;
    const fileish = FILE_EXT.test(finalUrl) || FILE_EXT.test(cd) || /octet-stream|application\/(zip|x-msdownload|x-apple-diskimage|vnd\.android\.package-archive)/.test(ct);
    return { status: r.status, ok: r.ok || r.status === 206, contentType: ct, finalUrl, fileish };
  } catch (e) {
    return { error: String(e.message || e) };
  } finally { clearTimeout(t); }
}

function trees(explicit) {
  if (explicit.length) return explicit;
  // Product trees, named rather than discovered by walking the whole repository: a check that scans everything
  // measures fixtures and test pages, and its reds belong to nobody.
  const candidates = readdirSync(ROOT).filter((d) => {
    try { return statSync(join(ROOT, d)).isDirectory() && !NOT_A_PRODUCT_TREE.includes(d); } catch { return false; }
  });
  return candidates.map((d) => join(ROOT, d)).filter((d) => existsSync(d));
}

function selftest() {
  const fails = []; let n = 0;
  const want = (c, m) => { n++; console.log((c ? 'PASS self-test: ' : 'SELF-TEST FAIL: ') + m); if (!c) fails.push(m); };
  want(isOurs('https://prism-axd.pages.dev/download?os=win'), 'a pages.dev host is ours');
  want(isOurs('https://datum-dl.pages.dev/dl/prism/'), 'the download host is ours');
  want(!isOurs('https://github.com/aethongroup/other'), 'github is not treated as ours by host alone');
  want(downloadish('https://prism-axd.pages.dev/download?os=win'), 'a /download?os= link is a download link');
  want(downloadish('https://datum-dl.pages.dev/dl/prism/PRISM.exe'), 'a link ending in .exe is a download link');
  want(!downloadish('https://prism-axd.pages.dev/'), 'the site root is not a download link');
  want(runtimeBuilt('https://x.pages.dev/download?os=<platform>'), 'a placeholder is runtime-built and must be named, not probed');
  want(runtimeBuilt('https://x.pages.dev/dl/' + '${name}'), 'a template literal is runtime-built');
  want(!runtimeBuilt('https://datum-dl.pages.dev/dl/prism/PRISM-1.0.149.exe'), 'a literal file link is not runtime-built');
  want(isPrefix('https://datum-dl.pages.dev/dl/prism/'), 'a link ending in a slash is a prefix, not a link to probe');
  want(!isPrefix('https://prism-axd.pages.dev/download?os='), 'an ?os= link is not a prefix - the platforms can be picked and probed');
  want(expand('https://prism-axd.pages.dev/download?os=').length === 6, 'an ?os= link expands to the platforms the sheets offer');
  if (fails.length) { console.log('SELF-TEST FAIL: ' + fails.length + ' case(s)'); return 1; }
  console.log(`selftest passed: ${n} cases, none of them needing the network`);
  return 0;
}

if (has('selftest')) process.exit(selftest());

const explicit = [];
for (let i = 0; i < argv.length; i++) if (argv[i] === '--tree') explicit.push(join(ROOT, argv[++i]));
const dirs = has('only-planted') ? [] : trees(explicit);
const rows = [];
const runtime = [];
const hosts = new Set();
let files = 0;

for (const d of dirs) {
  const fs = walk(d);
  files += fs.length;
  for (const f of fs) {
    for (const u of linksIn(f)) {
      const where = relative(ROOT, f);
      if (!downloadish(u)) continue;
      hosts.add(hostOf(u));
      if (runtimeBuilt(u) || isPrefix(u)) { runtime.push({ link: u, where }); continue; }
      for (const x of expand(u)) rows.push({ link: x, where });
    }
  }
}

const plant = arg('plant');
if (plant === 'dead') rows.push({ link: 'https://datum-dl.pages.dev/dl/this-file-does-not-exist-2026-12-21.exe', where: 'planted' });
if (plant === 'live') rows.push({ link: 'https://datum-dl.pages.dev/dl/lucid/mac', where: 'planted' });
/* --only-planted measures the planted link and nothing else, so "a dead link fails it" and "a live link passes
 * it" are statements about the check rather than about whatever the fleet happens to be doing today. Without
 * it a planted-live run would still be red on a real defect somewhere else, and would prove nothing. */
if (has('only-planted')) {
  const keep = rows.filter((r) => r.where === 'planted');
  rows.length = 0;
  rows.push(...keep);
}

const seen = new Set();
const results = [];
for (const r of rows) {
  if (seen.has(r.link)) continue;
  seen.add(r.link);
  const p = await probe(r.link);
  results.push({ ...r, ...p });
}

const dead = results.filter((r) => r.error || !r.ok || !r.fileish);
if (has('json')) {
  console.log(JSON.stringify({ results, runtime, hosts: [...hosts], trees: dirs.map((d) => relative(ROOT, d)), files }, null, 2));
} else {
  for (const r of results) {
    if (r.error) console.log(`DEAD    ${r.link}  (${r.error})  in ${r.where}`);
    else if (!r.ok) console.log(`DEAD    ${r.link}  HTTP ${r.status}  in ${r.where}`);
    else if (!r.fileish) console.log(`NOT A FILE  ${r.link}  HTTP ${r.status} ${r.contentType || '(no content-type)'} -> ${r.finalUrl}  in ${r.where}`);
    else console.log(`ok      ${r.link}  HTTP ${r.status}  in ${r.where}`);
  }
  for (const r of runtime) console.log(`RUNTIME ${r.link}  built at runtime, so nothing could be probed  in ${r.where}`);
  console.log('');
  console.log(`download links: ${results.length} probed across ${dirs.length} tree(s) (${files} files), ${dead.length} did not answer with the file they claim, ${runtime.length} built at runtime`);
  console.log(`coverage: hosts probed ${[...hosts].join(', ') || '(none)'}; trees scanned ${dirs.map((d) => relative(ROOT, d)).join(', ') || '(none)'}`);
  console.log('not covered: a link assembled from a value only the app knows at runtime (named above), a host this run could not reach, and any tree not in the scanned list');
  console.log('left out by name: ' + NOT_A_PRODUCT_TREE.join(', ') + ' - none of them is a tree a person installs from');
}
process.exit(dead.length ? 1 : results.length ? 0 : 3);
