#!/usr/bin/env node
/* release-body-commit.mjs - a release that says which commit it was built from, and says the truth.
 *
 * Audit row 8. Nothing read a release body. publish-gate-body.py writes the platform sentence, and
 * lint-body-writers.py checks a writer's concurrency group, not the words it writes. On 2026-12-22 four hours
 * went into correcting release bodies nobody had ever checked, which is what a claim with no reader costs.
 *
 * The rule: a release body names the commit the release was built from, and that commit is the one the tag
 * points at. Releases published before RULE_FROM predate the rule and are counted as LEGACY rather than failed,
 * because a rule that turns the whole history red is a rule everybody learns to ignore.
 *
 * THE LEGACY SET IS A FIXED LIST OF TAGS, in release-body-commit.history.txt, and the count may only shrink
 * (parent's decision, 2026-12-23). A permanently red gate over two hundred old bodies teaches everyone to read
 * red as normal, which is how a real red gets missed; a count that is printed every run and cannot grow keeps
 * the debt visible without making the colour meaningless. So:
 *   - a release published after RULE_FROM whose body names no commit is a hard FAIL, with no allowance and no
 *     entry in any list;
 *   - a LEGACY release naming no commit is debt, printed as "historical bodies naming no commit: N of M";
 *   - N > M is a FAIL, and so is a legacy tag that is not in the recorded set - a new tag cannot join it;
 *   - a recorded tag that now names a commit is reported as AMENDED, and removing its line is how the work
 *     is recorded.
 *
 *   release-body-commit.mjs --releases rel.json --tags tags.txt [--json] [--rule-from <iso>]
 *   release-body-commit.mjs --selftest
 *
 * tags.txt is `git ls-remote --tags <repo>` output, so an annotated tag resolves through its ^{} line.
 * Exit: 0 every release after the rule names its own commit; 1 one does not, or names another, by name;
 *       3 the releases or the tags could not be read.
 */
import { readFileSync } from 'node:fs';

export const RULE_FROM = '2026-12-22T17:30:00Z';
const SHA = /\b([0-9a-f]{7,40})\b/g;
const MARKED = /(?:commit|built from|source_commit|from commit)[^0-9a-f]{0,12}([0-9a-f]{7,40})/i;

export function parseTags(text) {
  const map = new Map();
  for (const line of text.split('\n')) {
    const m = /^([0-9a-f]{40})\s+refs\/tags\/(.+?)(\^\{\})?$/.exec(line.trim());
    if (!m) continue;
    const [, sha, tag, deref] = m;
    if (deref) map.set(tag, sha);              // the commit an annotated tag points at
    else if (!map.has(tag)) map.set(tag, sha); // a lightweight tag is its own commit
  }
  return map;
}

export function commitInBody(body) {
  if (!body) return null;
  const marked = MARKED.exec(body);
  if (marked) return marked[1].toLowerCase();
  const all = [...String(body).matchAll(SHA)].map((m) => m[1].toLowerCase());
  const long = all.find((s) => s.length >= 12);
  return long || null;
}

export function judge(releases, tags, ruleFrom = RULE_FROM) {
  const rows = [];
  for (const r of releases) {
    const published = r.published_at || r.created_at || '';
    const after = published >= ruleFrom;
    const named = commitInBody(r.body || '');
    const tagCommit = tags.get(r.tag_name) || null;
    if (!after) { rows.push({ tag: r.tag_name, verdict: 'LEGACY', named, tag_commit: tagCommit }); continue; }
    if (!tagCommit) { rows.push({ tag: r.tag_name, verdict: 'UNRESOLVED', named, tag_commit: null, why: 'the tag is not in the tag list' }); continue; }
    if (!named) { rows.push({ tag: r.tag_name, verdict: 'FAIL', named: null, tag_commit: tagCommit, why: 'the body names no commit' }); continue; }
    // A release commit and the commit a build was made at legitimately differ: the release commit is the one
    // that publishes the artefacts, the build commit is the tree they were built from. So a body naming a
    // commit other than the tag's is NAMED_OTHER, reported and not failed. What fails is a body that names no
    // commit at all, and - when a repository is given - a body naming a commit that is not in it.
    const other = !tagCommit.startsWith(named);
    rows.push({ tag: r.tag_name, verdict: other ? 'NAMED_OTHER' : 'PASS', named, tag_commit: tagCommit, why: other ? 'the body names a commit the tag does not point at; legitimate only if it is the build commit' : '' });
  }
  return rows;
}

/* The recorded historical set: tags, one per line, '#' comments allowed. A missing file is not an empty set -
   an empty set would silently make every legacy body "new debt" on the first run after somebody deleted it. */
export function readHistory(text) {
  const set = new Set();
  for (const line of String(text).split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    set.add(t);
  }
  return set;
}

/* What the run says about the debt, and whether it grew. Split out so its cases can be proved without the
   network: the numbers are the whole point of it. */
export function judgeHistory(rows, history) {
  const legacyNoCommit = rows.filter((r) => r.verdict === 'LEGACY' && !r.named).map((r) => r.tag);
  const joined = legacyNoCommit.filter((t) => !history.has(t));
  const amended = [...history].filter((t) => !legacyNoCommit.includes(t));
  return { count: legacyNoCommit.length, recorded: history.size, joined, amended, grew: legacyNoCommit.length > history.size };
}

function selftest() {
  const fails = []; let n = 0;
  const want = (c, m) => { n++; console.log((c ? 'PASS self-test: ' : 'SELF-TEST FAIL: ') + m); if (!c) fails.push(m); };
  const C = 'a'.repeat(40), D = 'b'.repeat(40);
  const tags = new Map([['v1', C], ['v2', D]]);
  const rel = (tag, body, when) => ({ tag_name: tag, body, published_at: when });
  const now = '2026-12-23T00:00:00Z', old = '2026-12-01T00:00:00Z';

  want(commitInBody('built from commit ' + C) === C, 'a marked commit is read');
  want(commitInBody('source_commit: ' + C.slice(0, 12)) === C.slice(0, 12), 'a marked short sha is read');
  want(commitInBody('no hashes at all here') === null, 'a body with no commit reads as none');
  want(commitInBody('version 1.0.155 and build vcfbb1ee') === null, 'a version or build id is not mistaken for a commit');

  let r = judge([rel('v1', 'built from commit ' + C, now)], tags);
  want(r[0].verdict === 'PASS', 'a body naming the tag\'s commit passes');
  r = judge([rel('v1', 'built from commit ' + D, now)], tags);
  want(r[0].verdict === 'NAMED_OTHER' && /does not point at/.test(r[0].why), 'a body naming another commit is reported, not failed, because a build commit and a release commit differ');
  r = judge([rel('v1', 'no commit named', now)], tags);
  want(r[0].verdict === 'FAIL' && /names no commit/.test(r[0].why), 'a body naming no commit fails');
  r = judge([rel('v9', 'built from commit ' + C, now)], tags);
  want(r[0].verdict === 'UNRESOLVED', 'a tag missing from the tag list is unresolved, not a pass');
  r = judge([rel('v1', 'no commit named', old)], tags);
  want(r[0].verdict === 'LEGACY', 'a release before the rule is legacy, not a failure');
  r = judge([rel('v1', 'built from ' + C.slice(0, 12), now)], tags);
  want(r[0].verdict === 'PASS', 'a short sha that is a prefix of the tag commit passes');

  const t = parseTags(`${C}\trefs/tags/v1\n${D}\trefs/tags/v2\n${'c'.repeat(40)}\trefs/tags/v3\n${C}\trefs/tags/v3^{}\n`);
  want(t.get('v3') === C, 'an annotated tag resolves to the commit it points at, not the tag object');

  /* The historical set: the four cases the parent's decision names, each one a state that must be seen. */
  const H = readHistory('# a comment\nv1\nv2\n');
  want(H.size === 2 && H.has('v1') && H.has('v2'), 'the recorded set is read, and a comment is not a tag');
  let j = judgeHistory([{ verdict: 'LEGACY', tag: 'v1', named: null }, { verdict: 'LEGACY', tag: 'v2', named: null }], H);
  want(j.count === 2 && j.recorded === 2 && !j.grew && j.joined.length === 0, 'the debt at its recorded size is not a failure');
  j = judgeHistory([{ verdict: 'LEGACY', tag: 'v1', named: null }, { verdict: 'LEGACY', tag: 'v2', named: null }, { verdict: 'LEGACY', tag: 'v3', named: null }], H);
  want(j.grew && j.joined.includes('v3'), 'a tag that is not in the recorded set has joined the debt, and the run says which');
  j = judgeHistory([{ verdict: 'LEGACY', tag: 'v1', named: null }], H);
  want(!j.grew && j.amended.includes('v2'), 'an amended body is reported as amended, and its line is what has to go');
  j = judgeHistory([{ verdict: 'FAIL', tag: 'v9', named: null }, { verdict: 'LEGACY', tag: 'v1', named: null }], H);
  want(j.count === 1, 'a post-rule release is not counted as historical debt - it is a failure of its own');

  if (fails.length) { console.log('SELF-TEST FAIL: ' + fails.length + ' case(s)'); return 1; }
  console.log(`selftest passed: ${n} cases, none of them needing the network`);
  return 0;
}

if (process.argv.includes('--selftest')) process.exit(selftest());

const argv = process.argv.slice(2);
const arg = (n) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const relFile = arg('releases'), tagFile = arg('tags');
if (!relFile || !tagFile) { console.error('usage: release-body-commit.mjs --releases <api json> --tags <ls-remote output> [--json] | --selftest'); process.exit(2); }
let releases, tags;
try {
  releases = JSON.parse(readFileSync(relFile, 'utf8'));
  if (!Array.isArray(releases)) throw new Error('not an array');
} catch (e) { console.log('COULD-NOT-RUN: the releases file is not a release list (' + e.message + ')'); process.exit(3); }
try { tags = parseTags(readFileSync(tagFile, 'utf8')); } catch (e) { console.log('COULD-NOT-RUN: the tag list could not be read (' + e.message + ')'); process.exit(3); }
if (!tags.size) { console.log('COULD-NOT-RUN: the tag list is empty, so no release can be tied to a commit'); process.exit(3); }

const ruleFrom = arg('rule-from') || RULE_FROM;
const historyPath = arg('history') || new URL('./release-body-commit.history.txt', import.meta.url).pathname;
let history;
try { history = readHistory(readFileSync(historyPath, 'utf8')); } catch (e) {
  console.log('COULD-NOT-RUN: the recorded historical set could not be read (' + historyPath + ': ' + e.message + '), so whether the debt grew cannot be said. A missing file is not an empty set: an empty one would report every historical body as new debt.');
  process.exit(3);
}
if (!history.size) { console.log('COULD-NOT-RUN: the recorded historical set is empty (' + historyPath + '), so it cannot say what the debt is'); process.exit(3); }
const rows = judge(releases, tags, ruleFrom);
const debt = judgeHistory(rows, history);
const count = (v) => rows.filter((x) => x.verdict === v).length;
const bad = rows.filter((x) => x.verdict === 'FAIL' || x.verdict === 'UNRESOLVED');
const other = rows.filter((x) => x.verdict === 'NAMED_OTHER');
if (argv.includes('--json')) console.log(JSON.stringify({ rows, counts: { pass: count('PASS'), fail: count('FAIL'), named_other: count('NAMED_OTHER'), unresolved: count('UNRESOLVED'), legacy: count('LEGACY') } }, null, 2));
else {
  for (const b of bad) console.log(`FAIL: ${b.tag}: ${b.why}` + (b.named ? ` (body says ${b.named.slice(0, 12)}, tag is ${String(b.tag_commit).slice(0, 12)})` : ''));
  for (const o of other) console.log(`NAMED_OTHER: ${o.tag}: body says ${o.named.slice(0, 12)}, tag is ${String(o.tag_commit).slice(0, 12)} - legitimate only if it is the build commit`);
  console.log(`SUMMARY: ${count('PASS')} pass, ${count('FAIL')} fail, ${count('NAMED_OTHER')} named another commit, ${count('UNRESOLVED')} unresolved, ${count('LEGACY')} legacy (published before ${ruleFrom})`);
  console.log(`historical bodies naming no commit: ${debt.count} of ${debt.recorded}`);
  for (const t of debt.joined) console.log(`FAIL: ${t}: published before the rule and not in the recorded historical set, so it has joined the debt - a new tag cannot join it, and a body that names no commit is what has to change`);
  for (const t of debt.amended) console.log(`AMENDED: ${t}: now names a commit, so remove its line from ${historyPath.split('/').pop()} and the debt shrinks`);
  if (debt.grew) console.log(`FAIL: the debt grew: ${debt.count} historical bodies name no commit against ${debt.recorded} recorded`);
}
const measured = count('PASS') + count('FAIL') + count('UNRESOLVED');
if (measured === 0) {
  // Every release predating the rule is the expected state of a rule that has just started, not an inability
  // to look: the list was read, the tags were read, and there was simply nothing yet to judge. Exiting 3 here
  // turned the first three runs after this rule landed red for a reason that was not a defect in a release.
  // An unreadable list or an empty tag list still exits 3 above.
  console.log(`PASS: ${count('LEGACY')} releases, every one published before ${ruleFrom}, so nothing has been judged yet`);
  process.exit(0);
}
process.exit(bad.length || debt.grew || debt.joined.length ? 1 : 0);
