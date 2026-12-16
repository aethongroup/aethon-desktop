#!/usr/bin/env node
/*
 * Read the credential ledger and say which credentials are proven, stale, or unproven.
 *
 * The ledger is append-only JSONL, one line per probe result:
 *   { "credential": "RELEASE_TOKEN", "probe": "github:repo-read:aethongroup/bench-alhayat",
 *     "result": "ok", "proven": true, "at": "2026-12-16T07:36:32Z" }
 * `proven` is the whole point: a probe that could not run, or a workflow that has never succeeded, writes a
 * line with proven:false, and a false line never makes a credential look alive. A credential whose newest
 * proven line is older than its interval is stale; one with no proven line at all is unproven, which is a
 * different state and says so. Corrections may invalidate a particular claimed proof without deleting it.
 *
 *   node tools/ci/credential-ledger.mjs --check [--now 2026-12-16T09:00:00Z]
 *   node tools/ci/credential-ledger.mjs --self-test
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const DEFS = opt('defs', path.join('tools', 'ci', 'credential-probes.json'));
const LEDGER = opt('ledger', path.join('tools', 'ci', 'credential-ledger.jsonl'));

export function judge(defs, rows, nowIso) {
  const now = Date.parse(nowIso);
  const out = [];
  for (const c of defs.credentials || []) {
    if (!c.interval_days) {
      out.push({ credential: c.name, verdict: 'retired', line: `${c.name}: no interval - ${c.why}` });
      continue;
    }
    const revoked = new Set(rows.filter((r) => r?.credential === c.name && r.invalidates)
      .map((r) => JSON.stringify([r.invalidates.at, r.invalidates.probe])));
    const mine = rows.filter((r) => r && r.credential === c.name && r.proven === true
      && Number.isFinite(Date.parse(r.at)) && !revoked.has(JSON.stringify([r.at, r.probe])));
    const newest = mine.sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
    const unproven = rows.filter((r) => r && r.credential === c.name && r.proven !== true).length;
    if (!newest) {
      /* Unproven is not stale and must not wear the same colour: a product that has not shipped in the
         interval is not a key in trouble. It is printed, and it does not red - only a credential that HAS
         been proven and has since gone past its interval is a failure. */
      /* Only a line that records an actual signed build can date "no signed build since": a placeholder line
         written today is not a build, and using its timestamp would say the product shipped today. */
      const lastBuild = rows.filter((r) => r && r.credential === c.name && r.build === true && r.at).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
      const since = c.kind === 'build'
        ? (lastBuild ? `no signed build since ${lastBuild.at}` : 'no signed build on record at all')
        : `no probe has ever proven it${unproven ? ` (${unproven} probe line(s) could not prove it)` : ''}`;
      const needs = /^no signed build on record/.test(c.probe) ? '' : `; the probe it needs is ${c.probe}`;
      out.push({ credential: c.name, verdict: 'unproven', line: `${c.name}: unproven - ${since}${needs}` });
      continue;
    }
    const days = (now - Date.parse(newest.at)) / 86400000;
    if (days > c.interval_days) {
      out.push({ credential: c.name, verdict: 'stale', line: `${c.name}: last proven ${newest.at} by ${newest.probe || 'an unnamed probe'}, which is ${days.toFixed(1)} days ago against an interval of ${c.interval_days} - ${c.why}` });
    } else {
      out.push({ credential: c.name, verdict: 'proven', line: `${c.name}: proven ${newest.at} by ${newest.probe || 'an unnamed probe'} (${days.toFixed(1)} days of ${c.interval_days})` });
    }
  }
  return out;
}

function selfTest() {
  const defs = { credentials: [
    { name: 'fresh', probe: 'p:fresh', interval_days: 1, why: 'cheap' },
    { name: 'old', probe: 'p:old', interval_days: 1, why: 'cheap' },
    { name: 'fallback-not-proof', probe: 'p:direct', interval_days: 1, why: 'test the named credential' },
    { name: 'never', probe: 'p:never', interval_days: 1, why: 'cheap' },
    { name: 'unproven-only', probe: 'p:u', interval_days: 1, why: 'cheap' },
    { name: 'gone', probe: 'none', interval_days: 0, why: 'retired on purpose' },
    { name: 'key', probe: 'p:key', interval_days: 21, why: 'costs a build' },
    { name: 'key-unshipped', kind: 'build', probe: 'p:ku', interval_days: 21, why: 'costs a build' },
    { name: 'key-stale', kind: 'build', probe: 'p:ks', interval_days: 21, why: 'costs a build' }
  ] };
  const now = '2026-12-16T09:00:00Z';
  const rows = [
    { credential: 'fresh', probe: 'p:fresh', proven: true, at: '2026-12-16T07:00:00Z' },
    { credential: 'old', probe: 'p:old', proven: true, at: '2026-12-13T07:00:00Z' },
    /* A newer line that could not prove anything must not rescue an old proven one. */
    { credential: 'old', probe: 'p:old', proven: false, at: '2026-12-16T08:00:00Z' },
    { credential: 'fallback-not-proof', probe: 'p:fallback', proven: true, at: '2026-12-13T07:00:00Z' },
    { credential: 'fallback-not-proof', probe: 'p:correction', proven: false, at: now, invalidates: { at: '2026-12-13T07:00:00Z', probe: 'p:fallback' } },
    { credential: 'unproven-only', probe: 'p:u', proven: false, at: '2026-12-16T08:00:00Z' },
    { credential: 'key', probe: 'p:key', proven: true, at: '2026-12-01T07:00:00Z' },
    /* A product that has not shipped inside the interval: unproven, and not a red. */
    { credential: 'key-unshipped', probe: 'p:ku', proven: false, build: true, at: '2026-11-25T07:00:00Z' },
    /* A product that shipped and then went past its interval: stale, and a red. */
    { credential: 'key-stale', probe: 'p:ks', proven: true, at: '2026-11-10T07:00:00Z' }
  ];
  const got = judge(defs, rows, now);
  const want = { 'fallback-not-proof': 'unproven', fresh: 'proven', old: 'stale', never: 'unproven', 'unproven-only': 'unproven', gone: 'retired', key: 'proven', 'key-unshipped': 'unproven', 'key-stale': 'stale' };
  const failures = [];
  for (const g of got) {
    if (want[g.credential] !== g.verdict) failures.push(`${g.credential}: got ${g.verdict}, wanted ${want[g.credential]} - ${g.line}`);
  }
  /* The stale line has to carry the probe that last proved it, because a date without a probe says when and
     not what. */
  const stale = got.find((g) => g.credential === 'old');
  if (!stale.line.includes('p:old')) failures.push('the stale line does not name the probe that last proved it');
  /* The wording has to separate a product that has not shipped from one whose key went stale, or the ledger
     teaches people that an unshipped product is an emergency. */
  const unshipped = got.find((g) => g.credential === 'key-unshipped');
  if (!unshipped.line.includes('no signed build since 2026-11-25')) failures.push('an unshipped product does not say "no signed build since <date>": ' + unshipped.line);
  if (got.filter((g) => g.verdict === 'stale').length !== 2) failures.push('stale is not the only red: ' + got.map((g) => g.credential + '=' + g.verdict).join(' '));
  if (failures.length) { for (const f of failures) console.error('self-test FAIL: ' + f); process.exit(1); }
  console.log('self-test PASS: 9 credentials judged, including a misattributed fallback proof - fresh, stale, never proven, unproven-only, retired, a 21-day key inside its window, a product that has not shipped (unproven, not red) and one whose key went stale (red)');
}

function main() {
  if (argv.includes('--self-test')) return selfTest();
  const defs = JSON.parse(fs.readFileSync(DEFS, 'utf8'));
  let rows = [];
  if (fs.existsSync(LEDGER)) {
    rows = fs.readFileSync(LEDGER, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean).map((l) => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter(Boolean);
  }
  const nowIso = opt('now', new Date().toISOString());
  const verdicts = judge(defs, rows, nowIso);
  /* Only stale is a red. Unproven is worth seeing and is not the same state - a product that has not shipped
     in three weeks has not put its key in question. */
  const bad = verdicts.filter((v) => v.verdict === 'stale');
  for (const v of verdicts) console.log(`${v.verdict.toUpperCase()}: ${v.line}`);
  if (bad.length) { console.error(`\nFAIL: ${bad.length} credential(s) are not proven inside their interval`); return 1; }
  const unproven = verdicts.filter((v) => v.verdict === 'unproven');
  console.log(unproven.length ? `\nNo stale proofs. ${unproven.length} credential(s) remain unproven, see above.` : '\nPASS: every credential with an interval is proven inside it');
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(main());
