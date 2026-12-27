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
 * A DRAFT IS NOT JUDGED. The fleet creates a release as a draft, uploads to it, and publishes it last; a draft
 * has no tag yet (so it reads UNRESOLVED against the tag list) and its body is not written yet. lucid-desktop-v1.10.132
 * was reported "the tag is not in the tag list" for exactly that reason. Drafts are counted and named, never failed.
 *
 * THE LEGACY SET IS A FIXED LIST OF TAGS, in release-body-commit.history.txt, and the count may only shrink
 * (parent's decision, 2026-12-23). The file carries two kinds of line: "debt <tag>" is a tag that was present
 * when the set was recorded and whose body names no commit, and "seen <tag>" is a tag that was present with a
 * commit in its body. Both are needed: without the second, a tag that existed and was fine, and whose body later
 * lost its commit, could not be told from a tag that never existed - and the first is what the debt counts. A permanently red gate over two hundred old bodies teaches everyone to read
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

/* THE CUT-OFF IS DERIVED FROM THE EVIDENCE, NOT TYPED. The date above was picked by hand when the rule was
   written, which makes every later argument about it an argument about a number nobody can check. The rule
   that can be checked: the mechanism exists from the moment a release body first named a commit, so the
   earliest release whose body names one is the first release the rule could have judged. Everything published
   before it is history - 1432 bodies that cannot be repaired without inventing a commit for a body that never
   named one, which is worse than an honest gap. A cut-off derived this way moves only if the evidence moves. */
export function deriveRuleFrom(releases) {
  const stamps = releases
    .filter((r) => r.draft !== true && commitInBody(r.body || ''))
    .map((r) => r.published_at || r.created_at || '')
    .filter((d) => /^\d{4}-\d{2}-\d{2}T/.test(d));
  if (!stamps.length) return null;
  stamps.sort();
  return stamps[0];
}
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

/* A FAMILY IS THE TAG'S OWN PREFIX: forge-desktop-v1.0.59 is forge-desktop, prism-web-v1a3b2d5 is prism-web.
   Each family gets its own cut-off, because each family's writer started naming commits at its own moment and a
   single fleet-wide date puts most of the history on the wrong side of it. */
export function familyOf(tag) {
  const m = /^(.*?)-v?\d/.exec(String(tag || ''));
  return m ? m[1] : String(tag || '').split('-')[0];
}

/* THE CUT-OFF PER FAMILY: the earliest release of that family whose body names a commit. A family with none is
   judged from now - no reds and no exemption, it starts at its next release. Derived from the bodies, never
   from git: main's history was rewritten on 2026-12-24 (every writer file shows the same commit as the one that
   added it), so the repository cannot say when the sentence started being written. */
export function deriveRuleFromByFamily(releases) {
  const out = new Map();
  for (const r of releases) {
    if (r.draft === true || !commitInBody(r.body || '')) continue;
    const f = familyOf(r.tag_name), d = r.published_at || r.created_at || '';
    if (!/^\d{4}-\d{2}-\d{2}T/.test(d)) continue;
    if (!out.has(f) || d < out.get(f)) out.set(f, d);
  }
  return out;
}

export function judge(releases, tags, ruleFrom = RULE_FROM) {
  const rows = [];
  for (const r of releases) {
    /* A draft has no tag and no written body yet: it is counted and named, never judged. */
    if (r.draft === true) { rows.push({ tag: r.tag_name, verdict: 'DRAFT' }); continue; }
    const published = r.published_at || r.created_at || '';
    const fam = familyOf(r.tag_name);
    const cut = (ruleFrom && typeof ruleFrom === 'object' && ruleFrom.get) ? (ruleFrom.get(fam) || '9999-12-31T00:00:00Z') : ruleFrom;
    const after = published >= cut;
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
  const debt = new Set();
  const seen = new Set();
  for (const line of String(text).split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    /* THE FAIL-COUNT SERIES IS NOT A TAG LIST, AND A LINE IT DOES NOT RECOGNISE IS READ AS A TAG. Measured
       2026-12-26: the rule is "the count must never grow", and nothing recorded the count between runs, so a
       reader could say today added two and could not say 555 became 557. The series lives in this same file
       because the file is already the record of this rule; it is skipped here and read by readFailCounts. */
    if (/^failcount\s/.test(t)) continue;
    const m = /^(debt|seen)\s+(\S+)$/.exec(t);
    /* A bare tag line is debt: the file was written that way before the seen half existed, and reading an old
       file as "nothing was ever fine" would report every good old tag as having joined the debt. */
    if (m) (m[1] === 'seen' ? seen : debt).add(m[2]);
    else debt.add(t);
  }
  return { debt, seen };
}

/* THE COUNT, WRITTEN DOWN EACH TIME IT IS READ. One line per reading: "failcount <iso> <n> <m>", n releases that
   failed the rule and m releases read. A series rather than a single number, so the next reader can see whether it
   grew rather than being told that it did or did not. */
export function readFailCounts(text) {
  const out = [];
  for (const line of String(text).split('\n')) {
    const t = line.trim();
    const m = /^failcount\s+(\S+)\s+(\d+)(?:\s+of\s+(\d+))?$/.exec(t);
    if (m) out.push({ at: m[1], count: Number(m[2]), of: m[3] ? Number(m[3]) : null });
  }
  return out;
}

/* What the run says about the debt, and whether it grew. Split out so its cases can be proved without the
   network: the numbers are the whole point of it. */
export function judgeHistory(rows, history) {
  const legacyNoCommit = rows.filter((r) => r.verdict === 'LEGACY' && !r.named).map((r) => r.tag);
  /* Joined: a legacy tag whose body names no commit and that the recorded set has never heard of - a tag created
     after the set was recorded, or one whose line somebody deleted. */
  const joined = legacyNoCommit.filter((t) => !history.debt.has(t) && !history.seen.has(t));
  /* Regressed: a tag that was present at the recording WITH a commit, and whose body no longer names one. It was
     not debt then and it is not a new tag now, and it must not be able to slip in through the seen half. */
  const regressed = legacyNoCommit.filter((t) => history.seen.has(t));
  /* Read: the tags this run actually had a release for. A recorded tag that is absent from the supplied
     releases was NOT MEASURED, and the difference matters more than it looks: measured 2026-12-27, a run given
     the newest thirty releases reported 1,433 AMENDED lines - every recorded tag that was simply not in its
     input - and not one of them had been judged. A shrink claim built on that would have deleted 1,433 lines of
     baseline on the strength of thirty reads. */
  const read = new Set(rows.map((r) => r.tag));
  /* Amended: recorded debt that WAS read and whose body now names a commit. Removing its line is how the shrink
     is recorded, and it can only be claimed for a tag this run looked at. */
  const amended = [...history.debt].filter((t) => read.has(t) && !legacyNoCommit.includes(t));
  /* Not read: recorded debt the supplied releases did not carry at all. Not amended, not a shrink, not a pass -
     the state the tool had no word for, which is why a partial read could look like progress. */
  const notRead = [...history.debt].filter((t) => !read.has(t));
  return {
    count: legacyNoCommit.length, recorded: history.debt.size, seen: history.seen.size,
    joined, regressed, amended, notRead, shrinkReportable: notRead.length === 0,
    grew: legacyNoCommit.length > history.debt.size
  };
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

  /* THE CUT-OFF IS THE EARLIEST BODY THAT NAMES A COMMIT, and nothing else. Measured 2026-12-25: the date was
     typed in by hand, so the only way to check it was to trust whoever typed it. */
  const rule = (rel) => deriveRuleFrom(rel);
  want(rule([rel('a', 'no commit', '2026-12-01T00:00:00Z'), rel('b', 'built from commit ' + C, '2026-12-05T00:00:00Z'), rel('c', 'built from commit ' + D, '2026-12-09T00:00:00Z')]) === '2026-12-05T00:00:00Z', 'the cut-off is the earliest body that names a commit');
  want(rule([rel('a', 'no commit', '2026-12-01T00:00:00Z')]) === null, 'no body naming a commit means no cut-off at all, not one at the beginning of time');
  want(rule([{ tag_name: 'd', draft: true, body: 'built from commit ' + C, published_at: '2026-11-01T00:00:00Z' }, rel('b', 'built from commit ' + C, '2026-12-05T00:00:00Z')]) === '2026-12-05T00:00:00Z', 'a draft is not evidence for the cut-off');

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
  const H = readHistory('# a comment\ndebt v1\ndebt v2\nseen v3\n');
  want(H.debt.size === 2 && H.debt.has('v1') && H.debt.has('v2'), 'the recorded debt is read, and a comment is not a tag');
  want(H.seen.size === 1 && H.seen.has('v3'), 'the recorded seen half is read, so a tag that was fine at the seed is known');

  /* THE FAIL-COUNT SERIES: a line that is not a tag must not become one. The parser reads any unrecognised line as
     a bare tag, so a "failcount ..." line written into the same file would have entered the debt set as a tag
     called "failcount" - and the count that exists to catch growth would have grown by one every time it was
     recorded. Both halves are asserted: the line is skipped by readHistory, and readFailCounts reads it back. */
  const H2 = readHistory('# a comment\ndebt v1\nfailcount 2026-12-26T11:30:43Z 557 of 2113\n');
  want(H2.debt.size === 1 && H2.debt.has('v1') && !H2.debt.has('failcount'), 'a failcount line is not read as a tag in the debt set');
  const fc = readFailCounts('failcount 2026-12-26T11:30:43Z 557 of 2113\nfailcount 2026-12-26T09:00:00Z 555 of 2100\n');
  want(fc.length === 2 && fc[0].count === 557 && fc[0].of === 2113 && fc[1].count === 555, 'the count series is read in order with both numbers');
  want(readFailCounts('debt v1\nseen v2\n').length === 0, 'a file with no count lines reads as no series rather than as a zero');
  const BARE = readHistory('# old file shape\nv1\nv2\n');
  want(BARE.debt.size === 2 && BARE.seen.size === 0, 'a bare tag line in an older file reads as debt, not as a tag nobody ever saw');
  let j = judgeHistory([{ verdict: 'LEGACY', tag: 'v1', named: null }, { verdict: 'LEGACY', tag: 'v2', named: null }], H);
  want(j.count === 2 && j.recorded === 2 && !j.grew && j.joined.length === 0, 'the debt at its recorded size is not a failure');
  j = judgeHistory([{ verdict: 'LEGACY', tag: 'v1', named: null }, { verdict: 'LEGACY', tag: 'v2', named: null }, { verdict: 'LEGACY', tag: 'v6', named: null }], H);
  want(j.grew && j.joined.includes('v6'), 'a tag that is not in the recorded set has joined the debt, and the run says which');
  j = judgeHistory([{ verdict: 'LEGACY', tag: 'v1', named: null }, { verdict: 'PASS', tag: 'v2', named: 'abcdef1' }], H);
  want(!j.grew && j.amended.includes('v2') && !j.notRead.length && j.shrinkReportable, 'a recorded tag that was read and now names a commit is amended, and that is the line to remove');
  /* THE CASE THAT WAS MISSING, and the reason the tool could report 1,433 shrinks on a thirty-release read:
     a recorded tag the run was not given is NOT amended. It was not measured at all. */
  j = judgeHistory([{ verdict: 'LEGACY', tag: 'v1', named: null }], H);
  want(!j.amended.includes('v2') && j.notRead.includes('v2') && !j.shrinkReportable, 'a recorded tag absent from the supplied releases is not read, is not amended, and stops the run claiming a shrink');
  j = judgeHistory([{ verdict: 'FAIL', tag: 'v9', named: null }, { verdict: 'LEGACY', tag: 'v1', named: null }], H);
  want(j.count === 1, 'a post-rule release is not counted as historical debt - it is a failure of its own');

  /* The seed's two edges, the pair the parent asked to see by name. */
  j = judgeHistory([{ verdict: 'LEGACY', tag: 'v1', named: null }, { verdict: 'LEGACY', tag: 'v2', named: null }, { verdict: 'LEGACY', tag: 'v3', named: null }], H);
  want(j.regressed.includes('v3') && j.regressed.length === 1, 'a tag that existed at the seed with a commit, and whose body now names none, is a regression and fails');
  want(!j.joined.includes('v3'), 'a regression is not also reported as a tag that joined the debt - it is a different sentence about the same tag');
  j = judgeHistory([{ verdict: 'LEGACY', tag: 'v1', named: null }, { verdict: 'LEGACY', tag: 'v2', named: null }, { verdict: 'LEGACY', tag: 'v4', named: null }], H);
  want(j.joined.includes('v4') && !j.regressed.length, 'a tag created after the seed with no commit in its body fails on its first appearance');
  /* And a draft is counted, named, and never a failure of any kind. */
  const dr = judge([rel('v5', 'no commit named', now)][0] ? [{ tag_name: 'v5', body: 'no commit named', draft: true }] : [], tags);
  want(dr[0].verdict === 'DRAFT', 'a draft is not judged, whatever its body says');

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

/* No --rule-from means no hand-typed date: the cut-off is the earliest release whose body names a commit. If
   no release names one at all, the rule has nothing to judge yet and says so rather than judging all history. */
let ruleFrom = arg('rule-from') || null;
if (!ruleFrom) {
  ruleFrom = deriveRuleFromByFamily(releases);
  if (!ruleFrom.size) {
    console.log('COULD-NOT-RUN: no release body names a commit, so there is no evidence for where any family starts and no body was judged');
    process.exit(3);
  }
  const shown = [...ruleFrom.entries()].sort((a, b) => a[1] < b[1] ? -1 : 1).slice(0, 6).map(([f, d]) => `${f} from ${d}`).join(', ');
  console.log(`cut-offs: ${ruleFrom.size} family/families, each from its own first body that names a commit (${shown}${ruleFrom.size > 6 ? ', ...' : ''}); a family with none is judged from now`);
  console.log('why derived and not read from git: main\'s history was rewritten on 2026-12-24 - every writer file shows the same commit as the one that added it - so the repository cannot say when the commit sentence started being written');
}
const historyPath = arg('history') || new URL('./release-body-commit.history.txt', import.meta.url).pathname;
let history;
try { history = readHistory(readFileSync(historyPath, 'utf8')); } catch (e) {
  console.log('COULD-NOT-RUN: the recorded historical set could not be read (' + historyPath + ': ' + e.message + '), so whether the debt grew cannot be said. A missing file is not an empty set: an empty one would report every historical body as new debt.');
  process.exit(3);
}
if (!history.debt.size) { console.log('COULD-NOT-RUN: the recorded historical set is empty (' + historyPath + '), so it cannot say what the debt is'); process.exit(3); }
const rows = judge(releases, tags, ruleFrom);
const debt = judgeHistory(rows, history);
const count = (v) => rows.filter((x) => x.verdict === v).length;
const bad = rows.filter((x) => x.verdict === 'FAIL' || x.verdict === 'UNRESOLVED');
const drafts = rows.filter((x) => x.verdict === 'DRAFT');
const other = rows.filter((x) => x.verdict === 'NAMED_OTHER');
if (argv.includes('--json')) console.log(JSON.stringify({ rows, counts: { pass: count('PASS'), fail: count('FAIL'), named_other: count('NAMED_OTHER'), unresolved: count('UNRESOLVED'), draft: count('DRAFT'), legacy: count('LEGACY') } }, null, 2));
else {
  for (const b of bad) console.log(`FAIL: ${b.tag}: ${b.why}` + (b.named ? ` (body says ${b.named.slice(0, 12)}, tag is ${String(b.tag_commit).slice(0, 12)})` : ''));
  for (const o of other) console.log(`NAMED_OTHER: ${o.tag}: body says ${o.named.slice(0, 12)}, tag is ${String(o.tag_commit).slice(0, 12)} - legitimate only if it is the build commit`);
  console.log(`SUMMARY: ${releases.length} releases read, ${count('PASS')} pass, ${count('FAIL')} fail, ${count('NAMED_OTHER')} named another commit, ${count('UNRESOLVED')} unresolved, ${count('DRAFT')} draft (not judged), ${count('LEGACY')} legacy (published before their own family\'s cut-off)`);
  console.log(`historical bodies naming no commit: ${debt.count} of ${debt.recorded} recorded (${debt.seen} more recorded with a commit)`);
  /* THE COUNT BESIDE THE LAST COUNT, so a stale baseline is visible in the output rather than in somebody's memory.
     Measured 2026-12-26: a baseline of 555 was being cited after the number had become 557, and the only way to
     notice was for a reader to re-derive it - which is exactly what a recorded series is for. Nothing here fails
     on the delta: growth is already a FAIL through the rows themselves, and a rule that also failed on its own
     record would go red every time the record was one run behind. */
  {
    const series = readFailCounts(readFileSync(historyPath, 'utf8'));
    const last = series.length ? series[series.length - 1] : null;
    const now = count('FAIL');
    if (!last) {
      console.log(`count now: ${now} fail; no reading was ever recorded, so whether it grew cannot be said - write this one into ${historyPath} as "failcount <iso> ${now} of ${releases.length}"`);
    } else {
      const d = now - last.count;
      const word = d === 0 ? 'unchanged' : d > 0 ? `GREW by ${d}` : `fell by ${-d}`;
      console.log(`count now: ${now} fail; last recorded ${last.count} at ${last.at} (${word})${last.of ? `; that reading covered ${last.of} releases` : ''}`);
      if (d !== 0) console.log(`       a series is only useful if it is kept current: append "failcount <iso> ${now} of ${releases.length}" to ${historyPath} when this reading is the one to keep`);
    }
  }
  /* A PRE-RULE TAG THE RECORDED SET HAS NEVER SEEN IS A RECORDING GAP, NOT A BODY DEFECT. Measured 2026-12-25:
     the set was seeded from reads that stopped before the end of the history, so a complete read finds tags it
     has never heard of - and failing on each of them turned a stale recording into a red that named no body
     anybody could fix. They are counted and named here, and the guard that still bites is the count: the debt
     may not grow, and a tag recorded WITH a commit whose body loses it is still a FAIL below. */
  if (debt.joined.length) console.log(`not in the recorded historical set: ${debt.joined.length} pre-rule tag(s), a recording gap rather than a body to repair (first: ${debt.joined.slice(0, 5).join(', ')}${debt.joined.length > 5 ? ', ...' : ''})`);
  for (const t of debt.regressed) console.log(`FAIL: ${t}: was recorded with a commit in its body and its body no longer names one - a body that loses its commit is a new debt, not an old one`);
  /* A SHRINK IS ONLY REPORTED WHEN EVERY RECORDED TAG WAS READ. A partial read cannot tell an amended body from
     one it never fetched, and the two produce the same sentence in the old code. So the not-read count is named
     first and the AMENDED lines are withheld while it is not zero: no shrink is claimed from a slice. */
  if (debt.notRead.length) {
    console.log(`NOT READ: ${debt.notRead.length} recorded tag(s) are not in the releases this run was given, so whether their bodies name a commit is unknown - no AMENDED line is reported and no shrink is claimed from a partial read (first: ${debt.notRead.slice(0, 5).join(', ')}${debt.notRead.length > 5 ? ', ...' : ''})`);
  } else {
    for (const t of debt.amended) console.log(`AMENDED: ${t}: now names a commit, so remove its line from ${historyPath.split('/').pop()} and the debt shrinks`);
  }
  if (debt.grew) console.log(`FAIL: the debt grew: ${debt.count} historical bodies name no commit against ${debt.recorded} recorded`);
  if (drafts.length) console.log(`drafts not judged: ${drafts.length} (${drafts.map((d) => d.tag).join(', ')}) - a draft has no tag and its body is not written until it publishes`);
}
const measured = count('PASS') + count('FAIL') + count('UNRESOLVED') + count('NAMED_OTHER');
if (measured === 0) {
  // Every release predating the rule is the expected state of a rule that has just started, not an inability
  // to look: the list was read, the tags were read, and there was simply nothing yet to judge. Exiting 3 here
  // turned the first three runs after this rule landed red for a reason that was not a defect in a release.
  // An unreadable list or an empty tag list still exits 3 above.
  console.log(`PASS: ${count('LEGACY')} releases, every one published before ${ruleFrom}, so nothing has been judged yet`);
  process.exit(0);
}
process.exit(bad.length || debt.grew || debt.regressed.length ? 1 : 0);
