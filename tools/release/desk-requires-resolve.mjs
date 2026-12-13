#!/usr/bin/env node
/* Every require in a desktop shell must resolve to a file that tree holds, and a shared module must be the
 * canonical one.
 *
 * Measured 2026-12-13: debabf273 wired one updater log into the shells that had none, added
 * `require('./updatelog.cjs')` to prism/desk-src/main.js:373, created tools/desktop/shell/updatelog.cjs -
 * and only two of the six shells ended up holding a copy. PRISM's release build failed at prepare with
 * "Cannot find module './updatelog.cjs'", build and publish skipped, so 1.0.124 could not ship. FORGE,
 * sentrix and cortex had the same require and the same hole, waiting for their next build to hit it.
 *
 * The commit that wires a require is the only place this is cheap to catch: it knows every shell it
 * touched, and nothing else does. So this reads the tree and answers two questions per relative require:
 * does the file exist here, and is it the same bytes as the canonical copy in tools/desktop/shell.
 *
 * Run: node tools/release/desk-requires-resolve.mjs [--root <dir>]
 *      node tools/release/desk-requires-resolve.mjs --self-test
 *
 * Exit 0 clean, 1 findings. No network, no build, no browser: it is a read of the tree.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : d; };
const ROOT = path.resolve(arg('root', process.cwd()));
const SHELL = path.join(ROOT, 'tools', 'desktop', 'shell');
const SKIP = new Set(['node_modules', 'dist', 'build', '.git', 'out', 'release', '__pycache__']);

const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

/* A desktop shell is any directory whose name ends in desk-src: lucid-desk-src, forge-desk-src,
 * prism/desk-src, cortex/desk-src. Naming the shape rather than listing six paths is what makes the next
 * product's shell covered the day it lands. */
function shells(dir = ROOT, found = []) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return found; }
  for (const e of entries) {
    if (!e.isDirectory() || SKIP.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (/desk-src$/.test(e.name)) { found.push(full); continue; }
    shells(full, found);
  }
  return found;
}

function sources(dir, out = []) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) { if (!SKIP.has(e.name)) sources(full, out); continue; }
    if (/\.(c|m)?js$/.test(e.name)) out.push(full);
  }
  return out;
}

/* Node's own resolution order for a relative specifier, minus the parts a shell cannot use: a directory
 * needs package.json main or index, and an extensionless name tries .js, .cjs, .mjs, .json. */
function resolves(from, spec) {
  const base = path.resolve(path.dirname(from), spec);
  const tries = [base, `${base}.js`, `${base}.cjs`, `${base}.mjs`, `${base}.json`,
    path.join(base, 'index.js'), path.join(base, 'index.cjs')];
  return tries.find((f) => { try { return fs.statSync(f).isFile(); } catch { return false; } }) || null;
}

function check(root) {
  const findings = [];
  const canonical = new Map();
  /* Read from the root being checked, not from the module-level one: the self-test grades a fixture tree,
   * and a canonical map built from the real repository made every fixture comparison pass for the wrong
   * reason. Measured on the first run of this self-test - "0 shared" was the tell. */
  const shellDir = path.join(root, 'tools', 'desktop', 'shell');
  /* One directory inside tools/desktop/shell used to empty this whole map: readFileSync threw on it, the
   * catch swallowed the rest of the loop, and the check then compared nothing while reporting clean. The
   * self-test never saw it because its fixture held only files. So: files only, and an empty map is a
   * finding rather than a silent pass. */
  try {
    for (const f of fs.readdirSync(shellDir)) {
      const full = path.join(shellDir, f);
      try { if (fs.statSync(full).isFile()) canonical.set(f, sha(full)); } catch { /* unreadable entry: skip it, do not lose the rest */ }
    }
  } catch { /* no canonical dir at all: every check below is about existence only */ }
  if (canonical.size === 0 && fs.existsSync(shellDir)) findings.push({ kind: 'CANNOT-COMPARE', text: `tools/desktop/shell exists and yielded no files, so no shared module could be compared` });
  const list = shells(root);
  if (!list.length) findings.push({ kind: 'NOTHING-TO-CHECK', text: `no *desk-src directory under ${root}, so this check looked at nothing` });
  let requires = 0, sharedCompared = 0;
  for (const shell of list) {
    for (const file of sources(shell)) {
      /* Comments are not code. The shared module's own header documents the line that requires it, and the
       * four copies carry that header - so a naive scan reported the documentation as four missing files.
       * Measured: the first run of this check on the real tree printed four MISSING lines, all of them
       * inside a comment, none of them a require the build would ever execute. */
      const text = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
      const lines = text.split('\n');
      lines.forEach((raw, i) => {
        const cut = raw.indexOf('//');
        const req = raw.indexOf('require(');
        const line = cut >= 0 && (req === -1 || cut < req) ? raw.slice(0, cut) : raw;
        for (const m of line.matchAll(/require\(\s*['"](\.[^'"]+)['"]\s*\)/g)) {
          requires++;
          const spec = m[1];
          const got = resolves(file, spec);
          const rel = path.relative(root, file);
          if (!got) {
            findings.push({ kind: 'MISSING', text: `${rel}:${i + 1} requires '${spec}' and nothing at ${path.relative(root, path.resolve(path.dirname(file), spec))} exists in this tree` });
            continue;
          }
          const name = path.basename(got);
          if (canonical.has(name)) {
            sharedCompared++;
            const mine = sha(got);
            if (mine !== canonical.get(name)) {
              findings.push({ kind: 'DRIFT', text: `${path.relative(root, got)} is a copy of the shared module tools/desktop/shell/${name} and its bytes differ (${mine.slice(0, 12)} here, ${canonical.get(name).slice(0, 12)} canonical)` });
            }
          }
        }
      });
    }
  }
  return { findings, shells: list.length, requires, sharedCompared };
}

if (args.includes('--self-test')) {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'desk-req-'));
  const mk = (rel, body) => { const f = path.join(T, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
  mk('tools/desktop/shell/shared.cjs', 'module.exports = 1;\n');
  mk('alpha-desk-src/main.js', "const s = require('./shared.cjs');\n");
  mk('alpha-desk-src/shared.cjs', 'module.exports = 1;\n');
  mk('beta/desk-src/main.js', "require('./shared.cjs');\n");
  mk('beta/desk-src/shared.cjs', 'module.exports = 1;\n');
  let bad = 0;
  const expect = (name, want, must) => {
    const r = check(T);
    const text = r.findings.map((f) => `${f.kind} ${f.text}`).join('\n');
    if ((r.findings.length > 0 ? 1 : 0) !== want) { console.error(`SELF-TEST FAIL: ${name} wanted exit ${want}, got findings: ${text || 'none'}`); bad++; return; }
    if (must && !text.includes(must)) { console.error(`SELF-TEST FAIL: ${name} did not name ${JSON.stringify(must)}: ${text}`); bad++; return; }
    console.log(`PASS self-test: ${name} (${r.shells} shell(s), ${r.requires} require(s), ${r.sharedCompared} shared)`);
  };
  expect('two shells whose shared copies match the canonical one', 0);
  mk('gamma-desk-src/main.js', "require('./updatelog.cjs');\n");
  expect('a require with no file behind it is a finding', 1, 'gamma-desk-src/main.js:1');
  fs.writeFileSync(path.join(T, 'gamma-desk-src/updatelog.cjs'), 'module.exports = 2;\n');
  mk('tools/desktop/shell/updatelog.cjs', 'module.exports = 1;\n');
  expect('a copy that drifted from the canonical shared module is a finding', 1, 'DRIFT');
  fs.writeFileSync(path.join(T, 'gamma-desk-src/updatelog.cjs'), 'module.exports = 1;\n');
  expect('and the same tree is clean once the bytes agree', 0);
  fs.rmSync(T, { recursive: true, force: true });
  if (bad) { console.error(`SELF-TEST FAIL: ${bad} case(s)`); process.exit(1); }
  console.log('selftest passed: 4 cases, no network, no build');
  process.exit(0);
}

const { findings, shells: n, requires, sharedCompared } = check(ROOT);
console.log(`desk requires: ${n} shell(s), ${requires} relative require(s), ${sharedCompared} of them naming a shared module in tools/desktop/shell`);
if (!findings.length) { console.log('every relative require in a desktop shell resolves inside its own tree, and every shared module is the canonical bytes'); process.exit(0); }
for (const f of findings) console.error(`${f.kind}: ${f.text}`);
console.error(`FAIL: ${findings.length} finding(s). A require that names a file the tree does not hold fails the build that needed it, not the commit that wrote it - which is why this reads the tree instead.`);
process.exit(1);
