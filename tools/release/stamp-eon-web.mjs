#!/usr/bin/env node
/* EON's web build id is the tree, not a number somebody types.
 *
 * What was wrong: eon-web/version.json carried "build": "0.90" and sw.js carried
 * var CACHE = 'eon-0.90-36611659'. The cache name is what drops a stale entry in activate(), so cache
 * invalidation depended on a person remembering to change 0.91 - the exact defect the rest of the fleet
 * removed when it made the build id a hash of the tree. EON was the last product still shipping a
 * hand-typed build number, and it agreed with itself while being wrong: the page, version.json and the
 * worker all said 0.91 because someone typed 0.91 in three places.
 *
 * What this does: derives the id with tools/release/build-id.py - the same derivation every other product
 * uses, which blanks the id-bearing fields before hashing and leaves version.json aside, so an id cannot
 * hash itself - and writes it into the three carriers that have to name it: the page's
 * <meta name="build">, version.json's build, and the service worker's cache name. The cache name becomes
 * eon-<id>: a tree whose bytes moved gets a different cache name, so a new tree cannot serve an old entry.
 *
 *   node tools/release/stamp-eon-web.mjs [--tree eon-web]        stamp in place, print the id
 *   node tools/release/stamp-eon-web.mjs --check                 every carrier already names the derivation
 *   node tools/release/stamp-eon-web.mjs --selftest              the two rules, on a copy of the tree
 *
 * Exit: 0 stamped (or --check agrees), 1 --check disagrees, 2 nothing was measured, 3 could not run.
 * A read that produced nothing is never a pass: every carrier is read back after writing and compared.
 */
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..');
const argv = process.argv.slice(2);
const opt = (name, def = null) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : def; };
/* eon-android-src/www, because that is the tree aethon-eon.pages.dev serves: on 12 Dec the live eon.css
   was byte-identical to that tree's and eon-web still lacked the two-looks feature the host has. eon-web
   is a reconstruction that stopped being the served tree; stamping it changed nothing a person sees. */
const tree = opt('--tree', join(repo, 'eon-android-src', 'www'));

const CARRIERS = {
  page: { file: 'index.html', read: (t) => { const m = t.match(/<meta\s+name="build"\s+content="([^"]*)"/); return m ? m[1] : null; },
    // The closing > belongs to the tag, not to this replacement: writing it here appended a second one on
    // every stamp, so each run changed the page's bytes and the derived id with it. The stamp-twice case in
    // --selftest is what caught it.
    write: (t, id) => t.replace(/<meta\s+name="build"\s+content="[^"]*"/, `<meta name="build" content="${id}"`) },
  sw: { file: 'sw.js', read: (t) => { const m = t.match(/(?:var|let|const)\s+C(?:ACHE)?\s*=\s*['"]eon-([^'"]+)['"]/); return m ? m[1] : null; },
    write: (t, id) => t.replace(/((?:var|let|const)\s+C(?:ACHE)?\s*=\s*['"])eon-[^'"]*(['"])/, `$1eon-${id}$2`) },
  version: { file: 'version.json', read: (t) => { try { return JSON.parse(t).build ?? null; } catch { return null; } },
    write: (t, id) => {
      const d = JSON.parse(t);
      d.build = id;
      d.cache = `eon-${id}`;
      return JSON.stringify(d, null, 2) + '\n';
    } },
};

/* The derivation is not re-implemented here. build-id.py owns it, with the definition number that makes
   two ids comparable, and a second implementation would be a second definition. */
function derive(dir) {
  const out = execFileSync('python3', [join(repo, 'tools', 'release', 'build-id.py'), 'eon', '--from-tree', dir], { encoding: 'utf8' }).trim();
  if (!/^v[0-9a-z]+$/.test(out)) throw new Error(`the derivation answered "${out}", which is not an id - an unmeasured build and a build id must not look the same`);
  return out;
}

function stamp(dir, { check = false } = {}) {
  const id = derive(dir);
  const rows = [];
  for (const [name, c] of Object.entries(CARRIERS)) {
    const at = join(dir, c.file);
    const text = readFileSync(at, 'utf8');
    const before = c.read(text);
    if (before === null) throw new Error(`${c.file} carries no field this tool can write, so the id would be written nowhere`);
    if (before !== id) {
      rows.push({ name, file: c.file, before, after: id, changed: true });
      if (!check) writeFileSync(at, c.write(text, id));
    } else rows.push({ name, file: c.file, before, after: id, changed: false });
  }
  if (!check) {
    // Read every carrier back: a write that did not land is a stamp that says it did.
    for (const [, c] of Object.entries(CARRIERS)) {
      const got = c.read(readFileSync(join(dir, c.file), 'utf8'));
      if (got !== id) throw new Error(`${c.file} still reads "${got}" after being stamped "${id}"`);
    }
  }
  return { id, rows };
}

function selftest() {
  const work = mkdtempSync(join(tmpdir(), 'eon-stamp-'));
  const copy = join(work, 'www');
  mkdirSync(copy, { recursive: true });
  const wanted = ['index.html', 'sw.js', 'version.json', 'eon.js', 'eon.css'];
  for (const f of wanted) writeFileSync(join(copy, f), readFileSync(join(tree, f)));
  let bad = 0;
  const say = (ok, label, detail) => { console.log((ok ? 'PASS: ' : 'FAIL: ') + label + (detail ? ' :: ' + detail : '')); if (!ok) bad++; };

  // Rule one: the same tree stamps to the same id twice. A newly added stamp field that feeds the hash
  // would make the second stamp differ from the first, and this is the case that says so.
  const first = stamp(copy);
  const second = stamp(copy);
  say(first.id === second.id, 'the same tree stamped twice gives one id', `${first.id} then ${second.id}`);

  // Rule two: one byte of served content moves the id.
  const js = join(copy, 'eon.js');
  writeFileSync(js, readFileSync(js, 'utf8') + '\n// one byte of served content\n');
  const third = stamp(copy);
  say(third.id !== first.id, 'one byte changed in a served file changes the id', `${first.id} then ${third.id}`);

  // And the carriers agree afterwards, which is what the fleet check reads.
  const agree = Object.entries(CARRIERS).every(([, c]) => c.read(readFileSync(join(copy, c.file), 'utf8')) === third.id);
  say(agree, 'all three carriers name the id after stamping', third.id);

  // A check on an unstamped tree must fail, or --check is a step that cannot say no.
  writeFileSync(join(copy, 'version.json'), JSON.stringify({ product: 'eon', version: '1.12.20', build: '0.90', cache: 'eon-0.90-36611159' }, null, 2));
  const checked = (() => { try { const r = stamp(copy, { check: true }); return r.rows.every((x) => !x.changed); } catch { return false; } })();
  say(checked === false, '--check refuses a tree whose carriers disagree with the derivation');

  rmSync(work, { recursive: true, force: true });
  console.log(bad ? `selftest: ${bad} wrong` : 'selftest: four cases, both rules and both directions');
  process.exit(bad ? 1 : 0);
}

if (argv.includes('--selftest')) selftest();

try {
  const check = argv.includes('--check');
  const r = stamp(tree, { check });
  for (const row of r.rows) {
    console.log(`${check ? (row.changed ? 'FAIL' : 'ok  ') : (row.changed ? 'wrote' : 'same ')} ${row.file}: ${row.before} -> ${row.after}`);
  }
  console.log(`${check ? 'derived' : 'stamped'} id: ${r.id}`);
  if (check && r.rows.some((x) => x.changed)) process.exit(1);
} catch (e) {
  console.error('stamp-eon-web: ' + String((e && e.message) || e));
  process.exit(3);
}
