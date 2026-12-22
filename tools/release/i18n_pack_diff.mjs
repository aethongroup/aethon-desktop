// i18n_pack_diff.mjs - guard: a pack diff contains only values.
// Packs are sometimes one line of JSON, so a line diff proves nothing. The check is exact instead:
// the new file must be the old file with some values replaced and some keys appended at the end,
// byte for byte. Any other difference - a reformat, a key renamed or removed, a reorder, a comment -
// fails, because it means something other than a value moved.
import { execSync } from 'child_process';
import fs from 'fs';
import { whyFailed } from '../ci/child-failure.mjs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pair = (k, v) => JSON.stringify(k) + ': ' + JSON.stringify(v);

export function check(oldTxt, newTxt) {
  const problems = [];
  let oldObj, newObj;
  try { oldObj = JSON.parse(oldTxt); newObj = JSON.parse(newTxt); } catch (e) { return { problems: ['one of the two is not valid JSON: ' + e.message.slice(0, 60)], changed: 0, added: 0 }; }
  const kOld = Object.keys(oldObj);
  const kNew = Object.keys(newObj);
  for (let i = 0; i < kOld.length; i++) {
    if (kNew[i] !== kOld[i]) { problems.push(`key order changed at position ${i}: ${kOld[i]} -> ${kNew[i]}`); return { problems, changed: 0, added: 0 }; }
  }
  const removed = kOld.filter((k) => !(k in newObj));
  if (removed.length) problems.push(`${removed.length} key(s) removed: ${removed.slice(0, 6).map((k) => JSON.stringify(k)).join(', ')}`);
  const added = kNew.slice(kOld.length);
  let changed = 0;
  /* rebuild: the old text with exactly these substitutions, and these keys appended, must equal the new text */
  let expected = oldTxt;
  for (const k of kOld) {
    if (oldObj[k] === newObj[k]) continue;
    changed++;
    const re = new RegExp('(' + esc(JSON.stringify(k)) + '\\s*:\\s*)' + esc(JSON.stringify(oldObj[k])));
    if (!re.test(expected)) { problems.push(`cannot find the old value of ${JSON.stringify(k)} in the old text`); continue; }
    expected = expected.replace(re, (_m, pre) => pre + JSON.stringify(newObj[k]));
  }
  if (added.length) {
    const at = expected.lastIndexOf('}');
    const ins = added.map((k) => pair(k, newObj[k])).join(', ');
    expected = expected.slice(0, at).replace(/\s*$/, '') + ', ' + ins + expected.slice(at);
  }
  if (expected !== newTxt) {
    let i = 0;
    while (i < expected.length && i < newTxt.length && expected[i] === newTxt[i]) i++;
    problems.push(`text differs from old-plus-values at character ${i}: expected ${JSON.stringify(expected.slice(i, i + 40))} got ${JSON.stringify(newTxt.slice(i, i + 40))}`);
  }
  return { problems, changed, added: added.length };
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  const base = '{\n "A": "a",\n "B": "b"\n}\n';
  const one = '{"A": "a", "B": "b"}\n';
  const ok = (name, oldT, newT, expectPass) => {
    const r = check(oldT, newT);
    const pass = r.problems.length === 0;
    const good = pass === expectPass;
    console.log(`${good ? 'ok  ' : 'FAIL'} ${name}: ${pass ? 'pass' : 'fail'} (${r.changed} changed, ${r.added} added)${r.problems.length ? ' - ' + r.problems[0] : ''}`);
    return good;
  };
  let all = true;
  all = ok('value changed (pretty)', base, '{\n "A": "a2",\n "B": "b"\n}\n', true) && all;
  all = ok('value changed (one line)', one, '{"A": "a2", "B": "b"}\n', true) && all;
  all = ok('key appended', one, '{"A": "a", "B": "b", "C": "c"}\n', true) && all;
  all = ok('key renamed', base, '{\n "A": "a",\n "BB": "b"\n}\n', false) && all;
  all = ok('key removed', base, '{\n "A": "a"\n}\n', false) && all;
  all = ok('reformatted only', base, '{\n   "A": "a",\n   "B": "b"\n}\n', false) && all;
  all = ok('reformatted one-line to pretty', one, '{\n "A": "a",\n "B": "b"\n}\n', false) && all;
  console.log(all ? 'VERDICT PASS [self-test]' : 'VERDICT FAIL [self-test]');
  process.exit(all ? 0 : 1);
}

/* The repository, not '/tmp/m15' - a working directory from the day this was written. Every path was read
   from there and every git call ran there, and the catch turned the resulting failure into "not in HEAD (new
   file) - nothing to compare", so a run outside that machine said that about every file it was given and then
   printed a pass. The verdict line at the bottom is the other half: with no file named it compared nothing and
   still said "every change is a value". */
const ROOT = process.cwd();
const named = process.argv.slice(2);
if (!named.length) {
  console.log('COULD-NOT-RUN [pack diff]: no file was named, so nothing was compared. A skip is not a pass.');
  process.exit(3);
}
let failed = 0, compared = 0, skipped = 0;
const isJson = (t) => { try { JSON.parse(t); return true; } catch (e) { return false; } };
for (const f of named) {
  let oldTxt;
  try {
    oldTxt = execSync(`git show HEAD:${f}`, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
  } catch (e) {
    const why = String((e && e.stderr) || (e && e.message) || '');
    /* "Not in HEAD" is a fact about the file; "git could not run here" is a fact about the reader. Only the
       first one is allowed to continue. */
    if (/does not exist in|exists on disk, but not in|unknown revision|invalid object name|path .* does not exist/i.test(why)) {
      console.log(`${f}: not in HEAD (new file) - nothing to compare`);
      continue;
    }
    /* whyFailed, not the first stderr line: a catch that handles a failed child has to name the exit
       status, and this one printed a trimmed string that said nothing about whether git refused the
       file or never ran. The lint at tools/ci/lint-child-failures.py names this file by line for it. */
    console.log(`COULD-NOT-RUN [pack diff]: git could not read ${f} from HEAD here: ${whyFailed(e, 1)}`);
    process.exit(3);
  }
  const newTxt = fs.readFileSync(`${ROOT}/${f}`, 'utf8');
  /* A file that is not a JSON pack is not a finding about the pack: naming a .mjs here used to read as "one of
     the two is not valid JSON" and a FAIL. It is the wrong file, and it is counted as not compared. */
  if (!isJson(oldTxt) || !isJson(newTxt)) { console.log(`${f}: not a JSON pack - nothing to compare`); skipped++; continue; }
  compared++;
  const { problems, changed, added } = check(oldTxt, newTxt);
  if (problems.length) { failed++; console.log(`${f}: FAIL`); for (const p of problems.slice(0, 6)) console.log('   ' + p); }
  else console.log(`${f}: OK, ${changed} value(s) changed, ${added} key(s) appended, nothing else moved`);
}
if (failed) { console.log(`VERDICT FAIL [pack diff]: ${failed} file(s) changed something other than values`); process.exit(1); }
if (!compared) { console.log(`COULD-NOT-RUN [pack diff]: none of the ${skipped} file(s) named is a JSON pack, so nothing was compared. A skip is not a pass.`); process.exit(3); }
console.log(`VERDICT PASS [pack diff]: every change in ${compared} pack(s) is a value` + (skipped ? `, ${skipped} file(s) not a pack` : ''));
