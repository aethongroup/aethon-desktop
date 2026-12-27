#!/usr/bin/env node
// Does THIS push need a new Al-Hayat APK?
//
// The question is about the shell, not the payload. The app reads the live page, so a page-only change is
// already on the phone the moment the page deploys; only a change to the shell - the Android source, its
// manifest, its assets, its build - makes a new package necessary. Cutting on a page change would dispatch a
// cut on almost every deploy, and a gate that fires on the normal case teaches everyone to ignore it.
//
// USAGE
//   git diff --name-only <before> <sha> | node tools/release/apk-cut-scope.mjs
//   node tools/release/apk-cut-scope.mjs --self-test
//
// EXIT: 0 always when it answers (the answer is on stdout as cut=0|1 plus a sentence), 2 on bad input.
// The workflow reads `cut=` out of the output; everything else is the reason, printed so a skip is never silent.
import { execFileSync } from 'node:child_process';

// THE SHELL IS THE ANDROID SOURCE AND NOTHING ELSE. alhayat-room/app is the page: the app fetches it, so it is
// the payload's business. The pointer file inside it (apk.json) is written by the cut itself and is not a
// change either way - counting it would make every cut dispatch the next one.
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
      cut: 0,
      why: 'apk-cut: SKIPPED - the page changed and the shell did not. The app reads the live page, so this '
        + 'deploy already reached a phone without a new package. Files:\n'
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
  // the normal case tonight: a page-only deploy must pass, with a sentence, and cut nothing
  { name: 'page only', files: ['alhayat-room/app/app.js', 'alhayat-room/app/styles.css'], cut: 0, says: /the shell did not/ },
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
