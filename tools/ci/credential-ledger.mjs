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
 * different red and says so.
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
    const mine = rows.filter((r) => r && r.credential === c.name && r.proven === true && r.at);
    const newest = mine.sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
    const unproven = rows.filter((r) => r && r.credential === c.name && r.proven !== true).length;
    if (!newest) {
      out.push({ credential: c.name, verdict: 'unproven', line: `${c.name}: no probe has ever proven it${unproven ? ` (${unproven} probe line(s) could not prove it)` : ''} - the probe it needs is ${c.probe}` });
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
    { name: 'never', probe: 'p:never', interval_days: 1, why: 'cheap' },
    { name: 'unproven-only', probe: 'p:u', interval_days: 1, why: 'cheap' },
    { name: 'gone', probe: 'none', interval_days: 0, why: 'retired on purpose' },
    { name: 'key', probe: 'p:key', interval_days: 21, why: 'costs a build' }
  ] };
  const now = '2026-12-16T09:00:00Z';
  const rows = [
    { credential: 'fresh', probe: 'p:fresh', proven: true, at: '2026-12-16T07:00:00Z' },
    { credential: 'old', probe: 'p:old', proven: true, at: '2026-12-13T07:00:00Z' },
    /* A newer line that could not prove anything must not rescue an old proven one. */
    { credential: 'old', probe: 'p:old', proven: false, at: '2026-12-16T08:00:00Z' },
    { credential: 'unproven-only', probe: 'p:u', proven: false, at: '2026-12-16T08:00:00Z' },
    { credential: 'key', probe: 'p:key', proven: true, at: '2026-12-01T07:00:00Z' }
  ];
  const got = judge(defs, rows, now);
  const want = { fresh: 'proven', old: 'stale', never: 'unproven', 'unproven-only': 'unproven', gone: 'retired', key: 'proven' };
  const failures = [];
  for (const g of got) {
    if (want[g.credential] !== g.verdict) failures.push(`${g.credential}: got ${g.verdict}, wanted ${want[g.credential]} - ${g.line}`);
  }
  /* The stale line has to carry the probe that last proved it, because a date without a probe says when and
     not what. */
  const stale = got.find((g) => g.credential === 'old');
  if (!stale.line.includes('p:old')) failures.push('the stale line does not name the probe that last proved it');
  if (failures.length) { for (const f of failures) console.error('self-test FAIL: ' + f); process.exit(1); }
  console.log('self-test PASS: 6 credentials judged - fresh, stale, never proven, unproven-only, retired, and a 21-day key inside its window');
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
  const bad = verdicts.filter((v) => v.verdict === 'stale' || v.verdict === 'unproven');
  for (const v of verdicts) console.log(`${v.verdict.toUpperCase()}: ${v.line}`);
  if (bad.length) { console.error(`\nFAIL: ${bad.length} credential(s) are not proven inside their interval`); return 1; }
  console.log('\nPASS: every credential with an interval is proven inside it');
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(main());
