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
  /* A content-addressed id (LUCID's, since 1.9.97) cannot be ordered: it names the bytes, not a moment.
     For those the property is identity, and it is stricter than the ordering it replaces - the payload
     must carry exactly the build the site was serving when it packed and the build it serves now, or it
     ships a shell nobody is serving.

     The numeric branch below is COMPATIBILITY, not a second rule: it exists only for ids that predate
     content addressing, and it can be deleted once no numeric id can still be in flight. As of
     2026-12-09 that means once no payload, release or APK carrying a vNNN id is one a build could be
     cut from - the LUCID 1.9.96 payload v872 and the numeric web releases before it are the last of
     them. Two rules for one question is how the version-in-five-places problem started. */
  const isNum = (v) => /^v?\d+$/.test(String(v ?? ''));
  if (!isNum(payload) || !isNum(atPack) || !isNum(live)) {
    if (!String(payload || '').trim()) return { ok: false, why: 'the payload records no web build at all' };
    if (!String(atPack || '').trim()) return { ok: false, why: `the payload records no site build at pack time ('${atPack}')` };
    if (!String(live || '').trim()) return { ok: false, why: 'the live site reports no build, so freshness is unmeasured' };
    if (payload !== atPack) return { ok: false, why: `the payload carries ${payload} but was packed against ${atPack} (expected ${payload}): the pack read a site that had already moved past it` };
    if (payload !== live) return { ok: false, why: `the payload carries ${payload} but the site now serves ${live} (expected ${payload}): this APK would ship a shell the site has already replaced` };
    return { ok: true, note: `the site is serving ${live}, the exact build this payload carries` };
  }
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
    ['the same content id in all three passes', 'v6a2df01', 'v6a2df01', 'v6a2df01', true],
    ['a content id the site has moved past fails', 'v6a2df01', 'v6a2df01', 'vbce63e4', false],
    ['a content id that does not match what it was packed against fails', 'v6a2df01', 'vbce63e4', 'vbce63e4', false],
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
