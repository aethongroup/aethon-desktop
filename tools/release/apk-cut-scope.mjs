#!/usr/bin/env node
// Does THIS push need a new Al-Hayat APK?
//
// YES WHEN THE PAGE CHANGES. The belief this file carried until 2026-12-28 was that "the app reads the live
// page, so a page-only change is already on the phone the moment the page deploys". That is false for this
// product, and it was measured by opening the published package rather than by reading the tree: the release
// asset AlHayat-Room-1.5.324.apk carries assets/app.html, 5,747,493 bytes, and the page the web served at that
// version appears inside it verbatim - workspace.js (103,171 bytes) and styles.css (275,542 bytes) are whole-file
// substrings of that app.html, 910/910 and 2650/2650 of their long lines present. The package's dex serves its
// own assets to the WebView from a loopback server; it never asks the host for the page. A page-only push
// therefore reached the web and no phone at all, which is what happened five times: page 1.5.316 and 1.5.317
// while the pointer stayed at 1.5.315, then 1.5.319, 1.5.320, 1.5.321 and 1.5.322 while it stayed at 1.5.318.
//
// So the shell is the Android source AND the page, because the page travels inside the package. Only the
// pointer file (apk.json) stays out: the cut writes it, and counting it would make every cut dispatch the next.
//
// USAGE
//   git diff --name-only <before> <sha> | node tools/release/apk-cut-scope.mjs
//   node tools/release/apk-cut-scope.mjs --self-test
//
// EXIT: 0 always when it answers (the answer is on stdout as cut=0|1 plus a sentence), 2 on bad input.
// The workflow reads `cut=` out of the output; everything else is the reason, printed so a skip is never silent.
import { execFileSync } from 'node:child_process';

// THE SHELL IS THE ANDROID SOURCE AND THE PAGE. alhayat-room/app is packaged into assets/app.html, so a change
// there is a change to what a phone runs. The pointer file inside it (apk.json) is written by the cut itself and
// is not a change either way - counting it would make every cut dispatch the next one.
const SHELL = /^alhayat-room-android-src\//;
const PAGE = /^alhayat-room\/app\//;
const POINTER = /^alhayat-room\/app\/apk\.json$/;

export function decide(files) {
  const list = files.map((f) => f.trim()).filter(Boolean);
  const shell = list.filter((f) => SHELL.test(f));
  const page = list.filter((f) => PAGE.test(f) && !POINTER.test(f));
  if (shell.length) {
    return {
      cut: 1,
      why: `apk-cut: cutting - the shell changed in this push:\n${shell.slice(0, 20).map((f) => '  ' + f).join('\n')}`,
    };
  }
  if (page.length) {
    return {
      cut: 1,
      why: 'apk-cut: cutting - the page changed, and this product packages its page. Measured 2026-12-28 by '
        + 'opening AlHayat-Room-1.5.324.apk: it carries assets/app.html (5,747,493 bytes) and its dex serves that '
        + 'copy from loopback, so a page fix reaches a phone only in a new package. Files:\n'
        + page.slice(0, 20).map((f) => '  ' + f).join('\n'),
    };
  }
  return {
    cut: 0,
    why: 'apk-cut: SKIPPED - nothing under alhayat-room-android-src or alhayat-room/app changed in this push. '
      + 'Dispatch this workflow with cut=1 when a phone genuinely needs a new artifact.',
  };
}

const SELF_TEST = [
  // THE CASE THAT USED TO PASS AND MUST NOT: a page-only deploy. The files are real ones - both are served by the
  // room today and both were found inside the published package's assets/app.html - because a fixture invented
  // beside the rule would share the rule's assumption and prove nothing.
  { name: 'page only', files: ['alhayat-room/app/workspace.js', 'alhayat-room/app/styles.css'], cut: 1, says: /this product packages its page/ },
  // the pointer the cut writes is still not a cause, or every cut would dispatch the next
  { name: 'page and the cut pointer', files: ['alhayat-room/app/workspace.js', 'alhayat-room/app/apk.json'], cut: 1, says: /this product packages its page/ },
  // a shell change must red until the APK follows
  { name: 'shell change', files: ['alhayat-room-android-src/app/src/main/java/com/datum/alhayat/nativeui/RoomsScreen.java'], cut: 1, says: /the shell changed/ },
  // both: the shell wins
  { name: 'page and shell', files: ['alhayat-room/app/app.js', 'alhayat-room-android-src/build-apk.sh'], cut: 1, says: /the shell changed/ },
  // the pointer is the cut's own consequence, never a cause
  { name: 'pointer only', files: ['alhayat-room/app/apk.json'], cut: 0, says: /nothing under/ },
  // unrelated lanes must not dispatch this product's cut
  { name: 'other product', files: ['eon-web/eon.css', 'lucid/styles.css'], cut: 0, says: /nothing under/ },
];

function selfTest() {
  let bad = 0;
  for (const c of SELF_TEST) {
    const r = decide(c.files);
    const ok = r.cut === c.cut && c.says.test(r.why);
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${c.name}: cut=${r.cut} (want ${c.cut})`);
    if (!ok) { bad++; console.log('     said: ' + r.why.split('\n')[0]); }
  }
  if (bad) { console.error(`FAIL: ${bad} of ${SELF_TEST.length} cases do not hold`); process.exit(1); }
  console.log(`ok   all ${SELF_TEST.length} cases hold`);
}

const args = process.argv.slice(2);
if (args.includes('--self-test')) { selfTest(); process.exit(0); }

let input = '';
if (args.length && !args[0].startsWith('--')) {
  // explicit range: the workflow passes it so a shallow checkout cannot make this answer "nothing changed"
  const [before, sha] = args;
  try {
    input = execFileSync('git', ['diff', '--name-only', before, sha], { encoding: 'utf8' });
  } catch (e) {
    console.error(`COULD-NOT-RUN: git diff ${before} ${sha} failed (${e.message}); whether the shell moved was not measured.`);
    process.exit(3);
  }
} else {
  input = await new Promise((res) => {
    let b = '';
    process.stdin.on('data', (d) => { b += d; });
    process.stdin.on('end', () => res(b));
  });
}
const r = decide(input.split('\n'));
console.log('cut=' + r.cut);
console.log(r.why);
