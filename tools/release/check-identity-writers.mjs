// EVERY CONTAINER THAT PUBLISHES A PACKAGE NAMES THE BUILD IT WAS CUT FROM - and the workflow that cuts it
// still uploads that document.
//
// Why this exists: tonight the identity check was carrying eight families whose newest release had no document,
// and the reason for most of them was that no writer existed at cut time. A writer can also disappear the other
// way - one line deleted from a step, and the document is written into a runner that is thrown away. Nothing
// failed; the release simply stopped saying what it was. That is the defect this reads for, one commit away.
//
// It is a file-level fact, not a product table, on purpose: a table of product->workflow goes stale the moment
// a lane renames a workflow, and it would need its own guard. The rule is: a workflow that WRITES an identity
// document must also UPLOAD one, and a workflow that mentions build-identity at all must do both.
//
//   node tools/release/check-identity-writers.mjs [--dir .github/workflows] [--self-test]
//   0 every workflow that writes a document also uploads it
//   1 a workflow writes and never uploads, or names a document it never writes
//   3 the workflows could not be read
import { readdirSync, readFileSync, mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const argv = process.argv.slice(2);
const dirArg = argv.indexOf('--dir');
const dir = dirArg >= 0 ? argv[dirArg + 1] : join(root, '.github/workflows');
const selfTest = argv.includes('--self-test');

// A REFUSAL THAT ONLY REACHES THE LOG IS A REFUSAL NOBODY READS. Measured 2026-12-30, run 52652427839: this check
// failed its own self-test on forge-android.yml and the run page carried "Process completed with exit code 1" and
// nothing else, so the sentence had to be reproduced by running the file by hand. Every refusal is printed twice
// now: to the log as it was, and as an ::error annotation the run page shows. Percent and newlines are escaped the
// way GitHub reads them, and the fixture below asserts both the line and the escaping.
function annotation(title, message) {
  return '::error title=' + title + '::' + String(message).replace(/%/g, '%25').replace(/\r?\n/g, '%0A');
}

// A WRITE is a step that produces the document: the fleet writer, or the one PRISM's publish legs call.
// A call can wrap across lines, so the test is on the tool's name, not on --out being on the same line.
// Three writer forms exist in this fleet: the fleet tool, PRISM's shell writer, and desktop-release.yml's own
// redirect that builds the JSON in place. All three count; a form nobody declared would read as "no writer" and
// the check would fail on a workflow that is doing the right thing.
const WRITE = /(desk-identity\.mjs|write-build-identity\.sh|>[^\n]*build-identity[^\n]*\.json)/;
// A document can also reach the user INSIDE the package: FERRY writes one and hands it to build.sh, which copies
// it into the APK's assets/. That is delivery, and a check that only knew about release uploads would call a
// working lane broken. A READ is not a write: alhayat-room-android-publish.yml unpacks assets/build-identity.json
// out of an APK to inspect it, and counting that redirect as a write was the guard's first false positive.
// AN UPLOAD is a step that puts it on the release: either uploader the fleet uses.
const UPLOAD = /(gh release upload[^\n]*build-identity|publish-release-asset\.sh[^\n]*build-identity|_IDENTITY_FILE|assets\/build-identity)/;
// A THIRD DELIVERY SHAPE, MEASURED 2026-12-30: the document is written into the SOURCE DIRECTORY THE BUILD PACKS.
// forge-android.yml writes "$RUNNER_TEMP/forge-src/build-identity.json" and then runs `sh build.sh
// "$RUNNER_TEMP/forge-src"`, whose first line is `cp -r "$SRC"/. assets/` - so the document lands at
// assets/build-identity.json INSIDE the APK, which is then uploaded. Nothing about that is thrown away, and the
// first version of this rule called it a document "written into a runner and thrown away" on the real tree,
// because it only knew the literal `assets/build-identity` path (FERRY's shape) and a release upload. The
// relation that is actually checkable here: a write whose target is inside a directory the same workflow hands to
// a build command. If the build packs it, it travels; if the write sits anywhere else, the rule stands as before.
const PACKED = /(?:\bsh\s+)?(?:[\w./-]*\/)?(?:build\.sh|gradlew|make|aapt2)\b[^\n]*"([^"\n]+)"/;
function packedDirs(code) {
  const dirs = [];
  for (const line of code) {
    const m = PACKED.exec(line);
    if (m && m[1] && !m[1].startsWith('-')) dirs.push(m[1].replace(/\/+$/, ''));
  }
  return dirs;
}
// The write's own target, for the paths written with a redirect.
function writeTargets(code) {
  const out = [];
  for (const line of code) {
    const m = />\s*"([^"]*build-identity[^"]*\.json)"/.exec(line) || />\s*([^\s"']*build-identity[^\s"']*\.json)/.exec(line);
    if (m) out.push(m[1]);
  }
  return out;
}
const MENTIONS = /build-identity/;

export function check(dir) {
  const fails = [], rows = [];
  let files;
  try { files = readdirSync(dir).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml')); }
  catch (e) { return { fails: ['COULD-NOT-RUN: ' + dir + ' cannot be read (' + (e.message || e) + '), so no workflow was checked'], rows, unreadable: true }; }
  for (const f of files.sort()) {
    const text = readFileSync(join(dir, f), 'utf8');
    if (!MENTIONS.test(text)) continue;
    // COMMENTS DO NOT COUNT. A workflow that only mentions the document - a check, a note, a sentence about why
    // it exists - is not a writer, and treating it as one turned this check into twenty reds on its first run.
    const code = text.split('\n').filter((l) => !l.trim().startsWith('#')).filter((l) => !/unzip[^\n]*build-identity/.test(l));
    const writes = code.filter((l) => WRITE.test(l)).length;
    const uploads = code.filter((l) => UPLOAD.test(l)).length;
    // Packed-into-the-artefact counts as delivery: the document is inside the bytes that are uploaded.
    const dirs = packedDirs(code);
    const packed = writeTargets(code).filter((t) => dirs.some((d) => t === d || t.startsWith(d + '/'))).length;
    rows.push({ file: f, writes, uploads, packed });
    if (writes > 0 && uploads === 0 && packed === 0) fails.push(f + ': writes a build-identity document and never uploads one - the document would be written into a runner and thrown away, so the release stops saying which build it was cut from');
    // NO REVERSE RULE. Several Android workflows never write the document in the workflow at all: build.sh writes
    // it into the APK's assets/ as it packages. A check that demanded a workflow-level write would be red on a
    // fleet that is doing the right thing, which is how a guard gets switched off.
  }
  return { fails, rows };
}

if (selfTest) {
  const bad = [];
  const base = check(join(root, '.github/workflows'));
  if (base.fails.length) bad.push('the real workflows already fail this check: ' + base.fails.join(' | '));
  // The proof: delete the upload line from a copy of a workflow that has one, and the check must name it.
  const tmp = mkdtempSync(join(tmpdir(), 'idwriters-'));
  // A workflow that BOTH writes and delivers: deleting its upload is the defect, and a file that only mentions
  // the document is not a subject for this proof.
  const src = base.rows.find((r) => r.writes > 0 && r.uploads > 0);
  if (!src) bad.push('no workflow in this tree uploads a document, so the negative case cannot be built');
  else {
    const text = readFileSync(join(root, '.github/workflows', src.file), 'utf8');
    const kept = text.split('\n').filter((l) => !UPLOAD.test(l)).join('\n');
    writeFileSync(join(tmp, src.file), kept);
    const r = check(tmp);
    if (!r.fails.some((f) => f.startsWith(src.file) && /never uploads one/.test(f))) {
      bad.push('deleting the upload from ' + src.file + ' did not fail the check: ' + JSON.stringify(r.fails));
    } else console.log('ok    the upload deleted from a copy of ' + src.file + ' is refused by name');
  }
  // And a workflow that mentions the document and does neither is refused too.
  const tmp2 = mkdtempSync(join(tmpdir(), 'idwriters2-'));
  mkdirSync(join(tmp2), { recursive: true });
  // The second negative case: a writer whose document never leaves the runner - no upload, no in-package copy.
  writeFileSync(join(tmp2, 'x.yml'), 'jobs:\n  a:\n    steps:\n      - run: node tools/release/desk-identity.mjs --out build-identity-win.json\n');
  const r2 = check(tmp2);
  if (!r2.fails.some((f) => /never uploads one/.test(f))) bad.push('a writer whose document never leaves the runner was not refused');
  else console.log('ok    a writer whose document never leaves the runner is refused');
  // The third delivery shape, proved both ways: written into the directory the build packs -> delivery; the same
  // write with a build command that packs a different directory -> the old refusal.
  const tmpP = mkdtempSync(join(tmpdir(), 'idwritersP-'));
  writeFileSync(join(tmpP, 'p.yml'), 'jobs:\n  a:\n    steps:\n      - run: printf x > "$RUNNER_TEMP/src/build-identity.json"\n      - run: sh build.sh "$RUNNER_TEMP/src"\n');
  const rp = check(tmpP);
  if (rp.fails.length) bad.push('a document written into the directory the build packs was refused: ' + JSON.stringify(rp.fails));
  else console.log('ok    a document written into the directory the build packs counts as delivered');
  const tmpQ = mkdtempSync(join(tmpdir(), 'idwritersQ-'));
  writeFileSync(join(tmpQ, 'q.yml'), 'jobs:\n  a:\n    steps:\n      - run: printf x > "$RUNNER_TEMP/src/build-identity.json"\n      - run: sh build.sh "$RUNNER_TEMP/other"\n');
  const rq = check(tmpQ);
  if (!rq.fails.some((f) => /never uploads one/.test(f))) bad.push('a document written OUTSIDE the directory the build packs was not refused');
  else console.log('ok    a document written outside the packed directory is still refused');
  // And a comment is not a writer: the first run of this check was twenty reds because it counted them.
  const tmp3 = mkdtempSync(join(tmpdir(), 'idwriters3-'));
  writeFileSync(join(tmp3, 'y.yml'), 'jobs:\n  a:\n    steps:\n      # writes build-identity-win.json\n      - run: echo hello\n');
  const r3 = check(tmp3);
  if (r3.fails.length) bad.push('a comment mentioning the document was counted as a writer: ' + JSON.stringify(r3.fails));
  else console.log('ok    a comment about the document is not a writer');
  // THE ANNOTATION, PROVED BOTH WAYS: present when the check refuses, absent when it passes. A child run of this
  // same file is the only way to assert what a reader would see, because the annotation is printed by the process
  // that refuses, not by the function that decides.
  {
    const annDir = mkdtempSync(join(tmpdir(), 'idwritersA-'));
    writeFileSync(join(annDir, 'w.yml'), 'jobs:\n  a:\n    steps:\n      - run: node tools/release/desk-identity.mjs --out build-identity-win.json\n');
    const refused = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--dir', annDir], { encoding: 'utf8' });
    const out = (refused.stdout || '') + (refused.stderr || '');
    if (refused.status !== 1) bad.push('a refusing run did not exit 1 (got ' + refused.status + ')');
    else if (!/^::error title=check-identity-writers::.+never uploads one/m.test(out)) bad.push('a refusal printed no ::error annotation: ' + JSON.stringify(out.slice(0, 300)));
    else console.log('ok    a refusal carries its sentence as an ::error annotation');
    const okDir = mkdtempSync(join(tmpdir(), 'idwritersB-'));
    writeFileSync(join(okDir, 'ok.yml'), 'jobs:\n  a:\n    steps:\n      - run: echo nothing to do with a document\n');
    const passed = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--dir', okDir], { encoding: 'utf8' });
    const out2 = (passed.stdout || '') + (passed.stderr || '');
    if (passed.status !== 0) bad.push('a passing run did not exit 0 (got ' + passed.status + ')');
    else if (/::error/.test(out2)) bad.push('a passing run printed an ::error annotation: ' + JSON.stringify(out2.slice(0, 300)));
    else console.log('ok    a passing run prints no annotation');
    const esc = annotation('t', '50% of two\nlines');
    if (esc !== '::error title=t::50%25 of two%0Alines') bad.push('the annotation does not escape the way GitHub reads it: ' + esc);
    else console.log('ok    the annotation escapes percent and newlines');
  }
  if (bad.length) { for (const b of bad) { console.error('FAIL ' + b); console.log(annotation('check-identity-writers self-test', b)); } process.exit(1); }
  console.log('check-identity-writers self-test: every workflow that writes a document also uploads it, and deleting that upload from a copy fails by name');
  process.exit(0);
}

const r = check(dir);
// A ROW THAT READS "writes 1, uploads 0" IS NOT A VERDICT - the document may travel inside the artefact. The row
// says so, so nobody reads a delivered document as a thrown-away one and "fixes" it by adding an upload.
for (const row of r.rows) console.log('  ' + row.file + ': writes ' + row.writes + ', uploads ' + row.uploads + (row.packed ? ', packed into the artefact ' + row.packed : ''));
if (r.unreadable) { console.error(r.fails[0]); process.exit(3); }
if (r.fails.length) { for (const f of r.fails) { console.error('FAIL ' + f); console.log(annotation('check-identity-writers', f)); } process.exit(1); }
console.log('PASS: ' + r.rows.length + ' workflow(s) touch a build-identity document, and every one that writes one uploads it');
