#!/usr/bin/env node
/* Every served file, raw bytes: does any of them still carry a build id that is not the tree's current one?
 *
 * Why this is a second check and not the derivation again. A content-addressed id is derived from a tree's
 * bytes with the id literals normalised out - that is what makes writing the id not move the id. The moment
 * that normalisation exists, no comparison built on the derivation can see a stale carrier: on 2026-12-14
 * lucid-web/index.html carried <meta name="lucid-build" content="v7188a5f"> beside <meta name="build"
 * content="vf27fe9f">, every id comparison agreed, restamp-stale-trees printed "already agrees", and the
 * stale string was found by main grepping the file. A check that cannot fail at the thing it exists to
 * catch is not a check.
 *
 * So this reads the raw bytes of every file the tree serves and fails on any id-looking token that is not
 * the current id. No normalising, no derivation, no manifest: if a file says an id, it says this one.
 *
 * Scope is the tree's SERVED files, by the same exclusion products.json declares for the derivation
 * (version.json, manifest-files.json, _*, and a product's own i18n/*.js). Tooling and self-tests inside a
 * product directory are deliberately out of scope: their fixtures carry ids on purpose, and a check that
 * flagged its own fixtures would be switched off within a week.
 *
 * Usage:
 *   node tools/release/carrier-audit.mjs                  every product with a tree in this checkout
 *   node tools/release/carrier-audit.mjs --product lucid   one product
 *   node tools/release/carrier-audit.mjs --json
 *   node tools/release/carrier-audit.mjs --selftest        the cases, then the suite proves it can fail
 *
 * Exit: 0 clean, 1 a stale carrier was found, 3 nothing could be measured.
 */
import { readFileSync, readdirSync, statSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join, dirname, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const CODE_FINDINGS = 1;
/* The token shape follows the product's own id. Every product this repo stamps in-tree uses v + 7 or 8 hex,
 * except EON, whose id is a bare e0c941ba - so a pattern fixed on "v" would look at EON's files and find
 * nothing, which is a silent pass dressed as a clean tree. The width is the current id's own width, so a
 * different-length hash in the same file is not a candidate at all. */
const tokenRe = (currentId) => {
  const hex = currentId.replace(/^v/, '');
  return new RegExp('\\b' + (currentId.startsWith('v') ? 'v' : '') + '[0-9a-f]{' + hex.length + '}\\b', 'g');
};

/* The files a tree serves, by the exclusion products.json declares for its derivation. A pattern with a
 * slash (i18n/*.js) is matched against the path inside the tree; a bare name or _* against the basename. */
function servedFiles(dir, excluded = []) {
  const pats = excluded.map((p) => p.trim()).filter(Boolean);
  const hit = (rel) => {
    const base = rel.split('/').pop();
    return pats.some((p) => {
      if (p === '_*') return base.startsWith('_');
      if (p.includes('*')) {
        const re = new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
        return re.test(rel) || re.test(base);
      }
      return rel === p || base === p;
    });
  };
  const walk = (d, base = '') => readdirSync(d).flatMap((name) => {
    const full = join(d, name);
    const rel = base ? base + '/' + name : name;
    return statSync(full).isDirectory() ? walk(full, rel) : [rel];
  });
  return walk(dir).filter((f) => !hit(f)).sort();
}

/* The audit itself, pure: a directory, the id it must carry, and the exclusions. Every id-looking token in
 * a served file that is not the current id is a finding. Binary files are skipped and counted, because a
 * token inside a PNG is not a carrier and reporting one would be noise that gets the check switched off. */
export function audit(dir, currentId, excluded = []) {
  const files = servedFiles(dir, excluded);
  const findings = [];
  const ID_TOKEN = tokenRe(currentId);
  let binary = 0;
  for (const rel of files) {
    const buf = readFileSync(join(dir, rel));
    if (buf.includes(0)) { binary++; continue; }
    const text = buf.toString('utf8');
    if (!text.includes('v')) continue;
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      for (const m of line.matchAll(ID_TOKEN)) {
        if (m[0] !== currentId) findings.push({ file: rel, line: i + 1, token: m[0] });
      }
    });
  }
  return { files: files.length, binary, findings };
}

function derive(product, dir) {
  const r = spawnSync('python3', [join(ROOT, 'tools/release/build-id.py'), product, '--from-tree', dir], { encoding: 'utf8' });
  const out = (r.stdout || '').trim();
  if (r.status !== 0 || !/^v?[0-9a-z]{6,}$/.test(out)) {
    return { err: `its id could not be derived (${String((r.stderr || r.stdout || r.error || '')).trim().split('\n')[0] || 'no output'})` };
  }
  return { id: out };
}

function selfTest() {
  const tmp = mkdtempSync(join(tmpdir(), 'carrier-audit-'));
  let pass = 0, fail = 0;
  const ok = (cond, name, detail = '') => { if (cond) { pass++; console.log('  ok ' + name); } else { fail++; console.log('FAIL: ' + name + (detail ? ' - ' + detail : '')); } };
  const tree = (name, files) => {
    const d = join(tmp, name);
    mkdirSync(d, { recursive: true });
    for (const [rel, body] of Object.entries(files)) {
      mkdirSync(dirname(join(d, rel)), { recursive: true });
      writeFileSync(join(d, rel), body);
    }
    return d;
  };
  const CUR = 'v1a2b3c4';
  const STALE = 'v7188a5f';   // the exact id that sat in lucid-web's lucid-build meta on 2026-12-14

  const clean = tree('clean', {
    'index.html': `<meta name="lucid-build" content="${CUR}">\n<meta name="build" content="${CUR}">\n`,
    'sw.js': `const C = "${CUR}";\n`,
    'version.json': `{"build":"${STALE}"}\n`,          // excluded: the stamp's own field is rewritten by the deploy
    'i18n/pack.js': `var b="${STALE}";\n`,             // excluded: a product's pack bundle
    'icon.png': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x76, 0x37, 0x31, 0x38, 0x38, 0x61, 0x35, 0x66]),
  });
  const staleMeta = tree('stale-meta', {
    'index.html': `<meta name="lucid-build" content="${STALE}">\n<meta name="build" content="${CUR}">\n`,
    'sw.js': `const C = "${CUR}";\n`,
  });
  const staleScript = tree('stale-script', {
    'index.html': `<meta name="build" content="${CUR}">\n`,
    'app.js': `// built ${STALE}\nvar build="${CUR}";\n`,
  });

  const ex = ['version.json', 'manifest-files.json', 'i18n/*.js', '_*'];
  const a = audit(clean, CUR, ex);
  ok(a.findings.length === 0, 'a tree whose carriers are current is clean', JSON.stringify(a.findings));
  ok(a.binary === 1, 'a binary file is skipped and counted, not read for ids', `binary=${a.binary}`);

  const b = audit(staleMeta, CUR, ex);
  ok(b.findings.length === 1 && b.findings[0].token === STALE && b.findings[0].file === 'index.html',
    'the v7188a5f meta beside a current build meta is a finding', JSON.stringify(b.findings));

  const c = audit(staleScript, CUR, ex);
  ok(c.findings.length === 1 && c.findings[0].file === 'app.js',
    'a stale id in a comment in a served script is a finding', JSON.stringify(c.findings));

  // The suite proves it tests the refusal: with the findings exit turned into 0, the stale cases must pass.
  const neutered = join(tmp, 'neutered.mjs');
  const src = readFileSync(fileURLToPath(import.meta.url), 'utf8');
  writeFileSync(neutered, src.replace('const CODE_FINDINGS = 1;', 'const CODE_FINDINGS = 0;'));
  const run = spawnSync(process.execPath, [neutered, '--audit-only', staleMeta, CUR], { encoding: 'utf8' });
  ok(run.status === 0, 'with the findings exit removed the stale tree passes, so the case tests the refusal',
    `exit ${run.status}: ${(run.stdout || '').trim().split('\n').pop()}`);

  rmSync(tmp, { recursive: true, force: true });
  console.log('');
  if (fail) { console.log(`FAIL self-test: ${fail} case(s) wrong`); process.exit(1); }
  console.log(`carrier-audit self-test: ${pass} cases, and the suite fails when the refusal it proves is taken out`);
  process.exit(0);
}

const argv = process.argv.slice(2);
/* A hook the self-test uses to run the audit alone, against a tree and an id, without products.json. */
if (argv[0] === '--audit-only') {
  const r = audit(argv[1], argv[2], ['version.json', 'manifest-files.json', 'i18n/*.js', '_*']);
  for (const f of r.findings) console.log(`STALE ${f.file}:${f.line} ${f.token}`);
  console.log(`${r.findings.length} finding(s) in ${r.files} served file(s)`);
  process.exit(r.findings.length ? CODE_FINDINGS : 0);
}
if (argv.includes('--selftest')) selfTest();

const spec = JSON.parse(readFileSync(join(ROOT, 'tools/release/products.json'), 'utf8'));
const only = argv.includes('--product') ? argv[argv.indexOf('--product') + 1] : '';
/* --tree product=dir hands this audit a tree the caller checked out, the same way tree-carries-its-id takes
 * one: a product whose tree lives in another repository is only covered if something fetches it. */
const treeArgs = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--tree' && argv[i + 1] && argv[i + 1].includes('=')) {
    const [prod, dir] = argv[i + 1].split('=');
    treeArgs[prod] = dir;
  }
}
const asJson = argv.includes('--json');

const results = [];
for (const [product, entry] of Object.entries(spec)) {
  if (!entry || typeof entry !== 'object') continue;
  if (only && product !== only) continue;
  const web = entry.web || {};
  const build = web.build || {};
  if (!build.content_addressed) continue;
  const given = treeArgs[product] ? (isAbsolute(treeArgs[product]) ? treeArgs[product] : join(ROOT, treeArgs[product])) : '';
  const dir = given || (web.dir ? join(ROOT, web.dir) : '');
  if (!dir || !existsSync(dir)) {
    results.push({ product, state: 'not-measured', why: `its served tree is ${(entry.owner || 'another repo')}${web.dir ? ' (' + web.dir + ' is not in this checkout)' : ''}, so no file here can be audited` });
    continue;
  }
  const d = derive(product, dir);
  if (d.err) { results.push({ product, state: 'not-measured', why: d.err }); continue; }
  const r = audit(dir, d.id, build.excluded || []);
  results.push({ product, state: r.findings.length ? 'stale' : 'clean', id: d.id, files: r.files, binary: r.binary, findings: r.findings });
}

if (asJson) { console.log(JSON.stringify({ results }, null, 2)); }
else {
  for (const r of results) {
    if (r.state === 'clean') console.log(`OK      ${r.product}: ${r.files} served file(s), every id is ${r.id}${r.binary ? ` (${r.binary} binary skipped)` : ''}`);
    else if (r.state === 'not-measured') console.log(`NOT MEASURED  ${r.product}: ${r.why}`);
    else {
      console.log(`STALE   ${r.product}: ${r.findings.length} carrier(s) name an id that is not ${r.id}`);
      for (const f of r.findings) console.log(`          ${f.file}:${f.line} ${f.token}`);
    }
  }
}
const stale = results.filter((r) => r.state === 'stale');
const measured = results.filter((r) => r.state !== 'not-measured');
const uncovered = results.filter((r) => r.state === 'not-measured').map((r) => r.product);
console.log('');
console.log(`carrier audit: ${results.length} product(s), ${measured.length} measured, ${stale.length} with a stale carrier, ${uncovered.length} not covered by this run`);
if (stale.length) {
  console.log('FAIL: a served file still names an id that is not the one its tree derives. Restamp the tree in the commit that moved it.');
  process.exit(CODE_FINDINGS);
}
/* A fleet-wide audit that silently covers four of six products is the disease it exists to cure, at a smaller
 * scale. An uncovered product is named and this exits 3 - the caller either hands the tree over with --tree
 * (the owning repository checked out, as build-id-invariant does for EON) or reads the red. */
if (uncovered.length) {
  console.log(`COULD-NOT-RUN: ${uncovered.length} content-addressed product(s) were not audited because their tree is not in this checkout: ${uncovered.join(', ')}.`);
  console.log('      Pass --tree <product>=<dir> with the owning repository checked out, or this run says nothing about them.');
  process.exit(3);
}
if (!measured.length) {
  console.log('COULD-NOT-RUN: no product tree in this checkout could be measured, so nothing was audited.');
  process.exit(3);
}
