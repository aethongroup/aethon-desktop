#!/usr/bin/env node
/* Does the tree commit a file its own build lists as GENERATED, and does the committed copy match a
 * fresh build?
 *
 * Measured 2026-12-22 on CORTEX: cortex/site-src/public/manifest-files.json was three hours older than
 * the tree it describes, because LUCID's 75260bf changed the shared generator to read the namespace out
 * of the app's loader and all 104 locale packs changed bytes at once. Same size, different content, only
 * hashes moved. The invariant caught it; this check would have caught it earlier and said the useful
 * thing - "the committed copy is not what this build produces" - instead of leaving a reader to work
 * out which side was wrong.
 *
 * The rule it enforces: a committed copy of a generated thing must be proven identical to its source,
 * or it must not be committed at all. A stale committed copy looks like a source, is never read by the
 * build, and is the thing a person reaches for when they want the truth.
 *
 * The comparison that does NOT work, and that this file exists to replace: comparing a manifest against
 * the committed files beside it. CORTEX's manifest describes what the build EMITS, and the committed
 * public/i18n/*.js are the previous build's output - so that comparison reports 104 mismatches for the
 * correct patch and for the broken one, which is a coin, not a check.
 */
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const spec = JSON.parse(fs.readFileSync('tools/release/generated-outputs.json', 'utf8'));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
/* Read the copy that is in the repository at this commit, from the working tree, and ask git whether
 * it is tracked at all. Reading HEAD instead would measure the last commit rather than the tree this
 * run was created for - and the point of the check is the tree. */
const tracked = (p) => {
  try { execFileSync('git', ['ls-files', '--error-unmatch', p], { stdio: 'pipe' }); return true; }
  catch { return false; }
};
const committed = (p) => {
  if (!tracked(p)) return null;
  try { return fs.readFileSync(p); } catch { return null; }
};

let failed = 0;
for (const product of spec.products) {
  const committedAny = product.generated.filter((f) => committed(path.join(product.dir, f)) !== null);
  if (!committedAny.length) {
    console.log(`generated ok: ${product.name} commits none of its ${product.generated.length} generated file(s), so there is nothing to drift`);
    continue;
  }
  const before = new Map(product.generated.map((f) => [f, committed(path.join(product.dir, f))]));
  try {
    execFileSync('bash', ['-lc', product.build], { cwd: product.dir, stdio: 'pipe', timeout: 300000 });
  } catch (e) {
    console.error(`COULD NOT RUN [generated]: ${product.name}'s build failed in ${product.dir}, so its committed outputs were not compared: ${(e.stderr || '').toString().split('\n').slice(-3).join(' ')}`);
    failed += 1;
    continue;
  }
  for (const f of product.generated) {
    const was = before.get(f);
    if (was === null) continue;                       // not committed: nothing to drift
    const full = path.join(product.dir, f);
    if (!fs.existsSync(full)) {
      console.error(`FAIL [generated]: ${product.name} commits ${f} and its build no longer produces it, so the committed copy is a file nothing generates`);
      failed += 1;
      continue;
    }
    const now = fs.readFileSync(full);
    if (sha(was) !== sha(now)) {
      console.error(`FAIL [generated]: ${product.name} commits ${f} and the committed copy is not what this build produces`);
      console.error(`        committed ${sha(was).slice(0, 16)} (${was.length} bytes), built ${sha(now).slice(0, 16)} (${now.length} bytes)`);
      failed += 1;
    }
  }
  // Leave the tree as it was found: this check measures, it does not publish.
  for (const f of product.generated) {
    const full = path.join(product.dir, f);
    const was = before.get(f);
    if (was === null) { try { fs.unlinkSync(full); } catch {} continue; }
    fs.writeFileSync(full, was);
  }
  if (!failed) console.log(`generated ok: ${product.name} commits ${committedAny.length} generated file(s) and every one is byte-identical to a fresh build`);
}
if (failed) { console.error(`FAIL [generated]: ${failed} committed output(s) do not match their generator`); process.exit(1); }
console.log('generated: every committed output matches a fresh build');
