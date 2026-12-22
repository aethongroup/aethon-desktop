#!/usr/bin/env node
/* served-build-id.mjs - what build is the deployment actually serving, and is it the release we think?
 *
 * Audit row 19: "these pictures are of the shipped build" was measured only when a person dispatched the
 * capture, and the capture took the caller's word for which release it was photographing. A frame could be
 * taken of a preview tree, or of a deployment older than the release named in its sidecar, and nothing read
 * the page to find out.
 *
 * So the served page is asked what build it is, in the page's own words: version.json first (build,
 * buildDigest, stamp, id, pageStamp - the field differs per host), then <meta name="build" content="...">.
 * If the release's tree is given as well, the two must be the same id, or the deployment is not the release.
 *
 *   served-build-id.mjs --url https://lucid-aethon.pages.dev --tree ./tree
 *   served-build-id.mjs --url ... --json
 *   served-build-id.mjs --selftest
 *
 * Exit: 0 the served id was read (and matches the tree when one was given); 1 the two disagree, named;
 *       3 the served id could not be read, so nothing may be photographed and called a picture of it.
 */
import { readFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes('--' + n);

const FIELDS = ['build', 'buildDigest', 'stamp', 'id', 'pageStamp', 'version'];

export function idFromVersionJson(text) {
  let d;
  try { d = JSON.parse(text); } catch { return null; }
  if (!d || typeof d !== 'object') return null;
  for (const f of FIELDS) {
    const v = d[f];
    if (typeof v === 'string' && v.trim()) return { id: v.trim(), from: 'version.json:' + f };
  }
  return null;
}

export function idFromHtml(text) {
  const m = /<meta\s+name=["']build["']\s+content=["']([^"']+)["']/i.exec(text)
    || /<meta\s+content=["']([^"']+)["']\s+name=["']build["']/i.exec(text);
  return m && m[1].trim() ? { id: m[1].trim(), from: 'meta build' } : null;
}

async function fetchText(url) {
  const r = await fetch(url, { redirect: 'follow', headers: { 'cache-control': 'no-store' } });
  if (!r.ok) return null;
  return await r.text();
}

export async function servedId(url) {
  const base = url.replace(/\/+$/, '');
  const vj = await fetchText(base + '/version.json');
  if (vj) { const got = idFromVersionJson(vj); if (got) return got; }
  const page = await fetchText(base + '/');
  if (page) { const got = idFromHtml(page); if (got) return got; }
  return null;
}

export function treeId(dir) {
  const vj = join(dir, 'version.json');
  if (existsSync(vj)) { const got = idFromVersionJson(readFileSync(vj, 'utf8')); if (got) return got; }
  const idx = join(dir, 'index.html');
  if (existsSync(idx)) { const got = idFromHtml(readFileSync(idx, 'utf8')); if (got) return got; }
  return null;
}

async function selftest() {
  const fails = []; let n = 0;
  const want = (c, m) => { n++; console.log((c ? 'PASS self-test: ' : 'SELF-TEST FAIL: ') + m); if (!c) fails.push(m); };
  const dir = mkdtempSync(join(tmpdir(), 'sbi-'));
  try {
    writeFileSync(join(dir, 'v.json'), JSON.stringify({ product: 'x', build: 'v4c93ad0' }));
    want(idFromVersionJson(readFileSync(join(dir, 'v.json'), 'utf8')).id === 'v4c93ad0', 'version.json build is read');
    writeFileSync(join(dir, 'v2.json'), JSON.stringify({ buildDigest: 'df11dd91b380' }));
    want(idFromVersionJson(readFileSync(join(dir, 'v2.json'), 'utf8')).id === 'df11dd91b380', 'buildDigest is read when build is absent');
    writeFileSync(join(dir, 'p.html'), '<meta name="build" content="v82ad551">');
    want(idFromHtml(readFileSync(join(dir, 'p.html'), 'utf8')).id === 'v82ad551', 'meta build is read when there is no version.json');
    writeFileSync(join(dir, 'p2.html'), '<meta content="v1f057f8" name="build">');
    want(idFromHtml(readFileSync(join(dir, 'p2.html'), 'utf8')).id === 'v1f057f8', 'meta build is read when content comes first');
    writeFileSync(join(dir, 'bare.html'), '<meta name="build">');
    want(idFromHtml(readFileSync(join(dir, 'bare.html'), 'utf8')) === null, 'a meta tag with no content is not an id');
    want(idFromVersionJson('not json') === null, 'a body that is not JSON is not an id');
    const tree = join(dir, 'tree'); writeFileSync(join(dir, 'seed'), '');
    rmSync(tree, { recursive: true, force: true });
    // a tree with neither document answers null, which the caller turns into could-not-run
    const empty = mkdtempSync(join(tmpdir(), 'sbi-empty-'));
    want(treeId(empty) === null, 'a tree with no version document has no id, rather than a made-up one');
    rmSync(empty, { recursive: true, force: true });
  } finally { rmSync(dir, { recursive: true, force: true }); }
  if (fails.length) { console.log('SELF-TEST FAIL: ' + fails.length + ' case(s)'); return 1; }
  console.log(`selftest passed: ${n} cases, none of them needing the network`);
  return 0;
}

if (has('selftest')) process.exit(await selftest());
const url = arg('url');
if (!url) { console.error('usage: served-build-id.mjs --url <served page> [--tree <extracted release tree>] [--json] | --selftest'); process.exit(2); }
const got = await servedId(url);
if (!got) {
  console.log(`COULD-NOT-RUN: ${url} does not say what build it is (no version.json id and no meta build), so no frame may be called a picture of it`);
  process.exit(3);
}
const tree = arg('tree');
let treeGot = null;
if (tree) treeGot = treeId(tree);
const out = { url, served: got.id, from: got.from, tree: treeGot ? treeGot.id : null, tree_from: treeGot ? treeGot.from : null };
if (has('json')) console.log(JSON.stringify(out, null, 2));
else console.log(`served ${url} is ${got.id} (${got.from})` + (treeGot ? `; the release tree is ${treeGot.id} (${treeGot.from})` : ''));
if (treeGot && treeGot.id !== got.id) {
  console.log(`FAIL: the deployment serves ${got.id} and the release tree is ${treeGot.id} - this picture would not be of the release it names`);
  process.exit(1);
}
if (tree && !treeGot) {
  console.log('COULD-NOT-RUN: the release tree carries no version.json id and no meta build, so the served build cannot be tied to it');
  process.exit(3);
}
console.log(`PASS: the served build is ${got.id}` + (treeGot ? ' and it is the release tree' : ''));
process.exit(0);
