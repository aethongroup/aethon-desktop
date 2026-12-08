#!/usr/bin/env node
/* Is the payload this APK is built from still the build the site serves?
 *
 * Three numbers decide it, and they answer different questions:
 *   --payload   the web build inside the payload (what the APK would ship)
 *   --at-pack   the build the site was serving when the payload was cut (the payload's own record)
 *   --live      the build the site is serving right now
 *
 * A payload older than the site it was packed against is a defect: the pack read a site that had already
 * moved past it. A payload older than the live site is the defect this replaced a warning for: the APK
 * would hand him an app the site has already replaced, which is how IDENT's app fell behind its web
 * version. Both fail. A payload newer than the live site passes and says so, because a tree can carry a
 * build that has not been deployed yet and that is a different thing from a stale app.
 *
 * --selftest plants each of those cases and checks the verdict, because a comparison that cannot fail is
 * the failure mode this file exists to prevent.
 *
 * Usage: node tools/release/stamp-fresh.mjs --payload v804 --at-pack v804 --live v804
 *        node tools/release/stamp-fresh.mjs --selftest
 */
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a === '--selftest') args.selftest = true;
  else if (a.startsWith('--')) args[a.slice(2)] = process.argv[++i];
}

const num = (v) => {
  const m = String(v ?? '').match(/^v?(\d+)$/);
  return m ? Number(m[1]) : NaN;
};

function judge(payload, atPack, live) {
  const p = num(payload), a = num(atPack), l = num(live);
  if (!Number.isFinite(p)) return { ok: false, why: `the payload's web build '${payload}' is not a build number` };
  if (!Number.isFinite(a)) return { ok: false, why: `the payload records no usable site build at pack time ('${atPack}')` };
  if (!Number.isFinite(l)) return { ok: false, why: `the live site's build '${live}' is not a build number, so freshness is unmeasured` };
  if (p < a) return { ok: false, why: `the payload carries ${payload}, older than the ${atPack} the site was serving when it was packed` };
  if (p < l) return { ok: false, why: `the site is serving ${live} and the payload carries ${payload}, so this APK would ship a shell the site has already replaced` };
  if (p > l) return { ok: true, note: `the payload carries ${payload}, newer than the live ${live}; nothing stale ships and the next payload picks up ${live}` };
  return { ok: true, note: `the site is serving ${live}, the build this payload carries` };
}

if (args.selftest) {
  const cases = [
    ['equal passes', 'v804', 'v804', 'v804', true],
    ['older than the live site fails', 'v798', 'v798', 'v804', false],
    ['older than what it was packed against fails', 'v798', 'v804', 'v804', false],
    ['newer than the live site passes', 'v805', 'v805', 'v804', true],
    ['a live build that is not a number fails', 'v804', 'v804', 'v804-staging', false],
    ['no payload build fails', '', 'v804', 'v804', false],
  ];
  let bad = 0;
  for (const [name, p, a, l, want] of cases) {
    const got = judge(p, a, l).ok;
    if (got !== want) { console.error(`FAIL selftest: ${name} - expected ${want ? 'pass' : 'fail'}, got ${got ? 'pass' : 'fail'}`); bad++; }
    else console.log(`ok selftest: ${name}`);
  }
  if (bad) process.exit(1);
  console.log('selftest: the comparison fails when it should and passes when it should');
  process.exit(0);
}

if (!args.payload || !args.live) { console.error('usage: stamp-fresh.mjs --payload <vN> --at-pack <vN> --live <vN> | --selftest'); process.exit(2); }
const r = judge(args.payload, args['at-pack'], args.live);
if (!r.ok) { console.error(`FAIL: ${r.why}. Cut a fresh payload from the tree the site is serving and build that.`); process.exit(1); }
console.log(r.note);
