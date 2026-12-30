#!/usr/bin/env node
// Does the pointer the host serves name what main says it names?
//
// WHY THIS EXISTS, AND WHY IT IS A FILE WITH CASES RATHER THAN A STEP WITH A CURL IN IT.
// alhayat-room-pointer-not-behind.yml already compares the document the host serves as the page with the
// document the host serves as the pointer. When a deploy is cancelled, both of those stay old together, so
// that comparison has nothing to compare - and when only the page has moved it passes on the named
// cut-in-flight lag, which is exactly the state a stuck pointer sits in. Measured 2026-12-29, twice: 1.5.337
// was written into the pointer at 22:13:26Z and the host served 1.5.336 until 22:22:49Z; 1.5.339 was written
// at 23:21Z and the host served 1.5.338 until a deploy was dispatched by hand at 23:24:43Z. The host-to-host
// check had nothing to say either time.
//
// So this compares the pointer COMMITTED ON MAIN with the pointer the host serves. It exits 0 when they name
// the same version, 1 when they disagree (printing which way and what that means), and 3 when it could not
// read one of its two sides - unmeasured is not the same as a mismatch, and the caller must say which it got.
//
// usage: node tools/ci/pointer-vs-host.mjs <main-version> <served-version>
//        node tools/ci/pointer-vs-host.mjs --self-test
// exit:  0 they agree · 1 they disagree · 3 one side could not be read

const cmp = (a, b) => {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
};

export function verdict(mainVersion, servedVersion) {
  const want = String(mainVersion || '').trim();
  const served = String(servedVersion || '').trim();
  if (!want || !served) {
    return { code: 3, lines: [`FAIL: could not read ${!want ? "the pointer on main" : "the pointer the host serves"}, so nothing was compared about it`] };
  }
  if (want === served) {
    return { code: 0, lines: [`OK: the host serves the pointer main carries (${want})`] };
  }
  const c = cmp(served, want);
  if (c > 0) {
    return { code: 1, lines: [
      `FAIL: the host serves a NEWER pointer (${served}) than main carries (${want}), so main was rewritten under a published pointer. No lane should do that.`,
    ] };
  }
  return { code: 1, lines: [
    `FAIL: main carries ${want} and the host still serves ${served}.`,
    '  The pointer commit landed and the deploy that would have published it did not run: that is the shape of',
    '  1.5.337 and 1.5.339 on 2026-12-29. A phone is not being offered the update the site says exists.',
  ] };
}

const args = process.argv.slice(2);
if (args[0] === '--self-test') {
  // THE CASES ARE THE POINT. A comparison that has only ever been green has no red side, and the red side is
  // the one that has to fire at three in the morning. Each case names the code it must produce.
  const cases = [
    { name: 'the same version', args: ['1.5.339', '1.5.339'], want: 0 },
    { name: 'main ahead of the host - the 337 and 339 shape', args: ['1.5.339', '1.5.338'], want: 1 },
    { name: 'main far ahead of the host', args: ['1.6.0', '1.5.339'], want: 1 },
    { name: 'the host ahead of main - a rewrite under a published pointer', args: ['1.5.338', '1.5.339'], want: 1 },
    { name: 'main unreadable', args: ['', '1.5.339'], want: 3 },
    { name: 'the host unreadable', args: ['1.5.339', ''], want: 3 },
    { name: 'both unreadable', args: ['', ''], want: 3 },
    { name: 'a version that differs only in its last digit', args: ['1.5.339', '1.5.340'], want: 1 },
    { name: 'ten sorts above nine, not below it', args: ['1.5.3310', '1.5.339'], want: 1 },
  ];
  let bad = 0;
  for (const c of cases) {
    const got = verdict(c.args[0], c.args[1]);
    const ok = got.code === c.want;
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${c.name}: expected exit ${c.want}, got ${got.code} - ${got.lines[0]}`);
  }
  console.log(bad === 0 ? `self-test: ${cases.length} cases hold` : `self-test: ${bad} of ${cases.length} cases do not hold`);
  process.exit(bad === 0 ? 0 : 1);
}

const got = verdict(args[0], args[1]);
for (const line of got.lines) console.log(line);
process.exit(got.code);
