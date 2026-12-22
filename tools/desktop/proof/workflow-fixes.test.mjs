#!/usr/bin/env node
// Fixes that live inside a file somebody may replace wholesale, held by a marker each.
//
// WHY. A fix in a workflow or a proof script is invisible to every test: nothing imports it, nothing
// calls it, and the only thing that notices it is gone is a run that goes red later - or, worse, a run
// that goes green because the check it carried was the check that vanished. On 2026-12-22 that
// happened for real: cd77c6f19, titled "lucid: the lift is measured against the box the CSS lays out
// against", added 555 lines to windows-self-update-proof.yml, which is a whole-file replacement of a
// workflow its title never mentions, and the exit-by-name fix landed 20 minutes earlier in 78e79774a
// went with the rest of the old file. The next run printed PASS and reported the job as a failure.
//
// So each fix below is a marker with the commit that introduced it and the reason it exists. This
// fails on the push that removes one, instead of three runs later when somebody reads a red that says
// "Process completed with exit code 1".
//
// Run: node tools/desktop/proof/workflow-fixes.test.mjs        (ROOT=<tree> to check another tree)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.ROOT || path.resolve(here, '../../..');

let failures = 0;
const ok = (name, cond, detail) => {
  if (cond) {
    console.log('ok   ' + name);
  } else {
    failures += 1;
    console.log('FAIL ' + name + (detail ? '\n       ' + detail : ''));
  }
};

const read = (rel) => {
  const p = path.join(root, rel);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
};

// 1. The success ending of the Windows self-update judgement exits by name.
//    Introduced 78e79774a, lost in cd77c6f19, re-landed 902bcb15d. A pwsh step that falls off the end
//    exits with $LASTEXITCODE, so a step that printed PASS handed GitHub exit 1 (runs 51183985244 and
//    51190716343).
{
  const rel = '.github/workflows/windows-self-update-proof.yml';
  const s = read(rel);
  const passLine = 'PASS: a person pressed Update now on a one-click install and the app came back on';
  const at = s ? s.indexOf(passLine) : -1;
  const tail = at >= 0 ? s.slice(at, at + 1200) : '';
  ok(rel + ' - the PASS ending still exits 0 by name (78e79774a, re-landed 902bcb15d)',
    at >= 0 && /^\s*exit 0\s*$/m.test(tail),
    at < 0
      ? 'the PASS line itself is gone: the step that judges the update no longer prints its verdict'
      : 'the PASS line is there but no "exit 0" follows it: the step will exit with the last native command\'s status');
}

// 2. The a11y row re-reads the document before every query.
//    Introduced 18ef45ba9. A CDP node id belongs to the document that issued it, and a desktop app
//    navigates from its splash to the app after the first DOM.getDocument (run 51190716343 waited 150 s
//    on a document that had stopped existing).
{
  const rel = 'tools/desktop/proof/dialog-a11y.ps1';
  const s = read(rel);
  const marker = 'THE DOCUMENT IS RE-READ EVERY TIME ROUND';
  const reads = s ? (s.match(/DOM\.getDocument/g) || []).length : 0;
  ok(rel + ' - the wait re-reads the document each round (18ef45ba9)',
    !!s && s.includes(marker) && reads >= 2,
    !s ? 'file is gone' : 'marker ' + (s.includes(marker) ? 'present' : 'MISSING') + ', DOM.getDocument appears ' + reads + ' time(s)');
}

// 3. A download host that answered 429 is could-not-measure, not a kit that changed.
//    Introduced aacc127a6. Run 51190842023 hashed 53 KB of the worker's own error page and reported it
//    as "the kit is <sha>, this workflow pins <sha>" - a hash mismatch about a download that never ran.
{
  const rel = '.github/workflows/ident-desktop-release.yml';
  const s = read(rel);
  const marker = 'COULD-NOT-MEASURE: the setup kit was not fetched';
  const at = s ? s.indexOf(marker) : -1;
  const tail = at >= 0 ? s.slice(at, at + 900) : '';
  ok(rel + ' - a refused kit fetch is could-not-measure (aacc127a6)',
    at >= 0 && /exit 3/.test(tail),
    at < 0
      ? 'the COULD-NOT-MEASURE branch is gone: a 429 will be reported as a kit that changed'
      : 'the branch is there but does not exit 3');
}

if (failures) {
  console.log('\n' + failures + ' fix(es) are gone from the tree. Each line above names the commit that put it there and why it exists; restore it rather than deleting the check.');
  process.exit(1);
}
console.log('\nevery recorded fix is still in the tree');
