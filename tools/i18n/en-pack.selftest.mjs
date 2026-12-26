/* en-pack: two rules that failed silently in the tree, so they get fixtures here.

   1. A pack directory of .js packs is read, and its English pack is written in the same shape. Before this,
      EON's 97 packs were read as "0 of 0" and the tool refused - correctly, and for a year of reports it was
      the only thing that stopped a count of EON's cells.
   2. A directory with no packs still refuses. A run that read nothing has not answered. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const tool = path.join(here, 'en-pack.mjs');
const run = (...args) => spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8' });
let failed = 0;
const check = (name, ok, detail) => { if (!ok) { failed += 1; console.log(`FAIL ${name}: ${detail}`); } else console.log(`ok   ${name}`); };
/* READ, OR STOP. This selftest's evidence is the pack the tool just wrote, so the read is the check: if the
   file is not there the run ends naming it, rather than defaulting to an empty string and passing on nothing. */
const readOrFail = (p) => {
  try { return fs.readFileSync(p, 'utf8'); }
  catch (e) { console.log(`FAIL the pack was not read: ${p} - ${e.code || e.message}`); process.exit(1); }
};

/* 1. a .js pack directory is read, and gets a .js English pack */
const jsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'en-pack-js-'));
fs.writeFileSync(path.join(jsDir, 'de.js'),
  'window.EONTR=window.EONTR||{};window.EONTR["de"]={"Cancel":"Abbrechen","Language":"Sprache"};\n');
const first = run('--packs', jsDir, '--write');
const enPath = path.join(jsDir, 'en.js');
check('a .js pack is read, not counted as zero', /read 1 of 1 pack\(s\)/.test(first.stdout), first.stdout.trim() || first.stderr.trim());
const enText = readOrFail(enPath);
check('the English pack takes the shape of its neighbours', /^window\.EONTR=window\.EONTR\|\|\{\};window\.EONTR\["en"\]=\{/.test(enText),
  enText.slice(0, 60));
check('the pack it wrote is not counted as an input on the next run', !/read 2 of 2/.test(run('--packs', jsDir).stdout), 'en.js was read back as a locale');

/* 2. nothing to read still refuses, and says so in its own words */
const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'en-pack-empty-'));
const second = run('--packs', emptyDir);
check('an empty directory exits 3', second.status === 3, `exit ${second.status}`);
/* the refusal goes to stderr; both streams are read, because a fixture that checks one stream is the fixture
   that passes while the sentence a person reads has gone missing */
check('the refusal says it read nothing', /read 0 of 0 pack\(s\)/.test(second.stdout + second.stderr),
  (second.stdout + second.stderr).trim() || 'it said nothing at all');

for (const d of [jsDir, emptyDir]) fs.rmSync(d, { recursive: true, force: true });
console.log(failed ? `en-pack selftest: ${failed} check(s) failed` : 'en-pack selftest: all checks passed');
process.exit(failed ? 1 : 0);
