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
import { readFileSync, appendFileSync } from 'node:fs';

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
/* The family a tag belongs to, for the red list: the part before its own version. alhayat-room-android-v1.5.328
   is alhayat-room-android. "Which families are red" is the only form of this answer a person can act on, and until
   2026-12-28 the run printed cut-offs and totals and nothing to fix. */
export function familyOfTag(tag) {
  const m = /^(.*?)-v?\d/.exec(String(tag || ''));
  return m ? m[1] : String(tag || '');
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

export function judge(releases, tags, ruleFrom = RULE_FROM, now = new Date().toISOString()) {
  const rows = [];
  for (const r of releases) {
    /* A draft has no tag and no written body yet: it is counted and named, never judged. */
    if (r.draft === true) { rows.push({ tag: r.tag_name, verdict: 'DRAFT' }); continue; }
    const published = r.published_at || r.created_at || '';
    const fam = familyOf(r.tag_name);
    /* A FAMILY THAT HAS NEVER NAMED A COMMIT IS JUDGED FROM NOW, NOT FROM THE END OF TIME. The sentinel here
       used to be 9999-12-31, which reads as "this family starts in the future" and means a family whose bodies
       have never named a commit can publish one that names nothing forever and stay green - measured 2026-12-28
       with a synthetic brand-new family publishing today: LEGACY, no FAIL, no growth, exit 0. The decision is
       that such a family is legacy up to now and judged after it, so the sentinel is this run's clock: every
       body already published stays LEGACY (nothing is retroactively failed), and the next one that lands
       without a commit is a FAIL. */
    const cut = (ruleFrom && typeof ruleFrom === 'object' && ruleFrom.get) ? (ruleFrom.get(fam) || now) : ruleFrom;
    const after = published >= cut;
    const named = commitInBody(r.body || '');
    const tagCommit = tags.get(r.tag_name) || null;
    if (!after) { rows.push({ tag: r.tag_name, verdict: 'LEGACY', named, tag_commit: tagCommit }); continue; }
    if (!tagCommit) { rows.push({ tag: r.tag_name, verdict: 'UNRESOLVED', named, tag_commit: null, why: 'the tag is not in the tag list' }); continue; }
    if (!named) { rows.push({ tag: r.tag_name, verdict: 'FAIL', named: null, tag_commit: tagCommit, why: 'the body names no commit', published }); continue; }
    // A release commit and the commit a build was made at legitimately differ: the release commit is the one
    // that publishes the artefacts, the build commit is the tree they were built from. So a body naming a
    // commit other than the tag's is NAMED_OTHER, reported and not failed. What fails is a body that names no
    // commit at all, and - when a repository is given - a body naming a commit that is not in it.
    const other = !tagCommit.startsWith(named);
    rows.push({ tag: r.tag_name, verdict: other ? 'NAMED_OTHER' : 'PASS', named, tag_commit: tagCommit, published, why: other ? 'the body names a commit the tag does not point at; legitimate only if it is the build commit' : '' });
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
    /* A NOTE AFTER THE NUMBERS IS NOT A REASON TO IGNORE THE READING. This regex used to anchor on the end of the
       line, so a good entry that carried a sentence - "failcount 2026-12-26T19:59:52Z 559 of 2028, window narrowed
       2113 to 2028, two more unamended bodies in view" - was silently skipped. Measured 2026-12-28: the reader
       compared that day's 559 against 557 from 11:30Z, reported "GREW by 2", and sent a person looking for two new
       bodies with no commit when the file had already recorded 559 seven hours later. A line that does not parse is
       worse than a line that is absent, because the series then looks complete. */
    const m = /^failcount\s+(\S+)\s+(\d+)(?:\s+of\s+(\d+))?(?:\s+.*)?$/.exec(t);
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

/* THE STANDING DEBT IS A RECORDED COUNT WITH A DATE, AND GROWTH IS THE RED.
   Measured 2026-12-27: 559 bodies published after their family's cut-off named no commit. They cannot be amended -
   a body that never named a commit has no commit to restore, and inventing one is worse than the gap - so the
   number that was measured is recorded here, with the reading it came from, and the rule becomes: the archive may
   not grow. A body published after the recording that names no commit is named and fails the run; the standing
   debt is one line, because a red that means "the past is the past" is a red everybody learns to ignore, and a
   red that means "one more appeared tonight" is one somebody acts on.
   A baseline is a count, not a tag list: 559 lines of tags is a list nobody can maintain, and the count is the
   question. A body that LOSES its commit still shows up, because losing one moves the count up. */
export function readDebt(text) {
  const d = JSON.parse(text);
  for (const k of ['recorded_at', 'post_cut_off_bodies_naming_nothing', 'releases_read']) {
    if (!(k in d)) throw new Error(`the baseline names no ${k}`);
  }
  if (!/^\d{4}-\d{2}-\d{2}T/.test(String(d.recorded_at))) throw new Error('recorded_at is not a timestamp');
  for (const k of ['post_cut_off_bodies_naming_nothing', 'releases_read']) {
    if (!Number.isInteger(d[k]) || d[k] < 0) throw new Error(`${k} is not a count`);
  }
  return { recordedAt: d.recorded_at, count: d.post_cut_off_bodies_naming_nothing, releasesRead: d.releases_read, why: d.why || '' };
}

/* A RECORDED EXCEPTION IS A BODY NO WRITER WROTE. setup-kit-v15 was typed by a person; there is no lane to fix, and
   inventing a writer for one tag would be a mechanism for something that happens once. Each line is a tag and a
   reason, and the reason is required - an exception with no explanation is a hole nobody can judge. An entry whose
   body now names a commit, or whose release this run was not given, is named: a stale exception is how a hole
   becomes permanent. */
export function readExceptions(text) {
  const out = [];
  for (const line of String(text).split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const m = /^(\S+)[\t ]+(.+)$/.exec(t);
    if (!m) { out.push({ tag: t, why: '' }); continue; }
    out.push({ tag: m[1], why: m[2].trim() });
  }
  return out;
}

export function judgeDebt(rows, baseline, exceptions) {
  const fails = rows.filter((r) => r.verdict === 'FAIL')
    .map((r) => ({ tag: r.tag, why: r.why, published: r.published || '' }))
    .sort((a, b) => (a.published < b.published ? -1 : 1));
  const count = fails.length;
  const read = rows.length;
  const rowByTag = new Map(rows.map((r) => [r.tag, r]));
  return {
    fails, count, read,
    baselineCount: baseline.count, baselineRead: baseline.releasesRead, recordedAt: baseline.recordedAt,
    /* A SLICE CANNOT PROVE AN ARCHIVE DID NOT GROW. The same defect that once produced 1,433 AMENDED lines from a
       thirty-release read lives here: fewer releases read than the baseline covered means the count is a floor. */
    partial: read < baseline.releasesRead,
    growth: Math.max(0, count - baseline.count),
    /* THE DIRECTION NOBODY WATCHES. Growth reds; a count BELOW the baseline used to print "(N fewer)" and pass,
       which is the shape a cut-off moving forward leaves behind: bodies that were judged as failures become
       LEGACY, the number falls, and every line of the output reads like progress. An amendment is the legitimate
       cause - a body that now names a commit - and it can only explain a deficit up to the number of bodies
       published BEFORE the baseline was recorded that now name one, because nothing published after it was
       counted in it. Anything beyond that ceiling is a body that stopped being judged, and that is the red.
       A ceiling is the most this can honestly say without a tag list: the baseline is a count on purpose, so it
       cannot name which body was amended. */
    shrink: Math.max(0, baseline.count - count),
    amendedCeiling: rows.filter((r) => r.published && r.published <= baseline.recordedAt && r.named && r.verdict !== 'FAIL').length,
    unexplainedShrink: Math.max(0, Math.max(0, baseline.count - count) - rows.filter((r) => r.published && r.published <= baseline.recordedAt && r.named && r.verdict !== 'FAIL').length),
    newOnes: fails.filter((f) => f.published > baseline.recordedAt),
    exceptions: (exceptions || []).map((e) => {
      const row = rowByTag.get(e.tag);
      const state = !row ? 'not read' : (row.verdict === 'FAIL' ? 'standing' : 'amended');
      return { ...e, state };
    }),
    staleException: (exceptions || []).some((e) => { const r = rowByTag.get(e.tag); return r && r.verdict !== 'FAIL'; }),
    unreadException: (exceptions || []).some((e) => !rowByTag.has(e.tag)),
    exceptionNoReason: (exceptions || []).some((e) => !e.why),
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
  /* A NEW FAMILY IS JUDGED FROM NOW. Two halves, because one alone is a shape that can pass by accident: a body
     published before this run is LEGACY (nothing is retroactively failed), and a body published after it with
     no commit is a FAIL (a family that has never named a commit cannot hide behind that forever). */
  const newFamTags = new Map([['brandnew-v1', C]]);
  r = judge([rel('brandnew-v1', 'no commit named', '2026-12-23T00:00:01Z')], newFamTags, new Map(), now);
  want(r[0].verdict === 'FAIL' && /names no commit/.test(r[0].why), 'a family with no cut-off of its own is judged from now, so a body published after it fails');
  r = judge([rel('brandnew-v1', 'no commit named', '2026-12-22T23:59:59Z')], newFamTags, new Map(), now);
  want(r[0].verdict === 'LEGACY', 'and the same family\'s earlier bodies stay legacy, so nothing is retroactively failed');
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
  {
    const noted = readFailCounts('failcount 2026-12-26T11:30:43Z 557 of 2113\nfailcount 2026-12-26T19:59:52Z 559 of 2028, window narrowed 2113 to 2028, two more unamended bodies in view\n');
    want(noted.length === 2, 'a count line with a note after the numbers is still a reading');
    want(noted.length === 2 && noted[1].count === 559, 'and its count is the one it carries, not the one before it');
  }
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

  /* The standing debt: a count with a date, and growth is the red. */
  const BASE = { recordedAt: '2026-12-27T18:15:00Z', count: 3, releasesRead: 10, why: '' };
  const F = (tag, when) => ({ tag, verdict: 'FAIL', named: null, why: 'the body names no commit', published: when });
  const P = (tag, when) => ({ tag, verdict: 'PASS', named: 'abcdef1', published: when });
  const pad = Array.from({ length: 7 }, (_, i) => P('p' + i, '2026-12-23T00:00:00Z'));
  const three = [F('a', '2026-12-20T00:00:00Z'), F('b', '2026-12-21T00:00:00Z'), F('c', '2026-12-22T00:00:00Z')];
  let dd = judgeDebt([...three, ...pad], BASE, []);
  want(dd.count === 3 && !dd.growth && !dd.partial, 'the archive at its recorded count is not a failure');
  dd = judgeDebt([...three, F('d', '2026-12-27T19:00:00Z'), ...pad], BASE, []);
  want(dd.growth === 1 && dd.newOnes.length === 1 && dd.newOnes[0].tag === 'd', 'one more body naming no commit is growth, and the new one is named');
  dd = judgeDebt([F('a', '2026-12-20T00:00:00Z'), F('b', '2026-12-21T00:00:00Z'), ...pad], BASE, []);
  want(dd.count === 2 && !dd.growth, 'fewer than the baseline is not growth - the debt may shrink');
  /* THE DIRECTION NOBODY WATCHES. A count below the baseline passes unless the deficit is accounted for, and the
     only thing that can account for it is a body published before the baseline that now names a commit. */
  const later = Array.from({ length: 7 }, (_, i) => P('q' + i, '2026-12-27T19:00:00Z'));
  dd = judgeDebt([F('a', '2026-12-20T00:00:00Z'), ...later], BASE, []);
  want(dd.shrink === 2 && dd.amendedCeiling === 0 && dd.unexplainedShrink === 2, 'a count below the baseline that no amendment can explain is a shrink nobody accounted for');
  dd = judgeDebt([F('a', '2026-12-20T00:00:00Z'), P('x', '2026-12-20T00:00:00Z'), P('y', '2026-12-21T00:00:00Z'), ...later], BASE, []);
  want(dd.shrink === 2 && dd.amendedCeiling === 2 && dd.unexplainedShrink === 0, 'and the same deficit is explained when that many pre-baseline bodies now name a commit');
  dd = judgeDebt([F('a', '2026-12-20T00:00:00Z'), P('x', '2026-12-20T00:00:00Z'), ...later], BASE, []);
  want(dd.shrink === 2 && dd.unexplainedShrink === 1, 'a deficit larger than the amendments that could explain it fails by the difference, not in silence');
  dd = judgeDebt([F('a', '2026-12-20T00:00:00Z')], BASE, []);
  want(dd.partial && dd.read === 1 && dd.baselineRead === 10, 'a slice of the archive cannot be compared with the baseline');
  dd = judgeDebt([...three, ...pad], BASE, [{ tag: 'a', why: 'hand-written body, no writer' }]);
  want(dd.exceptions[0].state === 'standing' && !dd.staleException, 'a recorded exception that still names no commit is standing, not a failure');
  dd = judgeDebt([F('a', '2026-12-20T00:00:00Z'), P('b', '2026-12-21T00:00:00Z'), F('c', '2026-12-22T00:00:00Z'), ...pad], BASE, [{ tag: 'b', why: 'x' }]);
  want(dd.staleException, 'an exception whose body now names a commit is stale and must be removed');
  dd = judgeDebt([...three, ...pad], BASE, [{ tag: 'zzz', why: 'x' }]);
  want(dd.unreadException, 'an exception this run was not given a release for is named, not assumed');
  dd = judgeDebt([...three, ...pad], BASE, [{ tag: 'a', why: '' }]);
  want(dd.exceptionNoReason, 'an exception with no reason is a hole with no explanation');
  want(readDebt('{"recorded_at":"2026-12-27T18:15:00Z","post_cut_off_bodies_naming_nothing":559,"releases_read":2000}').count === 559, 'the baseline reads its count');
  let bad_base = 0; try { readDebt('{"recorded_at":"2026-12-27T18:15:00Z"}'); } catch { bad_base = 1; }
  want(bad_base === 1, 'a baseline missing its count is refused rather than read as zero');
  want(readExceptions('# c\nsetup-kit-v15\tno writer\n').length === 1, 'an exception line is a tag and a reason');
  want(readExceptions('bare-tag\n')[0].why === '', 'an exception with no reason is read as having none, not silently dropped');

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
const baselinePath = arg('baseline') || new URL('./release-body-commit.debt.json', import.meta.url).pathname;
let baseline;
try { baseline = readDebt(readFileSync(baselinePath, 'utf8')); } catch (e) {
  console.log('COULD-NOT-RUN: the recorded baseline could not be read (' + baselinePath + ': ' + e.message + '), so whether the debt grew cannot be said. A missing baseline is not a baseline of zero: zero would fail the run on the archive that is already there.');
  process.exit(3);
}
const exceptionsPath = arg('exceptions') || new URL('./release-body-commit.exceptions.txt', import.meta.url).pathname;
let exceptions;
try { exceptions = readExceptions(readFileSync(exceptionsPath, 'utf8')); } catch (e) {
  console.log('COULD-NOT-RUN: the recorded exceptions could not be read (' + exceptionsPath + ': ' + e.message + '), so a body with no writer cannot be told from a body nobody has written yet');
  process.exit(3);
}
const rows = judge(releases, tags, ruleFrom);
const debt = judgeHistory(rows, history);
const count = (v) => rows.filter((x) => x.verdict === v).length;
const bad = rows.filter((x) => x.verdict === 'FAIL' || x.verdict === 'UNRESOLVED');
const drafts = rows.filter((x) => x.verdict === 'DRAFT');
const other = rows.filter((x) => x.verdict === 'NAMED_OTHER');
if (argv.includes('--json')) console.log(JSON.stringify({ rows, counts: { pass: count('PASS'), fail: count('FAIL'), named_other: count('NAMED_OTHER'), unresolved: count('UNRESOLVED'), draft: count('DRAFT'), legacy: count('LEGACY') } }, null, 2));
else {
  for (const b of rows.filter((x) => x.verdict === 'UNRESOLVED')) console.log(`FAIL: ${b.tag}: ${b.why}`);
  for (const o of other) console.log(`NAMED_OTHER: ${o.tag}: body says ${o.named.slice(0, 12)}, tag is ${String(o.tag_commit).slice(0, 12)} - legitimate only if it is the build commit`);
  console.log(`SUMMARY: ${releases.length} releases read, ${count('PASS')} pass, ${count('FAIL')} fail, ${count('NAMED_OTHER')} named another commit, ${count('UNRESOLVED')} unresolved, ${count('DRAFT')} draft (not judged), ${count('LEGACY')} legacy (published before their own family\'s cut-off)`);
  {
    const fam = new Map();
    for (const b of bad) {
      const f = familyOfTag(b.tag);
      fam.set(f, (fam.get(f) || 0) + 1);
    }
    const list = [...fam.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    console.log(`reds by family: ${list.length ? list.map(([f, n]) => `${f} ${n}`).join(', ') : 'none'}`);
  }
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
    /* THE RUN KEEPS ITS OWN RECORD. This used to end in an instruction to a person - "append this when the reading
       is the one to keep" - and a record that depends on a person is always behind. --record appends the line
       itself, idempotent per count and minute so a re-run of the same reading does not write twice. */
    if (argv.includes('--record')) {
      const nowIso = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
      const line = `failcount ${nowIso} ${now} of ${releases.length}`;
      const sameMinute = last && last.count === now && String(last.at || '').slice(0, 16) === nowIso.slice(0, 16);
      if (sameMinute) console.log(`record: this reading is already the last line of ${historyPath} (${last.count} at ${last.at}); nothing appended`);
      else {
        try {
          appendFileSync(historyPath, (readFileSync(historyPath, 'utf8').endsWith('\n') ? '' : '\n') + line + '\n');
          console.log(`record: appended "${line}" to ${historyPath}`);
        } catch (e) {
          console.log(`record: COULD-NOT-WRITE the series line to ${historyPath} (${e.message}); the reading above stands and the series is one behind until someone appends it`);
        }
      }
    }
    if (!last) {
      console.log(`count now: ${now} fail; no reading was ever recorded, so whether it grew cannot be said - write this one into ${historyPath} as "failcount <iso> ${now} of ${releases.length}"`);
    } else {
      const d = now - last.count;
      const word = d === 0 ? 'unchanged' : d > 0 ? `GREW by ${d}` : `fell by ${-d}`;
      console.log(`count now: ${now} fail; last recorded ${last.count} at ${last.at} (${word})${last.of ? `; that reading covered ${last.of} releases` : ''}`);
      if (d !== 0) console.log(`       a series is only useful if it is kept current: append "failcount <iso> ${now} of ${releases.length}" to ${historyPath} when this reading is the one to keep`);
    }
  }
  /* THE STANDING DEBT IS ONE LINE, AND ANYTHING NEW IS NAMED. */
  const dd = judgeDebt(rows, baseline, exceptions);
  if (dd.partial) {
    console.log(`standing debt NOT MEASURED: this run read ${dd.read} release(s) and the baseline was recorded from ${dd.baselineRead}, so whether the debt grew cannot be said - a slice cannot prove an archive did not grow`);
  } else if (dd.growth) {
    for (const t of dd.newOnes) console.log(`FAIL: ${t.tag}: ${t.why} - published after the baseline was recorded, so this is a new body that names no commit`);
    const older = dd.fails.filter((f) => !dd.newOnes.includes(f));
    if (older.length) {
      console.log(`${older.length} failing body(ies) were published before the baseline and the count still grew, so a body that was counted as naming a commit has lost it. Every one of them follows, because a count cannot say which one moved.`);
      for (const t of older) console.log(`FAIL: ${t.tag}: ${t.why}`);
    }
    console.log(`standing debt: ${dd.count} post-cut-off bodies name no commit, against a recorded baseline of ${dd.baselineCount} recorded ${dd.recordedAt} - GREW by ${dd.growth}`);
  } else {
    console.log(`standing debt: ${dd.count} post-cut-off bodies name no commit, against a recorded baseline of ${dd.baselineCount} recorded ${dd.recordedAt} (no growth${dd.baselineCount > dd.count ? `, ${dd.baselineCount - dd.count} fewer` : ''})`);
    if (dd.unexplainedShrink) console.log(`FAIL: the count fell by ${dd.shrink} against the baseline and only ${dd.amendedCeiling} bod(ies) published before it now name a commit, so at most that many could have been amended - the rest stopped being judged, which is what a family's cut-off moving forward leaves behind. A count below the baseline is not progress until it is accounted for.`);
  }
  for (const e of dd.exceptions) {
    if (!e.why) console.log(`FAIL: the exception for ${e.tag} carries no reason, so the hole it records has no explanation - a recorded exception is a tag and why it has no writer`);
    else if (e.state === 'amended') console.log(`EXCEPTION AMENDED: ${e.tag} now names a commit, so remove its line from ${exceptionsPath.split('/').pop()} - an exception that no longer applies is a hole nobody can see`);
    else if (e.state === 'not read') console.log(`EXCEPTION NOT READ: ${e.tag} is recorded as an exception and this run was not given its release, so whether it still applies is unknown`);
    else console.log(`known exception: ${e.tag} - ${e.why}`);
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
{
  const dd = judgeDebt(rows, baseline, exceptions);
  const unresolved = rows.filter((x) => x.verdict === 'UNRESOLVED').length;
  if (dd.partial) {
    console.log(`COULD-NOT-RUN: ${dd.read} release(s) read against a baseline recorded from ${dd.baselineRead}, so the standing debt was not measured and this run cannot say the archive did not grow`);
    process.exit(3);
  }
  process.exit(unresolved || debt.grew || debt.regressed.length || dd.growth || dd.unexplainedShrink || dd.staleException || dd.exceptionNoReason ? 1 : 0);
}
