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

/* pageStamp IS NOT A SERVED BUILD ID. Measured 2027-01-02 on alhayat-789.pages.dev: that host answers
 * /version.json with its ANDROID updater's document - versionCode, versionName, apk, sha256, size, pageStamp -
 * and its web stamp lives in the page's own <meta name="build">. pageStamp there records the page the APK was
 * wrapped from, so reading it as "what build is the deployment serving" answers 2.7.14 for a page that says
 * alhayat-web-2.7.15, and this tool then fails a comparison the deployment never failed. The repository already
 * documents the trap in gate-common/release-notes.sh: "Asking that file for a desktop build stamp is asking the
 * wrong surface."
 * So the page answers first for a host like that, and pageStamp is kept only as a last resort, after the page has
 * been read and had nothing to say - with its provenance named, so a caller can see it came from the updater
 * document rather than from the page. */
const FIELDS = ['build', 'buildDigest', 'stamp', 'id', 'version'];
const LAST_RESORT_FIELDS = ['pageStamp'];

export function idFromVersionJson(text, { lastResort = false } = {}) {
  let d;
  try { d = JSON.parse(text); } catch { return null; }
  if (!d || typeof d !== 'object') return null;
  for (const f of (lastResort ? LAST_RESORT_FIELDS : FIELDS)) {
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

// A REQUEST HEADER IS NOT A SETTLE. `cache-control: no-store` asks; it does not stop an edge that already
// holds the previous deployment's answer, which is a real 200 from a real deployment - just not this one. So
// the first read is the cheap one, and when it is about to be called a disagreement the deployment is read
// again through a query the edge cannot have cached.
async function fetchText(url, { bust = false } = {}) {
  const target = bust ? url + (url.includes('?') ? '&' : '?') + '_settle=' + Date.now() : url;
  const r = await fetch(target, { redirect: 'follow', headers: { 'cache-control': 'no-store' } });
  if (!r.ok) return null;
  return await r.text();
}

export async function servedId(url, { read = fetchText, bust = false } = {}) {
  const base = url.replace(/\/+$/, '');
  const vj = await read(base + '/version.json', { bust });
  if (vj) { const got = idFromVersionJson(vj); if (got) return got; }
  /* THE PAGE ANSWERS BEFORE THE UPDATER DOCUMENT'S pageStamp DOES: the page is the web surface, and pageStamp is
     the page an APK was wrapped from. */
  const page = await read(base + '/', { bust });
  if (page) { const got = idFromHtml(page); if (got) return got; }
  if (vj) { const got = idFromVersionJson(vj, { lastResort: true }); if (got) return got; }
  return null;
}

// THE VERDICT, WITH THE SETTLE IN IT. The release tree is the reference: a deployment that answers the tree's
// id is current, whatever the previous read said. So a first read that disagrees is not a refusal yet - it is
// a question, asked again past the cache. Only a disagreement that survives the second read is a refusal, and
// then the sentence carries both reads so a reader can see which answer said what.
export async function checkServed({ url, tree, read = fetchText, out = console.log } = {}) {
  const first = await servedId(url, { read });
  if (!first) {
    out(`COULD-NOT-RUN: ${url} does not say what build it is (no version.json id and no meta build), so no frame may be called a picture of it`);
    return { rc: 3, served: null, tree: null, settled: false };
  }
  const treeGot = tree ? treeId(tree) : null;
  if (tree && !treeGot) {
    out('COULD-NOT-RUN: the release tree carries no version.json id and no meta build, so the served build cannot be tied to it');
    return { rc: 3, served: first.id, tree: null, settled: false };
  }
  if (!treeGot || treeGot.id === first.id) {
    out(`PASS: the served build is ${first.id}` + (treeGot ? ' and it is the release tree' : ''));
    return { rc: 0, served: first.id, tree: treeGot ? treeGot.id : null, settled: false };
  }
  const second = await servedId(url, { read, bust: true });
  if (second && second.id === treeGot.id) {
    out(`  note: the first answer was behind this deployment: it said ${first.id}, the settled read says ${second.id}, and the release tree is ${treeGot.id}. Compared against the settled read.`);
    out(`PASS: the served build is ${second.id} and it is the release tree`);
    return { rc: 0, served: second.id, tree: treeGot.id, settled: true };
  }
  out(`FAIL: the deployment serves ${first.id} and the release tree is ${treeGot.id}` +
      (second ? ` (read twice: ${first.id}, then ${second.id})` : ' (the settling read could not be answered)') +
      ' - this picture would not be of the release it names');
  return { rc: 1, served: first.id, tree: treeGot.id, settled: Boolean(second) };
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
    /* THE ALHAYAT-789 SHAPE, measured 2027-01-02: an updater document whose only id field is pageStamp, and a page
       that states its own build. The page must answer, and pageStamp must not be mistaken for it. */
    const updater = JSON.stringify({ versionCode: 20714, versionName: '2.7.14', pageStamp: '2.7.14' });
    want(idFromVersionJson(updater) === null, 'an updater document whose only id field is pageStamp yields no served build id');
    want(idFromVersionJson(updater, { lastResort: true }).id === '2.7.14', 'and pageStamp is still readable as a last resort, named as such');
    const alhayatPage = '<meta name="build" content="alhayat-web-2.7.15">';
    const servedFrom = await servedId('https://alhayat.example', { read: async (u) => (u.includes('version.json') ? updater : alhayatPage) });
    want(servedFrom && servedFrom.id === 'alhayat-web-2.7.15' && servedFrom.from === 'meta build', 'the page answers for a host whose version.json is another surface\'s document, not the updater\'s pageStamp');

    writeFileSync(join(dir, 'bare.html'), '<meta name="build">');
    want(idFromHtml(readFileSync(join(dir, 'bare.html'), 'utf8')) === null, 'a meta tag with no content is not an id');
    want(idFromVersionJson('not json') === null, 'a body that is not JSON is not an id');
    const tree = join(dir, 'tree'); writeFileSync(join(dir, 'seed'), '');
    rmSync(tree, { recursive: true, force: true });
    // a tree with neither document answers null, which the caller turns into could-not-run
    const empty = mkdtempSync(join(tmpdir(), 'sbi-empty-'));
    want(treeId(empty) === null, 'a tree with no version document has no id, rather than a made-up one');
    rmSync(empty, { recursive: true, force: true });

    // THE COSTUME THIS FIXTURE EXISTS FOR: an edge answering the previous deployment while the release tree is
    // the current one. One read calls that a disagreement; the settled read calls it what it is.
    const relTree = mkdtempSync(join(tmpdir(), 'sbi-tree-'));
    writeFileSync(join(relTree, 'version.json'), JSON.stringify({ build: 'vAAA111' }));
    const reader = (answers) => {
      let call = 0;
      return async (url, { bust = false } = {}) => {
        call += 1;
        const id = bust ? answers.second : answers.first;
        return id ? JSON.stringify({ build: id }) : null;
      };
    };
    let said = [];
    let res = await checkServed({ url: 'https://example.invalid', tree: relTree, read: reader({ first: 'vAAA111' }), out: (l) => said.push(l) });
    want(res.rc === 0 && !res.settled, 'a deployment serving the release tree passes on one read, without settling');

    said = [];
    res = await checkServed({ url: 'https://example.invalid', tree: relTree, read: reader({ first: 'vOLD000', second: 'vAAA111' }), out: (l) => said.push(l) });
    want(res.rc === 0 && res.settled, 'a lagging answer that settles onto the release tree passes');
    want(said.some((l) => l.includes('the first answer was behind this deployment') && l.includes('vOLD000') && l.includes('vAAA111')), 'the settle names both answers and the tree');

    said = [];
    res = await checkServed({ url: 'https://example.invalid', tree: relTree, read: reader({ first: 'vOLD000', second: 'vOLD000' }), out: (l) => said.push(l) });
    want(res.rc === 1, 'a disagreement that survives the settling read is still refused');
    want(said.some((l) => l.includes('read twice: vOLD000, then vOLD000')), 'the refusal says it was read twice, with both answers');

    said = [];
    res = await checkServed({ url: 'https://example.invalid', tree: relTree, read: async () => null, out: (l) => said.push(l) });
    want(res.rc === 3, 'a deployment that says nothing is could-not-run, not a pass and not a refusal');
    rmSync(relTree, { recursive: true, force: true });
  } finally { rmSync(dir, { recursive: true, force: true }); }
  if (fails.length) { console.log('SELF-TEST FAIL: ' + fails.length + ' case(s)'); return 1; }
  console.log(`selftest passed: ${n} cases, none of them needing the network`);
  return 0;
}

if (has('selftest')) process.exit(await selftest());
const url = arg('url');
if (!url) { console.error('usage: served-build-id.mjs --url <served page> [--tree <extracted release tree>] [--json] | --selftest'); process.exit(2); }
const tree = arg('tree');
const lines = [];
const res = await checkServed({ url, tree, out: (line) => { lines.push(line); if (!has('json')) console.log(line); } });
if (has('json')) console.log(JSON.stringify({ url, served: res.served, tree: res.tree, settled: res.settled }, null, 2));
process.exit(res.rc);
