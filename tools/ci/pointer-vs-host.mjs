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
// usage: node tools/ci/pointer-vs-host.mjs <main-version> <served-version> [--age-seconds N] [--deploy-in-flight]
//        node tools/ci/pointer-vs-host.mjs --self-test
// exit:  0 they agree, or main is ahead inside the named grace · 1 a stall or a rewrite · 3 unreadable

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

export const GRACE_SECONDS = 20 * 60;

export function verdict(mainVersion, servedVersion, opts = {}) {
  const want = String(mainVersion || '').trim();
  const served = String(servedVersion || '').trim();
  const age = Number.isFinite(opts.ageSeconds) ? opts.ageSeconds : null;
  const flying = opts.deployInFlight === true;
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
  // MAIN IS AHEAD: A LAG, OR A STALL? A pointer commit is ahead of the host for the length of a deploy, by
  // construction, and this check runs every thirty minutes - so without a named grace it would call every
  // legitimate cut-in-flight a stall, which is the false red that gets a check ignored. The grace is the same
  // one the host-to-host step uses in spirit: a deploy of this product is running, or the pointer commit is
  // younger than the window. Both are printed, so a pass says which of them it was.
  if (flying) {
    return { code: 0, lines: [
      `OK, with the reason named: the host serves ${served} and main carries ${want}, and a deploy of this product is queued or running - the lag is a deploy in flight, not a stall.`,
    ] };
  }
  if (age !== null && age <= GRACE_SECONDS) {
    const mins = Math.floor(age / 60);
    return { code: 0, lines: [
      `OK, with the reason named: the host serves ${served} and main carries ${want}, and the pointer commit is ${mins} minute(s) old - inside the ${Math.floor(GRACE_SECONDS / 60)}-minute window a deploy takes, so this is a lag and not a stall.`,
    ] };
  }
  const aged = age === null ? 'the age of the pointer commit was not read' : `the pointer commit is ${Math.floor(age / 60)} minute(s) old`;
  return { code: 1, lines: [
    `FAIL: main carries ${want} and the host still serves ${served}, and nothing explains the gap: no deploy of this product is running and ${aged}.`,
    '  That is the shape of 1.5.337 and 1.5.339 on 2026-12-29: the pointer commit landed and the deploy that',
    '  would have published it did not run. A phone is not being offered the update the site says exists.',
  ] };
}

const args = process.argv.slice(2);
if (args[0] === '--self-test') {
  // THE CASES ARE THE POINT. A comparison that has only ever been green has no red side, and the red side is
  // the one that has to fire at three in the morning. Each case names the code it must produce.
  const cases = [
    { name: 'the same version', args: ['1.5.339', '1.5.339'], want: 0 },
    { name: 'main ahead, old commit, nothing deploying - the 337 and 339 stall', args: ['1.5.339', '1.5.338'], opts: { ageSeconds: 3600 }, want: 1 },
    { name: 'main ahead, age not read, nothing deploying', args: ['1.5.339', '1.5.338'], opts: {}, want: 1 },
    { name: 'main ahead, a deploy is in flight - the named lag', args: ['1.5.339', '1.5.338'], opts: { deployInFlight: true, ageSeconds: 3600 }, want: 0 },
    { name: 'main ahead, the pointer commit is two minutes old - the named lag', args: ['1.5.339', '1.5.338'], opts: { ageSeconds: 120 }, want: 0 },
    { name: 'main ahead, exactly at the grace edge', args: ['1.5.339', '1.5.338'], opts: { ageSeconds: GRACE_SECONDS }, want: 0 },
    { name: 'main ahead, one second past the grace edge', args: ['1.5.339', '1.5.338'], opts: { ageSeconds: GRACE_SECONDS + 1 }, want: 1 },
    { name: 'main far ahead of the host', args: ['1.6.0', '1.5.339'], opts: { ageSeconds: 3600 }, want: 1 },
    { name: 'the host ahead of main - a rewrite under a published pointer', args: ['1.5.338', '1.5.339'], opts: {}, want: 1 },
    { name: 'main unreadable', args: ['', '1.5.339'], want: 3 },
    { name: 'the host unreadable', args: ['1.5.339', ''], want: 3 },
    { name: 'both unreadable', args: ['', ''], want: 3 },
    { name: 'a version that differs only in its last digit', args: ['1.5.339', '1.5.340'], opts: { ageSeconds: 60 }, want: 1 },
    { name: 'ten sorts above nine, not below it', args: ['1.5.3310', '1.5.339'], opts: { ageSeconds: 3600 }, want: 1 },
  ];
  let bad = 0;
  for (const c of cases) {
    const got = verdict(c.args[0], c.args[1], c.opts || {});
    const ok = got.code === c.want;
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${c.name}: expected exit ${c.want}, got ${got.code} - ${got.lines[0]}`);
  }
  console.log(bad === 0 ? `self-test: ${cases.length} cases hold` : `self-test: ${bad} of ${cases.length} cases do not hold`);
  process.exit(bad === 0 ? 0 : 1);
}

const flag = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return null;
  const v = args[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};
const ageRaw = flag('--age-seconds');
const ageSeconds = ageRaw === null || ageRaw === true ? null : Number(ageRaw);
const got = verdict(args[0], args[1], {
  ageSeconds: Number.isFinite(ageSeconds) ? ageSeconds : null,
  deployInFlight: flag('--deploy-in-flight') === true,
});
for (const line of got.lines) console.log(line);
process.exit(got.code);
// THE LANE'S PROOF, B OF 3: this push carries no payload, so its deploy job is skipped and it must not replace A's pending deploy.
