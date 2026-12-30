#!/usr/bin/env node
// NO ARTIFACT OF OURS SITS ON THE PLATFORM DEFAULT OF 90 DAYS IN A PUBLIC REPOSITORY.
//
// Measured 2026-12-29: 500 upload-artifact steps in this tree, 434 carrying retention-days and 66 not - and a step without it keeps
// its artifact for the platform default, 90 days, in a repository anyone with read access can download from. Some of those 66 are
// photographs of unreleased products. A week covers any release investigation; anything that needs longer says so on the artifact,
// which is exactly what an explicit retention-days is.
//
// This exists because a convention that lives only in a sweep is a convention that creeps back: the sweep fixed today's 66, and the
// next workflow somebody writes would be 67. So the rule is a check, and it reads workflow files, which is cheap.
//
// WHAT THIS CANNOT SEE, said here so nobody believes the number is enforced: a declared value ABOVE the
// repository's maximum retention is silently clamped by the platform. Measured 2026-12-29 in run 52591063842,
// where stash-android-emu declared 7 and GitHub answered "Using 3 instead" - the step declared a week and the
// artifact lived three days. A tree cannot know the repository's maximum, so this check verifies that a value
// is DECLARED, not that it is honoured. If the maximum is raised, the declaration is where it shows.
//
// THE MAXIMUM IS 3, MEASURED 2026-12-30 IN RUN 52846540160. That run's nur-android job printed the platform's
// sentence twice - "Retention days cannot be greater than the maximum allowed retention set within the
// repository. Using 3 instead" - against declarations of 7 and 14 in the same file. So a declaration above 3
// is a claim the platform reduces without failing anything, and the evidence a step exists to carry dies in
// three days whatever the file says. nur-android.yml was cut to 3 the same night. The rest of the tree is not:
// 205 declarations say 7, 127 say 14, 3 say 30 and 2 say 90, across files this lane does not own - the number
// is written here so the next sweep starts from a count rather than from a hunch. If the maximum is raised,
// this paragraph is what has to change, and the declarations follow it.
//
// Usage: node tools/ci/check-artifact-retention.mjs [file...]   (default: every workflow)
// Exit: 0 every upload-artifact step declares retention-days; 1 at least one does not, named; 2 nothing could be read.
import { readFileSync, readdirSync } from 'node:fs';

const args = process.argv.slice(2);
const files = args.length ? args : readdirSync('.github/workflows')
  .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))
  .map((f) => `.github/workflows/${f}`)
  .sort();

let missing = 0;
let seen = 0;

for (const file of files) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { console.error(`COULD-NOT-RUN: ${file} could not be read`); process.exit(2); }
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    if (!/uses:\s*actions\/upload-artifact/.test(lines[i])) continue;
    seen += 1;
    const base = lines[i].length - lines[i].trimStart().length;
    let j = i + 1;
    let withLine = -1;
    while (j < lines.length) {
      const l = lines[j];
      if (!l.trim()) { j += 1; continue; }
      const ind = l.length - l.trimStart().length;
      if (l.trim() === 'with:' || (l.trim().startsWith('with:') && l.trim() !== 'with:')) { withLine = j; break; }
      // A STEP'S OTHER KEYS SIT AT THE SAME INDENT AS uses: - `if: always()` between `uses:` and `with:` is ordinary - so the scan
      // continues past them and stops only at the next step or at something shallower. Measured on prism-offline-test.yml, whose
      // with: is two lines below its uses: because of an if:.
      if (ind < base) break;
      if (l.trimStart().startsWith('- ')) break;
      j += 1;
    }
    if (withLine === -1) {
      console.log(`MISSING ${file}:${i + 1} - an upload-artifact step with no with: block at all, so no retention-days`);
      missing += 1;
      continue;
    }
    // A FLOW-STYLE with: IS STILL A with:. prism-offline-test.yml writes `with: { name: ..., path: ..., retention-days: 14 }` on one
    // line, and a checker that only understands the block form would report it as missing - a false red, which teaches people the
    // check is wrong. Measured 2026-12-29 on the first run of this file.
    if (lines[withLine].trim().startsWith('with:') && lines[withLine].trim() !== 'with:') {
      if (/retention-days\s*:/.test(lines[withLine])) continue;
      console.log(`MISSING ${file}:${withLine + 1} - a flow-style with: block that declares no retention-days`);
      missing += 1;
      continue;
    }
    const wbase = lines[withLine].length - lines[withLine].trimStart().length;
    let k = withLine + 1;
    let has = false;
    while (k < lines.length) {
      const l = lines[k];
      if (!l.trim()) { k += 1; continue; }
      if (l.length - l.trimStart().length <= wbase) break;
      if (/^\s*retention-days\s*:/.test(l)) { has = true; break; }
      k += 1;
    }
    if (!has) {
      const name = (lines.slice(withLine, k).join(' ').match(/name:\s*(\S+)/) || [, '<unnamed>'])[1];
      console.log(`MISSING ${file}:${withLine + 1} - "${name}" declares no retention-days, so it keeps its artifact for the platform default of 90 days in a public repository`);
      missing += 1;
    }
  }
}

if (seen === 0) { console.error('COULD-NOT-RUN: no upload-artifact step was found in any workflow, which cannot be right'); process.exit(2); }
if (missing) { console.log(`\n${missing} upload-artifact step(s) on the 90-day default; every one needs retention-days (a week unless the artifact says why it needs longer)`); process.exit(1); }
console.log(`every one of the ${seen} upload-artifact step(s) declares retention-days`);
