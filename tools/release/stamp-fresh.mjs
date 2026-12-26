#!/usr/bin/env node
import { readFileSync } from 'node:fs';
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
    if (!String(live || '').trim()) return { ok: false, why: 'the live site reports no build, so freshness is unmeasured' };
    /* site_build_at_pack is CONTEXT for a content-addressed id, never the test. Packing happens before the
       deploy that makes the payload live, so that field always names the build the payload replaced and can
       never equal the payload's own build for a fresh cut. FORGE hit exactly this on 2026-12-11 (run
       48776958176 refused 1.0.32 while the payload's own page was the live one), and LUCID hit it on
       2026-12-12: payload v892 carries v6a68b9e, was packed while the site still served v7999bf4, and the
       site serves v6a68b9e now - a correct payload refused by a rule the pipeline cannot satisfy. The
       property that matters is identity with what the site serves. */
    if (payload !== live) return { ok: false, why: `the payload carries ${payload} but the site now serves ${live} (expected ${payload}): this APK would ship a shell the site has already replaced` };
    const ctx = String(atPack || '').trim() ? ` (it was packed while the site served ${atPack}, which is context, not a requirement)` : ' (the payload records no site build at pack time, which is context, not a requirement)';
    return { ok: true, note: `the site is serving ${live}, the exact build this payload carries${ctx}` };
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

/* THE OTHER QUESTION, AND THE ONE THAT NOW DECIDES A CUT. The payload is packed from the COMMITTED TREE, not
   from the live site, so "the site has already replaced this shell" can never be false at pack time and the
   comparison above closes a loop: the site cannot serve 1.10.169 until a desktop release carries it, and the
   release could not be cut until the site served it. main's decision, 2026-12-26: the guard asks what it was
   always trying to ask - does this APK ship the shell the TREE says it ships - and the ordering is untouched,
   so the site still cannot move to a version no release carries. --tree takes the tree's own derived build
   and the test is identity, because a build id names bytes and not a moment. */
function judgeTree(payload, tree) {
  if (!String(payload || '').trim()) return { ok: false, why: 'the payload records no web build at all' };
  if (!String(tree || '').trim()) return { ok: false, why: 'the tree derives no build id, so whether the payload is the tree was not measured' };
  if (String(payload) !== String(tree)) {
    return { ok: false, why: `the payload carries ${payload} but this tree derives ${tree}: the APK would ship a shell the tree does not describe` };
  }
  return { ok: true, note: `the payload carries ${payload}, the exact build this tree derives` };
}

/* ONE IMPLEMENTATION, TWO CALLERS. The desktop leg and the Android leg each carried their own derivation of the
   tree's build and their own call into this file, and on 2026-12-26 the desktop copy was moved to the tree
   question while the Android copy stayed on the site question - so run 52005499511 passed step 4 and failed in
   the Android job with the sentence that had just been retired. The derivation lives here now: --tree-file
   reads the build out of the tree's own sw.js, so a caller supplies a path and nothing else, and there is one
   place where the question is asked. */
function buildFromSw(file) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (e) { return { error: `${file} could not be read (${e.code || e.message})` }; }
  const m = text.match(/const C = "([^"]*)"/);
  return m && m[1] ? { build: m[1] } : { error: `${file} carries no \`const C = "..."\` build id` };
}

if (args.selftest) {
  const treeCases = [
    ['a payload that is its tree passes', 'v294accd', 'v294accd', true],
    ['a payload that disagrees with its tree fails', 'v709d86f', 'v294accd', false],
    ['a tree that derives nothing fails rather than passing', 'v294accd', '', false],
    ['a payload with no build fails', '', 'v294accd', false],
  ];
  let badTree = 0;
  for (const [name, pl, tr, want] of treeCases) {
    const got = judgeTree(pl, tr).ok;
    if (got !== want) { console.error(`FAIL selftest: ${name} - expected ${want ? 'pass' : 'fail'}, got ${got ? 'pass' : 'fail'}`); badTree++; }
    else console.log(`ok selftest: ${name}`);
  }
  if (badTree) process.exit(1);
  const cases = [
    ['equal passes', 'v804', 'v804', 'v804', true],
    ['older than the live site fails', 'v798', 'v798', 'v804', false],
    ['older than what it was packed against fails', 'v798', 'v804', 'v804', false],
    ['newer than the live site passes', 'v805', 'v805', 'v804', true],
    ['a live build that is not a number fails', 'v804', 'v804', 'v804-staging', false],
    ['no payload build fails', '', 'v804', 'v804', false],
    ['the same content id in all three passes', 'v6a2df01', 'v6a2df01', 'v6a2df01', true],
    ['a content id the site has moved past fails', 'v6a2df01', 'v6a2df01', 'vbce63e4', false],
    ['a content id packed while the site served an older build passes when it is what the site serves now', 'v6a68b9e', 'v7999bf4', 'v6a68b9e', true],
    ['a content id with nothing recorded at pack time still passes on identity alone', 'v6a68b9e', '', 'v6a68b9e', true],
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

if (args['tree-file'] !== undefined) {
  if (!args.payload) { console.error('usage: stamp-fresh.mjs --payload <vN> --tree-file <path to the tree sw.js> | --payload <vN> --tree <vN> | --payload <vN> --at-pack <vN> --live <vN> | --selftest'); process.exit(2); }
  const derived = buildFromSw(args['tree-file']);
  if (derived.error) { console.error(`COULD-NOT-RUN: ${derived.error}, so whether the payload is the tree was not measured`); process.exit(3); }
  const t = judgeTree(args.payload, derived.build);
  if (!t.ok) { console.error(`FAIL: ${t.why}. Pack the payload from the tree this release is cut from.`); process.exit(1); }
  console.log(t.note);
  process.exit(0);
}
if (args.tree !== undefined) {
  if (!args.payload) { console.error('usage: stamp-fresh.mjs --payload <vN> --tree <vN> | --payload <vN> --at-pack <vN> --live <vN> | --selftest'); process.exit(2); }
  const t = judgeTree(args.payload, args.tree);
  if (!t.ok) { console.error(`FAIL: ${t.why}. Pack the payload from the tree this release is cut from.`); process.exit(1); }
  console.log(t.note);
  process.exit(0);
}
if (!args.payload || !args.live) { console.error('usage: stamp-fresh.mjs --payload <vN> --tree <vN> | --payload <vN> --at-pack <vN> --live <vN> | --selftest'); process.exit(2); }
const r = judge(args.payload, args['at-pack'], args.live);
if (!r.ok) { console.error(`FAIL: ${r.why}. Cut a fresh payload from the tree the site is serving and build that.`); process.exit(1); }
console.log(r.note);
