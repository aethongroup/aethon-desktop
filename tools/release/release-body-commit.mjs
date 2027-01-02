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
 * THE TWO RULES A BODY WRITER HAS TO KEEP, both measured on 2026-12-28 and both enforced here:
 *   1. THE BUILD COMMIT IS THE SOURCE COMMIT, NEVER THE HARNESS COMMIT. lucid-desktop-v1.10.161's body said
 *      "built at commit dcfcaf2d455e" and "run 51760361495 from dcfcaf2d455e"; that commit is the harness the
 *      build ran on, eleven minutes after the tag's commit, and the release's own build-identity documents say
 *      "source_commit": <the tag's commit>, "harness_commit": <the one the body named>. The bytes were built from
 *      the tagged commit and the body called the harness the build. Write the source commit.
 *   2. A COMMIT NAMED IN A BODY CARRIES ITS REPOSITORY WHEN IT LIVES ELSEWHERE. eon-web-v1.12.38 says
 *      "published from commit 28d6f77d... in aethongroup/eon" and can be checked; eon-web-v1.12.37 says the same
 *      thing with no repository and cannot be placed at all, which is a FAIL here rather than a fact about the
 *      past. Write "in <owner>/<repo>".
 *
 *   release-body-commit.mjs --releases rel.json --tags tags.txt [--json] [--rule-from <iso>]
 *   release-body-commit.mjs --selftest
 *
 * tags.txt is `git ls-remote --tags <repo>` output, so an annotated tag resolves through its ^{} line.
 * Exit: 0 every release after the rule names its own commit; 1 one does not, or names another, by name;
 *       3 the releases or the tags could not be read.
 */
import { readFileSync, appendFileSync, writeFileSync } from 'node:fs';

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
const FULL = /\b([0-9a-f]{40})\b/g;
const MARKED = /(?:commit|built from|source_commit|from commit)[^0-9a-f]{0,12}([0-9a-f]{7,40})/gi;
/* A SHELL BUILD ID IS NOT A COMMIT. The desktop lanes write "built from the shell <12 hex> that <site> was
   serving when this package fetched it", and the same body later says "Built by linux <40 hex>; windows <40 hex>"
   with the commit the artifact was actually built from. Measured 2026-12-28 on six releases (maktab-library-
   desktop-v1.0.1, eon-desktop-v1.12.38, orion-desktop-v0.6.42, .32, .9, .22): the reader took the FIRST hex run,
   so it reported the shell build id, and every one of those releases carries a build-identity document whose own
   fields say "build": <that 12 hex> and "source_commit": <the 40 hex the tag points at>. The bodies were right
   and the reader was wrong. A build id is a content hash of the web tree; it is never a commit, and a full 40-hex
   run in the body beats a shorter unmarked one every time. */
const SHELL_ID = /\bthe\s+shell\s+([0-9a-f]{7,40})\b/gi;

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
  const text = String(body);
  /* Every id the body calls a shell build, so the one place that writes one cannot be read as a commit. */
  const shellIds = new Set([...text.matchAll(SHELL_ID)].map((m) => m[1].toLowerCase()));
  const real = (v) => !shellIds.has(String(v).toLowerCase());
  /* A FULL SHA WINS. It is the only length that is unambiguous, and it is what a build-identity document carries. */
  const fulls = [...text.matchAll(FULL)].map((m) => m[1].toLowerCase()).filter(real);
  if (fulls.length) {
    const markedFull = [...text.matchAll(MARKED)].map((m) => m[1].toLowerCase()).filter((v) => v.length === 40 && real(v));
    return markedFull.length ? markedFull[0] : fulls[0];
  }
  /* A SHORT SHA IS A COMMIT ONLY WHEN THE BODY MARKS IT AS ONE, and never when it is a shell build. */
  const marked = [...text.matchAll(MARKED)].map((m) => m[1].toLowerCase()).filter(real);
  return marked.length ? marked[0] : null;
}

/* THE REPOSITORY A BODY NAMES, if it names one. A commit named in a body must carry its repository when it lives
   elsewhere: eon-web-v1.12.38 says "published from commit 28d6f77d... in aethongroup/eon" and that commit is not
   in this repository and never will be, while eon-web-v1.12.37 says the same thing without naming the repository
   and cannot be placed at all. The ancestry question is asked of the repository the body names. */
export function repoInBody(body) {
  const OWNER_REPO = '[A-Za-z0-9_-]+(?:\\.[A-Za-z0-9_-]+)*\\/[A-Za-z0-9_-]+(?:\\.[A-Za-z0-9_-]+)*';
  const t = String(body || '');
  /* TWO SHAPES, BECAUSE TWO FAMILIES WRITE THEM. Measured 2026-12-28: eon-web writes "published from commit <sha>
     in aethongroup/eon" and forge-web writes "packed from aethongroup/forge at <sha>". Reading only the first shape
     made forge-web-v9f397b3 unplaceable and red although its body names its repository as plainly as eon's does.
     The second shape is anchored on "from <owner>/<repo> at" so that prose such as "built at commit <sha> on a
     GitHub runner" still names no repository: a body that names none must stay distinguishable from one that does. */
  const m = new RegExp('\\bin\\s+(' + OWNER_REPO + ')').exec(t)
    || new RegExp('\\bfrom\\s+(' + OWNER_REPO + ')\\s+at\\b').exec(t)
    /* A THIRD AND FOURTH SHAPE, BECAUSE THE FLEET WRITES THEM AND THEY WERE BEING READ AS "NAMES NOTHING".
       Measured 2026-12-28: forge-web-vf17b3cd writes "(page from aethongroup/forge be2c6d230b5acd...)" and
       eon-web-v1.12.11 writes "from aethongroup/eon commit b36f1a0" - both name their repository as plainly as
       eon-web-v1.12.37's "in aethongroup/eon", and both were reported as naming none, which is a false accusation
       against a correct record and sends a person to fix the wrong thing. Each shape is anchored on the word or the
       hex run that follows the repository, so prose like "built at commit <sha> on a GitHub runner" still names
       nothing: the fixture for that stays, because it is what stops this widening from swallowing the first shape. */
    || new RegExp('\\bfrom\\s+(' + OWNER_REPO + ')\\s+commit\\b').exec(t)
    || new RegExp('\\bfrom\\s+(' + OWNER_REPO + ')\\s+[0-9a-f]{7,40}\\b').exec(t);
  if (!m) return null;
  /* A PATH IS NOT A REPOSITORY. Measured 2026-12-30 on lucid-android-v1.9.95: its body says the build is
     "kept here as evidence for the release-identity rule in tools/release/gate-lessons.md", the reader took
     "tools/release" as an owner/repo, asked whether that repository has the commit, and failed the release with
     "that repository does not have it" - an accusation about a repository that does not exist, aimed at a body
     that was right. An owner/repo token in these bodies is followed by a space, a full stop or the end of the
     line; a token followed by another slash is the first two segments of a path. */
  if (m.index !== undefined) {
    const after = t.slice(m.index + m[0].length);
    if (after.startsWith('/')) return null;
  }
  if (String(m[1]).split('/')[1].includes('.')) return null;
  return m[1];
}

/* THE SHAPE THE READER CANNOT PARSE, WHICH IS NOT THE SAME AS A BODY THAT NAMES NOTHING. This is the rule for the
   next shape after the four above: a body is written by whichever workflow wrote it, so the reader must recognise
   every shape the fleet actually emits and, when it meets one it does not know, say "cannot parse" rather than
   conclude "names nothing". A body that names no repository and a body whose repository this reader cannot read are
   different facts, and only one of them is the body's fault. */
export function repoLikeToken(body) {
  const OWNER_REPO = '[A-Za-z0-9_-]+(?:\\.[A-Za-z0-9_-]+)*\\/[A-Za-z0-9_-]+(?:\\.[A-Za-z0-9_-]+)*';
  const t = String(body || '');
  const m = new RegExp('\\b(' + OWNER_REPO + ')\\b').exec(t);
  if (!m) return null;
  /* A FILE PATH IS NOT A REPOSITORY EITHER. Measured 2026-12-30 on setup-kit-v14: its body names host/SetupForm.cs
     and host/Program.cs, and "host/SetupForm.cs" was read as a repository this reader cannot place - which turned
     a recorded absent commit into could-not-look. A repository token is followed by a space, a full stop or the
     end of the line, and its second segment is not a filename. */
  if (t.slice(m.index + m[0].length).startsWith('/')) return null;
  if (m[1].split('/')[1].includes('.')) return null;
  return m[1];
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

/* THE RECORD IS A FUNCTION OF THE TAGS THAT EXIST, NOT OF READINGS THAT HAPPENED.
   Measured 2026-12-30 at 15:28Z: 2262 tags, 2164 releases, and the recorded set carried 1478 debt lines and 267
   seen lines - 1745 lines seeded from reads that had each stopped somewhere different. The run then printed
   "1482 historical bodies name no commit against 1478 recorded": four over, so the denominator moved with the
   numerator, and 77 pre-rule tags were reported as a "recording gap", a third state that is neither debt nor a
   body to repair. All three are the same fault: the record was a log of what somebody had managed to read, not a
   statement about the tags that are there.

   So the record is derived. Every tag in the tag list is one line: "seen" when its release body names a commit,
   "debt" when it does not - and a tag with no release at all is debt too, because a tag that carries no body has
   no body naming its commit, and "no release" cannot be a third state either. There is nothing else: no gap, no
   unrecorded set, no category that exists only because a read was short.

   N and M are both derived from that: M is the number of tags, N is the number of them that name no commit. The
   recorded file is the ceiling N may not exceed, so a tag that appears with a body naming nothing raises N above
   it and fails, and a line only comes out when the body behind it names a commit. A partial read cannot hide a
   defect in this shape: a tag the read did not reach reads as debt, which can only push N up into the red. */
export function deriveRecord(releases, tags) {
  const byTag = new Map();
  for (const r of releases) {
    if (r.draft === true) continue;
    if (!r.tag_name) continue;
    if (!byTag.has(r.tag_name)) byTag.set(r.tag_name, r);
  }
  const debt = new Set(), seen = new Set(), noRelease = new Set(), emptyBody = new Set();
  for (const tag of tags.keys()) {
    const r = byTag.get(tag);
    if (!r) { debt.add(tag); noRelease.add(tag); continue; }
    if (commitInBody(r.body || '')) seen.add(tag);
    else { debt.add(tag); if (!String(r.body || '').trim()) emptyBody.add(tag); }
  }
  return { debt, seen, noRelease, emptyBody, byTag };
}

/* The record, written from the derivation. One line per tag, sorted, so two runs over the same archive produce
   the same file byte for byte and a diff is a real change rather than a reshuffle. */
export function renderRecord(derived, tags, note) {
  const out = ['# The tags this repository has, one line each, and whether its release body names its commit.',
               '#',
               '# WRITTEN BY tools/release/release-body-commit.mjs --rebuild-record, NEVER BY HAND. It is a function',
               '# of the tag list and the release bodies: "seen" is a tag whose body names a commit, "debt" is a tag',
               '# whose body names none or which has no release at all. There is no third state - a tag that a read',
               '# did not reach is debt, which is the only safe direction for a number that may not grow.',
               '#'];
  if (note) out.push(...note.split('\n').map((l) => '# ' + l), '#');
  const sorted = [...tags.keys()].sort();
  for (const tag of sorted) out.push(`${derived.seen.has(tag) ? 'seen' : 'debt'} ${tag}`);
  return out.join('\n') + '\n';
}

/* The ancestry evidence: one line per release, "<tag> <named commit> <tag commit> YES|NO|ABSENT". It is produced
   by tools/release/ancestry-of-named-commits.sh from the commit graph, because a release list and a tag list can
   say where a tag points but never what that tag's history contains. A line this cannot parse is not an answer:
   it is dropped, and the row it was meant for then reads as not measured. */
export function readAncestry(text) {
  const out = new Map();
  for (const line of String(text).split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const parts = t.split(/\s+/);
    if (parts.length < 4) continue;
    const [tag, named, tagCommit, verdict, repo] = parts;
    if (!/^(YES|NO|ABSENT|OTHER_PRESENT|OTHER_ABSENT|UNKNOWN)$/.test(verdict)) continue;
    out.set(tag, { named, tagCommit, verdict, repo: repo || '' });
  }
  return out;
}

export function judge(releases, tags, ruleFrom = RULE_FROM, now = new Date().toISOString(), ancestry = null) {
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
    if (!other) { rows.push({ tag: r.tag_name, verdict: 'PASS', named, tag_commit: tagCommit, published, why: '' }); continue; }
    /* A BODY NAMING AN EARLIER COMMIT IS LEGITIMATE PROVENANCE. A BODY NAMING ONE THE TAG CANNOT REACH IS A CLAIM
       ABOUT WHERE THE BYTES CAME FROM THAT THE RELEASE ITSELF REFUTES. This row used to be report-only in both
       shapes, so a release could point at code its artifact was never built from and the colour stayed green -
       measured 2026-12-28 on maktab-android-v1.0.1, whose body named 10209ed74699 while its tag landed on a
       commit main gained eleven minutes later. Ancestry is a fact about git and not about the body, so it arrives
       as evidence: YES (the tag's history contains it) stays a report, NO fails, ABSENT fails and says the
       repository does not have the commit, and NO EVIDENCE AT ALL is could-not-look - a check that did not look
       must never share a colour with a check that looked and agreed. */
    const a = ancestry && ancestry.get(r.tag_name);
    if (!a) {
      rows.push({ tag: r.tag_name, verdict: 'NAMED_UNMEASURED', named, tag_commit: tagCommit, published, why: `the body names ${String(named).slice(0, 12)} and the tag points at ${String(tagCommit).slice(0, 12)}; whether the tag's history contains the named commit was not measured` });
      continue;
    }
    if (a.verdict === 'YES') {
      rows.push({ tag: r.tag_name, verdict: 'NAMED_OTHER', named, tag_commit: tagCommit, published, why: `the body names ${String(named).slice(0, 12)}, an earlier commit the tag's history contains, so it is build provenance and not a claim about the tag` });
      continue;
    }
    if (a.verdict === 'NO') {
      rows.push({ tag: r.tag_name, verdict: 'NAMED_UNREACHABLE', named, tag_commit: tagCommit, published, why: `the body names ${String(named).slice(0, 12)} and the tag's history does not contain it - the release points at code these bytes were not built from` });
      continue;
    }
    /* A COMMIT IN ANOTHER REPOSITORY IS NOT A CLAIM ABOUT THIS TAG. The ancestry was asked of the repository the
       body names; a commit that is there is legitimate provenance, and one that is not there is a body naming a
       repository that does not have what it says it has. */
    if (a.verdict === 'OTHER_PRESENT') {
      rows.push({ tag: r.tag_name, verdict: 'NAMED_OTHER_ELSEWHERE', named, tag_commit: tagCommit, published, why: `the body names ${String(named).slice(0, 12)} in ${a.repo || 'another repository'}, and that repository has it - the commit is not in this release's repository, and the body says so` });
      continue;
    }
    if (a.verdict === 'OTHER_ABSENT') {
      rows.push({ tag: r.tag_name, verdict: 'NAMED_FOREIGN_ABSENT', named, tag_commit: tagCommit, published, why: `the body names ${String(named).slice(0, 12)} in ${a.repo || 'another repository'} and that repository does not have it` });
      continue;
    }
    if (a.verdict !== 'ABSENT') {
      rows.push({ tag: r.tag_name, verdict: 'NAMED_UNMEASURED', named, tag_commit: tagCommit, published, why: `the body names ${String(named).slice(0, 12)} and the repository ${a.repo || 'the body names'} could not answer whether it has that commit` });
      continue;
    }
    /* A BODY THAT CARRIES AN owner/repo TOKEN THIS READER CANNOT READ IS NOT A BODY THAT NAMES NOTHING. It is a
       shape nobody taught the reader, and the honest verdict is could-not-look - not a failure laid at the body's
       door, and not a pass either. Add the shape to repoInBody and a fixture, and the row becomes measurable. */
    const token = repoInBody(r.body || '') ? null : repoLikeToken(r.body || '');
    if (token) {
      rows.push({ tag: r.tag_name, verdict: 'REPO_UNPARSED', named, tag_commit: tagCommit, published, why: `the body carries ${token} and this reader cannot read which repository that is, so whether the commit is there was not measured - teach repoInBody the shape rather than reading the body as naming none` });
      continue;
    }
    rows.push({ tag: r.tag_name, verdict: 'NAMED_ABSENT', named, tag_commit: tagCommit, published, why: `the body names ${String(named).slice(0, 12)}, which this repository does not have` });
  }
  return rows;
}

/* THE COMMITS THE REPOSITORY NO LONGER HAS. A body that names a commit this repository does not have is not
   automatically a defect: main's history was rewritten on 2026-12-24, and a body written before it can name a
   commit the rewrite deleted, with nothing to repair. Those are recorded here with the reason, one per line, and
   the set may only shrink - the same ratchet as the debt. A recorded tag whose row is no longer ABSENT is named
   so its line can be removed, and a recorded tag this run was not given is named as not read. An ABSENT row that
   is NOT recorded is a body naming a commit that cannot be placed at all: it carries no repository, this one does
   not have it, and whether it exists anywhere was not measured - so it is a FAIL that says what to fix (name the
   repository) rather than a fact about the past. */
export function readAbsent(text) {
  const out = new Map();
  for (const line of String(text).split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const m = /^(\S+)[\t ]+(.+)$/.exec(t);
    if (!m) { out.set(t, ''); continue; }
    out.set(m[1], m[2].trim());
  }
  return out;
}

export function applyRecordedAbsent(rows, recorded) {
  const amended = [];
  const notRead = [];
  for (const r of rows) {
    if (r.verdict !== 'NAMED_ABSENT') continue;
    if (recorded.has(r.tag)) { r.verdict = 'NAMED_ABSENT_RECORDED'; r.recordedWhy = recorded.get(r.tag) || ''; }
    else r.verdict = 'NAMED_UNPLACED';
  }
  const read = new Set(rows.map((r) => r.tag));
  for (const tag of recorded.keys()) {
    const row = rows.find((r) => r.tag === tag);
    if (!row) { notRead.push(tag); continue; }
    if (row.verdict !== 'NAMED_ABSENT_RECORDED') amended.push({ tag, verdict: row.verdict });
  }
  return { amended, notRead };
}

/* A RECORDED EXCEPTION THAT IS NOT "NO COMMIT AT ALL". The exceptions file was written for bodies that will never
   name a commit, and two of the nine failures measured on 2026-12-28 are a different fact: the body DOES name a
   commit, and the release cannot be reconciled with it - two legs cut from two different commits under one tag, or a
   tag that cannot reach the commit the body names. Neither is repairable by editing the body (naming one leg's
   commit as the release's would be worse than the red), so each is recorded with its reason and stops being a red.
   An unrecorded unreachable body stays a red: recording is how a person takes responsibility for it, not how the
   check learns to look away. */
export function applyRecordedUnreachable(rows, exceptions) {
  const recorded = new Map((exceptions || []).map((e) => [e.tag, e.why || '']));
  for (const r of rows) {
    if (r.verdict !== 'NAMED_UNREACHABLE') continue;
    if (recorded.has(r.tag)) { r.verdict = 'NAMED_UNREACHABLE_RECORDED'; r.recordedWhy = recorded.get(r.tag); }
  }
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

/* What the run says about the record, and whether the debt grew.
   Both sides are sets of tags, so every difference between them has a name: a tag that joined the debt, a tag
   recorded with a commit whose body lost it, a line whose body now names a commit, and a line for a tag that no
   longer exists. The count is the size of the derived set, which is what "N of M" reports. */
export function judgeRecord(derived, history, tags, publishedByTag = null, floorAsOf = null) {
  const debtNow = derived.debt;
  const recorded = new Set(history.debt);
  const seenAtSeed = new Set(history.seen);
  /* Joined: a tag whose body names no commit that the record has never heard of. A tag created after the record
     was written, or a line somebody deleted to make the number fall. */
  const joined = [...debtNow].filter((t) => !recorded.has(t) && !seenAtSeed.has(t));
  /* A DECLARED FLOOR WITH A DATE, AND ONLY A TAG MINTED AFTER IT MAY ADD DEBT. The historical count cannot reach
     zero until history is rewritten, so a comparison against it alone is a red nobody can clear and therefore a
     red nobody reads. The floor is the count as of the commit that closed the writers; what the ratchet actually
     guards is that no tag published after that date joins the debt. Those are named one line each; anything older
     that joins is inside the floor and is counted, not failed. */
  const afterFloor = (t) => {
    if (!floorAsOf || !publishedByTag) return true;
    const at = publishedByTag.get(t);
    if (!at) return true;   // an unknown publish date is not evidence that it is old
    return String(at) >= String(floorAsOf);
  };
  const joinedPostFloor = joined.filter(afterFloor);
  const joinedPreFloor = joined.filter((t) => !afterFloor(t));
  /* Regressed: a tag recorded WITH a commit whose body no longer names one. It was not debt then and it is not a
     new tag now, and it must not be able to slip in through the seen half. */
  const regressed = [...debtNow].filter((t) => seenAtSeed.has(t));
  /* Amended: recorded debt whose body now names a commit. Removing its line is how the shrink is recorded, and it
     can only be claimed for a tag that still exists - a tag that was deleted is a different sentence. */
  const amended = [...recorded].filter((t) => !debtNow.has(t) && tags.has(t));
  /* Stale: a line for a tag the repository no longer has. Named, never silently dropped: a line that stays for a
     deleted tag keeps the ceiling higher than the archive and hides the next real growth. */
  const stale = [...recorded, ...seenAtSeed].filter((t) => !tags.has(t));
  return {
    count: debtNow.size, recorded: recorded.size, seen: seenAtSeed.size, tags: tags.size,
    joined, joinedPostFloor, joinedPreFloor, regressed, amended, stale,
    /* Growth is a POST-FLOOR tag joining the debt, or a recorded body losing its commit. A count that rose
       because an old body was found is a fact about the record, not a regression in the tree. */
    grew: joinedPostFloor.length + regressed.length > 0,
    floorAsOf,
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
  /* THE FLOOR CARRIES THE COMMIT IT WAS TAKEN AT, so the number reads as a decision with a date rather than as an
     accusation. A debt with a date is something a person decided; a bare count is something nobody owns. */
  const f = d.floor || null;
  if (f) {
    for (const k of ['count', 'as_of', 'commit']) {
      if (!(k in f)) throw new Error(`the floor names no ${k}`);
    }
    if (!/^[0-9a-f]{7,40}$/.test(String(f.commit))) throw new Error('the floor\'s commit is not a sha');
    if (!Number.isInteger(f.count) || f.count < 0) throw new Error('the floor\'s count is not a count');
  }
  return { recordedAt: d.recorded_at, count: d.post_cut_off_bodies_naming_nothing, releasesRead: d.releases_read,
           why: d.why || '', floor: f ? { count: f.count, asOf: f.as_of, commit: f.commit } : null };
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
  /* PUBLISHED RELEASES, BECAUSE A DRAFT IS NOT PART OF THE ARCHIVE. A draft has no tag and its body is not written
     until it publishes, and the draft janitor deletes the superseded ones, so counting drafts made the archive
     look smaller every time one was cleaned up. */
  const read = rows.filter((r) => r.verdict !== 'DRAFT').length;
  const rowByTag = new Map(rows.map((r) => [r.tag, r]));
  return {
    fails, count, read,
    baselineCount: baseline.count, baselineRead: baseline.releasesRead, recordedAt: baseline.recordedAt,
    /* A SLICE CANNOT PROVE AN ARCHIVE DID NOT GROW. The same defect that once produced 1,433 AMENDED lines from a
       thirty-release read lives here: fewer releases read than the baseline covered means the count is a floor.
       AND THE NUMBER THIS COMPARES IS PUBLISHED RELEASES, NOT THE LIST LENGTH. Measured 2026-12-30: the baseline
       was recorded from a read of 2203 releases and the next full read was 2164, which read as COULD-NOT-RUN
       "a read that could not see them" for a day. It was drafts. The runs' own summaries show the list at 2237
       with 102 drafts at 07:02Z and 2164 with 20 drafts at 15:28Z, while published releases went 2135 to 2144:
       seventy-three draft releases were deleted and nine were published, and no published release disappeared.
       A draft is not judged and carries no tag, so its coming and going must not be able to make the archive look
       smaller than it is. So the baseline records the published count and this compares against that. */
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
      const state = !row ? 'not read' : ((row.verdict === 'FAIL' || row.verdict === 'NAMED_UNREACHABLE_RECORDED') ? 'standing' : 'amended');
      return { ...e, state };
    }),
    staleException: (exceptions || []).some((e) => { const r = rowByTag.get(e.tag); return r && r.verdict !== 'FAIL' && r.verdict !== 'NAMED_UNREACHABLE_RECORDED'; }),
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
  /* THE ANCESTRY OF THE NAMED COMMIT, IN ITS FOUR SHAPES. A body naming an EARLIER commit is legitimate
     provenance; a body naming a commit the tag cannot reach is a claim the release itself refutes; a body naming
     a commit the repository does not have is the same claim with nothing behind it; and a run with no ancestry
     evidence measured none of it, so it must not report or pass any of them. */
  const ev = (v) => new Map([['v1', { named: D, tagCommit: C, verdict: v }]]);
  r = judge([rel('v1', 'built from commit ' + D, now)], tags, RULE_FROM, now, ev('YES'));
  want(r[0].verdict === 'NAMED_OTHER' && /earlier commit the tag's history contains/.test(r[0].why), 'a named commit the tag history contains stays a report');
  r = judge([rel('v1', 'built from commit ' + D, now)], tags, RULE_FROM, now, ev('NO'));
  want(r[0].verdict === 'NAMED_UNREACHABLE' && /does not contain it/.test(r[0].why), 'a named commit the tag cannot reach fails, and says the bytes were not built from it');
  r = judge([rel('v1', 'built from commit ' + D, now)], tags, RULE_FROM, now, ev('ABSENT'));
  want(r[0].verdict === 'NAMED_ABSENT' && /does not have/.test(r[0].why), 'a named commit the repository does not have fails, and says so');
  r = judge([rel('v1', 'built from commit ' + D, now)], tags);
  want(r[0].verdict === 'NAMED_UNMEASURED', 'with no ancestry evidence the row is could-not-look, never a report and never a pass');
  const A = readAncestry('v1 ' + C + ' ' + D + ' YES\n# a comment\nv2 ' + C + ' ' + D + ' NO\nv3 ' + C + '\nv4 ' + C + ' ' + D + ' MAYBE\n');
  want(A.size === 2 && A.get('v1').verdict === 'YES' && A.get('v2').verdict === 'NO', 'the ancestry evidence is read, and a line it cannot parse is not an answer');

  /* A SHELL BUILD ID IS NOT A COMMIT. Measured 2026-12-28 on six releases whose bodies say "built from the shell
     <12 hex>" and later "Built by linux <40 hex>": the reader reported the build id, and every one of those
     releases' own build-identity documents name the 40 hex as source_commit and the tag as that same commit. */
  want(commitInBody('built from the shell 2445d078bfdd that https://x.pages.dev was serving. Built by linux ' + C + '; windows ' + C) === C,
    'the shell build id is not read as the commit, and the full sha in the same body is');
  want(commitInBody('built from the shell 2445d078bfdd and nothing else') === null,
    'a body that names only a shell build names no commit at all');
  want(commitInBody('build v2445d078bfdd for ' + C) === C, 'a full sha wins over a shorter unmarked id');
  want(commitInBody('built at commit ' + C) === C, 'a marked full sha is still read');
  want(repoInBody('provenance: published from commit ' + C + ' in aethongroup/eon.') === 'aethongroup/eon', 'the repository a body names is read');
  want(repoInBody('published from commit ' + C + '.') === null, 'a body that names no repository is told apart from one that does');
  want(repoInBody('packed from aethongroup/forge at ' + C + '.') === 'aethongroup/forge', 'a body that says "from <owner>/<repo> at <sha>" names its repository too');
  want(repoInBody('LUCID for Windows 1.10.161, built at commit ' + C + ' on a GitHub runner') === null, 'prose that says "built at commit" names no repository, so the second shape cannot swallow it');
  want(repoInBody('kept as evidence for the rule in tools/release/gate-lessons.md') === null, 'a path is not a repository - "in tools/release/gate-lessons.md" names no repository, so no release is failed over it');
  want(repoLikeToken('names host/SetupForm.cs and host/Program.cs') === null, 'a file path is not a repository, so a recorded absent commit does not become could-not-look');
  want(repoLikeToken('in aethongroup/eon') === 'aethongroup/eon', 'and a real owner/repo is still read as one');
  want(repoInBody('FORGE web tree, build forge-vf17b3cd (page from aethongroup/forge ' + C + ')') === 'aethongroup/forge', 'a body that says "from <owner>/<repo> <sha>" names its repository - the third shape, measured on forge-web-vf17b3cd');
  want(repoInBody('from aethongroup/eon commit b36f1a0') === 'aethongroup/eon', 'a body that says "from <owner>/<repo> commit <sha>" names its repository - the fourth shape, measured on eon-web-v1.12.11');
  want(repoInBody('EON desktop 1.12.23, built from the shell e0c941ba that the site was serving; built by linux ' + C) === null, 'a body naming a commit and a shell build but no repository still names none');
  want(repoLikeToken('packed somewhere in aethongroup/forge by hand') === 'aethongroup/forge' && repoInBody('packed somewhere in aethongroup/forge by hand') === 'aethongroup/forge', 'a body whose repository the reader can read is not reported as unparsed');
  want(repoLikeToken('no repository token at all here') === null, 'a body with no owner/repo token at all is a body that names none');

  /* THE FOUR VERDICTS THE ANCESTRY CAN RETURN BESIDES YES AND NO, and the recorded set that keeps a rewrite
     casualty from reding forever without turning a body that names nowhere into a fact about the past. */
  const ev2 = (v, repo) => new Map([['v1', { named: D, tagCommit: C, verdict: v, repo: repo || '' }]]);
  r = judge([rel('v1', 'built from commit ' + D + ' in aethongroup/eon', now)], tags, RULE_FROM, now, ev2('OTHER_PRESENT', 'aethongroup/eon'));
  want(r[0].verdict === 'NAMED_OTHER_ELSEWHERE', 'a commit another repository has, named with its repository, is a report');
  r = judge([rel('v1', 'built from commit ' + D + ' in aethongroup/eon', now)], tags, RULE_FROM, now, ev2('OTHER_ABSENT', 'aethongroup/eon'));
  want(r[0].verdict === 'NAMED_FOREIGN_ABSENT', 'a repository the body names that does not have the commit fails');
  r = judge([rel('v1', 'built from commit ' + D, now)], tags, RULE_FROM, now, ev2('UNKNOWN'));
  want(r[0].verdict === 'NAMED_UNMEASURED', 'a repository that could not answer is could-not-look, not a fact');
  const rowsAbsent = judge([rel('v1', 'built from commit ' + D, now)], tags, RULE_FROM, now, ev2('ABSENT'));
  const rec = applyRecordedAbsent(rowsAbsent, readAbsent('v1\tcommit 5389d5662 does not survive the rewrite\n'));
  want(rowsAbsent[0].verdict === 'NAMED_ABSENT_RECORDED' && /survive the rewrite/.test(rowsAbsent[0].recordedWhy), 'a recorded absent body is debt, with its reason kept');
  const rowsUnrec = judge([rel('v1', 'built from commit ' + D, now)], tags, RULE_FROM, now, ev2('ABSENT'));
  applyRecordedAbsent(rowsUnrec, new Map());
  want(rowsUnrec[0].verdict === 'NAMED_UNPLACED', 'an unrecorded absent body is a FAIL that says to name the repository');
  const rowsAmended = judge([rel('v1', 'built from commit ' + D, now)], tags, RULE_FROM, now, ev2('YES'));
  { const rr = [{ tag: 'v1', verdict: 'NAMED_UNREACHABLE', why: 'x' }];
    applyRecordedUnreachable(rr, [{ tag: 'v1', why: 'two legs, one tag' }]);
    want(rr[0].verdict === 'NAMED_UNREACHABLE_RECORDED' && rr[0].recordedWhy === 'two legs, one tag', 'an unreachable body recorded with its reason is debt, and keeps the reason');
    const r2 = [{ tag: 'v1', verdict: 'NAMED_UNREACHABLE', why: 'x' }];
    applyRecordedUnreachable(r2, []);
    want(r2[0].verdict === 'NAMED_UNREACHABLE', 'an unreachable body nobody recorded stays a red');
    const dd2 = judgeDebt([{ tag: 'v1', verdict: 'NAMED_UNREACHABLE_RECORDED', published: '2026-01-01T00:00:00Z' }], { count: 0, releasesRead: 1, recordedAt: '2026-12-01T00:00:00Z' }, [{ tag: 'v1', why: 'two legs, one tag' }]);
    want(dd2.exceptions[0].state === 'standing' && !dd2.staleException, 'a recorded unreachable exception is standing, not stale');
    const dd3 = judgeDebt([{ tag: 'v1', verdict: 'NAMED_OTHER', published: '2026-01-01T00:00:00Z', named: 'a'.repeat(40) }], { count: 0, releasesRead: 1, recordedAt: '2026-12-01T00:00:00Z' }, [{ tag: 'v1', why: 'two legs, one tag' }]);
    want(dd3.staleException, 'a recorded exception whose release no longer has the problem is named stale, so the hole cannot become permanent');
  }
  const am = applyRecordedAbsent(rowsAmended, readAbsent('v1\tgone\n'));
  want(am.amended.length === 1 && am.amended[0].verdict === 'NAMED_OTHER', 'a recorded tag that is no longer absent is named so its line can be removed');
  const nr = applyRecordedAbsent([], readAbsent('v9\tgone\n'));
  want(nr.notRead.length === 1, 'a recorded tag this run was not given is named as not read');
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

  /* THE RECORD IS A SET OF TAGS, SO EVERY DIFFERENCE BETWEEN IT AND THE TAGS THAT EXIST HAS A NAME.
     These cases are the four edges of that: a tag that joined the debt, a tag recorded with a commit whose body
     lost it, a line whose body now names a commit, and a line for a tag the repository no longer has. The counts
     are the sizes of the derived sets, which is what makes "N of M" derived on both sides. */
  const H3 = readHistory('debt a-v1\ndebt b-v1\nseen c-v1\n');
  const T3 = new Map([['a-v1', C], ['b-v1', D], ['c-v1', C], ['d-v1', D]]);
  const mkRec = (debtTags, seenTags) => ({ debt: new Set(debtTags), seen: new Set(seenTags), noRelease: new Set(), emptyBody: new Set() });
  const h3 = judgeRecord(mkRec(['a-v1', 'b-v1', 'c-v1', 'd-v1'], []), H3, T3);
  want(h3.count === 4 && h3.recorded === 2 && h3.grew && h3.joined.length === 1 && h3.joined[0] === 'd-v1', 'a tag whose body names no commit and that the record has never heard of joined the debt, and the count grew by it');
  want(h3.regressed.length === 1 && h3.regressed[0] === 'c-v1' && !h3.joined.includes('c-v1'), 'and a tag recorded WITH a commit whose body lost it is named as a regression, not as a tag that joined the debt');
  const h4 = judgeRecord(mkRec(['a-v1'], []), H3, T3);
  want(h4.count === 1 && h4.recorded === 2 && !h4.grew && h4.amended.length === 1 && h4.amended[0] === 'b-v1', 'a recorded debt line whose body now names a commit is an amendment, and removing it is the shrink');
  const h5 = judgeRecord(mkRec(['a-v1', 'gone-v1'], []), readHistory('debt a-v1\ndebt gone-v1\n'), T3);
  want(h5.stale.length === 1 && h5.stale[0] === 'gone-v1' && h5.count === 2, 'a line for a tag the repository no longer has is named stale, and is not counted as amended');
  const h6 = judgeRecord(mkRec(['a-v1'], []), H3, T3);
  want(!h6.stale.length, 'a tag that still exists is never reported stale');
  /* GROWTH ON ITS OWN, WITH NOBODY JOINING: a recorded body that loses its commit. Without this case the floor
     change could have dropped the regression term and every fixture would still have passed, because the joined
     half was never empty in the cases above. */
  const h7 = judgeRecord(mkRec(['a-v1', 'c-v1'], []), H3, T3);
  want(h7.grew && h7.regressed.length === 1 && h7.joinedPostFloor.length === 0, 'a body that loses its commit is growth on its own, with no tag joining the debt');
  /* THE FLOOR DECIDES WHICH TAG IS THE RATCHET'S BUSINESS. The same tag, the same record, and the floor moved by a
     day: after it, a join is the finding; before it, the join is counted and not failed. */
  const PF = new Map([['a-v1', '2026-12-01T00:00:00Z'], ['b-v1', '2026-12-01T00:00:00Z'], ['c-v1', '2026-12-01T00:00:00Z'], ['d-v1', '2027-01-02T06:00:00Z']]);
  const h8 = judgeRecord(mkRec(['a-v1', 'b-v1', 'd-v1'], []), H3, T3, PF, '2027-01-02T00:00:00Z');
  want(h8.joinedPostFloor.includes('d-v1') && h8.grew, 'a tag published after the floor is the join the ratchet guards');
  const h9 = judgeRecord(mkRec(['a-v1', 'b-v1', 'd-v1'], []), H3, T3, PF, '2027-01-03T00:00:00Z');
  want(h9.joinedPreFloor.includes('d-v1') && !h9.grew, 'the same tag inside the floor is counted and not failed');
  /* THE DERIVATION ITSELF: every tag lands in exactly one of the two halves, and a tag with no release is debt. */
  const D1 = deriveRecord([
    { tag_name: 'x-v1', body: 'Built from ' + C + ', audited before publication: nothing.' },
    { tag_name: 'y-v1', body: 'version 1.0.155 and build vcfbb1ee' },
    { tag_name: 'z-v1', body: 'a body with no id at all' },
    { tag_name: 'draft-v1', draft: true, body: '' },
  ], new Map([['x-v1', C], ['y-v1', D], ['z-v1', C], ['w-v1', D]]));
  want(D1.seen.size === 1 && D1.seen.has('x-v1'), 'the derivation reads a body that names a commit as seen');
  want(D1.debt.size === 3 && D1.debt.has('y-v1') && D1.debt.has('z-v1') && D1.debt.has('w-v1'), 'and a body naming no commit, an empty body and a tag with no release all land in debt - there is no third half');
  want(D1.noRelease.size === 1 && D1.noRelease.has('w-v1'), 'the tags with no release at all are counted apart, so the number can be read');
  want(!D1.debt.has('draft-v1') && !D1.seen.has('draft-v1'), 'a draft is in neither half, because a draft has no tag to be in the tag list');
  const rendered = renderRecord(D1, new Map([['x-v1', C], ['y-v1', D], ['z-v1', C], ['w-v1', D]]), 'a note');
  want(/^seen x-v1$/m.test(rendered) && /^debt w-v1$/m.test(rendered) && /^# a note$/m.test(rendered), 'the record renders one line per tag, and the note it is given');
  want(rendered.trim().split('\n').filter((l) => !l.startsWith('#')).length === 4, 'the rendered record has exactly one line per tag and nothing else');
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
  /* And a draft is counted, named, and never a failure of any kind. */
  const dr = judge([{ tag_name: 'v5', body: 'no commit named', draft: true }], tags);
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
  /* --emit-ancestry prints ONLY the queries, because its output is fed to a script that reads every line. The
     narration below is for a person reading a run, and a line of it in the query file would become a query. */
  if (!argv.includes('--emit-ancestry')) {
    const shown = [...ruleFrom.entries()].sort((a, b) => a[1] < b[1] ? -1 : 1).slice(0, 6).map(([f, d]) => `${f} from ${d}`).join(', ');
    console.log(`cut-offs: ${ruleFrom.size} family/families, each from its own first body that names a commit (${shown}${ruleFrom.size > 6 ? ', ...' : ''}); a family with none is judged from now`);
    console.log('why derived and not read from git: main\'s history was rewritten on 2026-12-24 - every writer file shows the same commit as the one that added it - so the repository cannot say when the commit sentence started being written');
  }
}

/* THE QUERIES THE COMMIT GRAPH HAS TO ANSWER, so the ancestry can be measured before anything is judged. One
   line per release whose body names a commit other than its tag's: the tag, the commit the body names, the
   commit the tag points at. */
if (argv.includes('--emit-ancestry')) {
  const need = judge(releases, tags, ruleFrom).filter((r) => r.verdict === 'NAMED_UNMEASURED');
  const byTag = new Map(releases.map((r) => [r.tag_name, r]));
  for (const r of need) {
    /* THE FOURTH FIELD IS THE REPOSITORY THE BODY NAMES, or empty when it names none: the ancestry question is
       asked of the repository that owns the commit, and a body that names no repository has to be told apart from
       one that names this repository. */
    const repo = repoInBody((byTag.get(r.tag) || {}).body || '') || '';
    console.log(`${r.tag}\t${r.named}\t${r.tag_commit}\t${repo}`);
  }
  if (!need.length) console.error('no release names a commit other than its tag\'s, so there is nothing to place in a history');
  process.exit(0);
}
const historyPath = arg('history') || new URL('./release-body-commit.history.txt', import.meta.url).pathname;
/* THE READINGS LIVE IN THEIR OWN FILE, BECAUSE A READING IS NOT A TAG. They were appended to the history
   file until 2026-12-30, which made the denominator of "N of M" a log: M grew with every reading because
   readings and tags shared a file. Measured that day - 1,822 lines, three readings added in one day, M
   2227 -> 2234 -> 2237 while N held at 126. The tag list keeps the tags, one line each, written once, and
   M is its line count; the readings may grow here for ever without touching it. */
const seriesPath = arg('series') || new URL('./release-body-commit.series.txt', import.meta.url).pathname;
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
/* THE EVIDENCE, IF ANY. A missing file is not an empty one: an empty ancestry file reads every row as not
   measured, which is what it is, and a missing one is a caller that never asked the question. Both end the same
   way - could-not-look - and neither is allowed to look like a pass. */
const ancestryPath = arg('ancestry');
let ancestry = null;
if (ancestryPath) {
  try { ancestry = readAncestry(readFileSync(ancestryPath, 'utf8')); } catch (e) {
    console.log('COULD-NOT-RUN: the ancestry evidence could not be read (' + ancestryPath + ': ' + e.message + '), so whether a tag\'s history contains the commit its body names was not measured');
    process.exit(3);
  }
}
const rows = judge(releases, tags, ruleFrom, new Date().toISOString(), ancestry);
/* THE RECORD, DERIVED FROM THE TAGS THAT EXIST. This is the only place the debt count comes from; the recorded
   file is a ceiling to compare it with, never the source of the number. */
const derived = deriveRecord(releases, tags);
/* --rebuild-record writes the record from that derivation and stops. It is a separate mode because it changes a
   file that 1478 debt lines were hand-seeded into: a rebuild is a deliberate act with its own commit, and the
   run that follows it is what proves the rebuild was complete. */
if (argv.includes('--rebuild-record')) {
  const note = arg('note') || '';
  const body = renderRecord(derived, tags, note);
  try { writeFileSync(historyPath, body); } catch (e) {
    console.log(`COULD-NOT-RUN: the record could not be written (${historyPath}: ${e.message})`); process.exit(3);
  }
  console.log(`rebuild: wrote ${tags.size} line(s) to ${historyPath} - ${derived.seen.size} seen, ${derived.debt.size} debt`);
  console.log(`rebuild: of the debt, ${derived.noRelease.size} tag(s) have no release at all and ${derived.emptyBody.size} have a release with an empty body`);
  console.log(`rebuild: N of M is ${derived.debt.size} of ${tags.size}`);
  process.exit(0);
}
/* THE RECORDED ABSENT SET. A body naming a commit main's 2026-12-24 rewrite deleted has nothing to repair, so it
   is recorded with its reason and may only shrink. A missing file makes the check STRICTER, never greener: every
   such row is then a FAIL that names what to fix. */
const absentPath = arg('absent') || new URL('./release-body-commit.absent.txt', import.meta.url).pathname;
let absent = new Map();
let absentReadable = true;
try { absent = readAbsent(readFileSync(absentPath, 'utf8')); } catch (e) { absentReadable = false; }
const recordedAbsent = applyRecordedAbsent(rows, absent);
const recordedUnreachable = applyRecordedUnreachable(rows, exceptions);
const publishedByTag = new Map(releases.filter((r) => r && r.tag_name).map((r) => [r.tag_name, r.published_at || r.created_at || '']));
const debt = judgeRecord(derived, history, tags, publishedByTag, baseline.floor ? baseline.floor.asOf : null);
const count = (v) => rows.filter((x) => x.verdict === v).length;
const bad = rows.filter((x) => x.verdict === 'FAIL' || x.verdict === 'UNRESOLVED' || x.verdict === 'NAMED_UNREACHABLE' || x.verdict === 'NAMED_ABSENT' || x.verdict === 'NAMED_FOREIGN_ABSENT' || x.verdict === 'NAMED_UNPLACED');
/* A RECORDED UNREACHABLE BODY IS DEBT, AND THE EXIT CODE USED TO COUNT IT AS A FAILURE. The row is converted to
   NAMED_UNREACHABLE_RECORDED by applyRecordedUnreachable and the ancestry line calls it "recorded (debt)", but
   reach still included it, so every run stayed red on rows that are recorded with their reason and cannot be
   repaired by editing a body. Measured 2026-12-30: three such rows have been recorded since 2026-12-28, which is
   why every run since then failed whatever else it found. The unrecorded ones stay in reach, and they stay red. */
const reach = count('NAMED_UNREACHABLE') + count('NAMED_ABSENT') + count('NAMED_FOREIGN_ABSENT') + count('NAMED_UNPLACED');
const drafts = rows.filter((x) => x.verdict === 'DRAFT');
const other = rows.filter((x) => x.verdict === 'NAMED_OTHER');
if (argv.includes('--json')) console.log(JSON.stringify({ rows, counts: { pass: count('PASS'), fail: count('FAIL'), named_other: count('NAMED_OTHER'), unresolved: count('UNRESOLVED'), draft: count('DRAFT'), legacy: count('LEGACY') } }, null, 2));
else {
  for (const b of rows.filter((x) => x.verdict === 'UNRESOLVED')) console.log(`FAIL: ${b.tag}: ${b.why}`);
  for (const o of other) console.log(`NAMED_OTHER: ${o.tag}: body says ${o.named.slice(0, 12)}, tag is ${String(o.tag_commit).slice(0, 12)} - the tag's history contains it, so it is build provenance`);
  for (const o of rows.filter((x) => x.verdict === 'NAMED_OTHER_ELSEWHERE')) console.log(`NAMED_OTHER: ${o.tag}: ${o.why}`);
  for (const o of rows.filter((x) => x.verdict === 'NAMED_UNREACHABLE')) console.log(`FAIL: ${o.tag}: ${o.why}`);
  for (const o of rows.filter((x) => x.verdict === 'NAMED_FOREIGN_ABSENT')) console.log(`FAIL: ${o.tag}: ${o.why}`);
  for (const o of rows.filter((x) => x.verdict === 'NAMED_UNREACHABLE_RECORDED')) console.log(`recorded unreachable: ${o.tag}: ${o.why}; recorded because ${o.recordedWhy}`);
  for (const o of rows.filter((x) => x.verdict === 'NAMED_UNPLACED')) console.log(`FAIL: ${o.tag}: ${o.why} - it names no repository, so whether that commit exists anywhere was not measured, and a commit named in a body must carry its repository when it lives elsewhere`);
  for (const o of rows.filter((x) => x.verdict === 'NAMED_ABSENT_RECORDED')) console.log(`recorded absent: ${o.tag}: ${o.why}; recorded because ${o.recordedWhy}`);
  for (const o of rows.filter((x) => x.verdict === 'NAMED_UNMEASURED')) console.log(`COULD-NOT-LOOK: ${o.tag}: ${o.why}`);
  console.log(`SUMMARY: ${releases.length} releases read, ${count('PASS')} pass, ${count('FAIL')} fail, ${count('NAMED_OTHER')} named another commit, ${count('UNRESOLVED')} unresolved, ${count('DRAFT')} draft (not judged), ${count('LEGACY')} legacy (published before their own family\'s cut-off)`);
  if (count('NAMED_OTHER') || reach || count('NAMED_UNMEASURED') || count('NAMED_ABSENT_RECORDED')) {
    console.log(`named-commit ancestry: ${count('NAMED_OTHER')} reachable (report only), ${count('NAMED_OTHER_ELSEWHERE')} in another repository that has it (report only), ${count('NAMED_UNREACHABLE')} not reachable (fail), ${count('NAMED_UNREACHABLE_RECORDED')} not reachable and recorded (debt), ${count('NAMED_FOREIGN_ABSENT')} missing from the repository the body names (fail), ${count('NAMED_UNPLACED')} unplaceable and unrecorded (fail), ${count('NAMED_ABSENT_RECORDED')} absent and recorded (debt), ${count('NAMED_UNMEASURED')} not measured (could-not-look)`);
  }
  if (!absentReadable) console.log(`the recorded absent set could not be read (${absentPath}), so every body naming a commit this repository does not have is a FAIL this run - a missing file makes this stricter, never greener`);
  else console.log(`commits this repository no longer has: ${count('NAMED_ABSENT_RECORDED')} of ${absent.size} recorded`);
  for (const a of recordedAbsent.amended) console.log(`RECORDED ABSENT AMENDED: ${a.tag} now reads ${a.verdict}, so remove its line from ${absentPath.split('/').pop()} - the set may only shrink`);
  if (recordedAbsent.notRead.length) console.log(`RECORDED ABSENT NOT READ: ${recordedAbsent.notRead.length} recorded tag(s) are not in the releases this run was given (first: ${recordedAbsent.notRead.slice(0, 5).join(', ')})`);
  {
    const fam = new Map();
    for (const b of bad) {
      const f = familyOfTag(b.tag);
      fam.set(f, (fam.get(f) || 0) + 1);
    }
    const list = [...fam.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    console.log(`reds by family: ${list.length ? list.map(([f, n]) => `${f} ${n}`).join(', ') : 'none'}`);
  }
  /* N OF M, BOTH DERIVED. M is the tags this repository has; N is how many of them carry no commit in their
     release body, counting the tags with no release at all - a tag with no body has no body naming its commit,
     and that is the only other thing a tag can be. The recorded set is printed beside it as the ceiling, because
     a number that only shrinks is only a ratchet if the number it may not exceed is on the same line. */
  console.log(`historical bodies naming no commit: ${debt.count} of ${debt.tags} tags (${debt.seen} name a commit; of the ${debt.count}, ${derived.noRelease.size} have no release at all and ${derived.emptyBody.size} have an empty body)`);
  console.log(`recorded debt set: ${debt.recorded} line(s) in ${historyPath.split('/').pop()}, recorded with a commit ${debt.seen}`);
  /* THE COUNT BESIDE THE LAST COUNT, so a stale baseline is visible in the output rather than in somebody's memory.
     Measured 2026-12-26: a baseline of 555 was being cited after the number had become 557, and the only way to
     notice was for a reader to re-derive it - which is exactly what a recorded series is for. Nothing here fails
     on the delta: growth is already a FAIL through the rows themselves, and a rule that also failed on its own
     record would go red every time the record was one run behind. */
  {
    /* An old clone has no series file yet and its readings are still inside the history file, so both are
       read: the series file first, and the history file as the fallback that keeps an un-migrated tree honest
       instead of reporting "no reading was ever recorded". */
    let series = [];
    try { series = readFailCounts(readFileSync(seriesPath, 'utf8')); } catch { /* not migrated yet */ }
    if (!series.length) series = readFailCounts(readFileSync(historyPath, 'utf8'));
    const last = series.length ? series[series.length - 1] : null;
    const now = count('FAIL');
    /* THE RUN KEEPS ITS OWN RECORD. This used to end in an instruction to a person - "append this when the reading
       is the one to keep" - and a record that depends on a person is always behind. --record appends the line
       itself, idempotent per count and minute so a re-run of the same reading does not write twice. */
    if (argv.includes('--record')) {
      const nowIso = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
      /* M IS THE TAG SET, NOT THE RELEASE LIST. The tag set is the debt set plus the seen set - one line per
         tag in the history file, written once - so it moves only when a tag is added, which is the event this
         rule exists to catch. The release list was M before, and it grows for reasons that have nothing to do
         with a body naming no commit. */
      /* M IS THE TAG SET, DERIVED, NOT A FILE'S LINE COUNT. The record is a function of the tags that exist, so
         the denominator is the tag list itself: it moves when a tag is added and never because a reading happened. */
      const line = `failcount ${nowIso} ${debt.count} of ${debt.tags}`;
      const sameMinute = last && last.count === now && String(last.at || '').slice(0, 16) === nowIso.slice(0, 16);
      if (sameMinute) console.log(`record: this reading is already the last line of ${seriesPath} (${last.count} at ${last.at}); nothing appended`);
      else {
        try {
          appendFileSync(seriesPath, (readFileSync(seriesPath, 'utf8').endsWith('\n') ? '' : '\n') + line + '\n');
          console.log(`record: appended "${line}" to ${seriesPath}`);
        } catch (e) {
          console.log(`record: COULD-NOT-WRITE the series line to ${seriesPath} (${e.message}); the reading above stands and the series is one behind until someone appends it`);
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
  /* THE FLOOR IS PRINTED WITH THE DATE AND THE COMMIT IT WAS DECLARED AT. "1734 as of f8c334378 on 2 Jan" is a
     decision somebody made; "1734" on its own is an accusation with no owner, and the next person has no way to
     tell whether it is a target or a fact. */
  const floorLine = baseline.floor
    ? ` - floor ${baseline.floor.count} as of ${baseline.floor.commit.slice(0, 9)} on ${baseline.floor.asOf}`
    : '';
  if (dd.partial) {
    console.log(`standing debt NOT MEASURED: this run read ${dd.read} release(s) and the baseline was recorded from ${dd.baselineRead}, so whether the debt grew cannot be said - a slice cannot prove an archive did not grow`);
  } else if (dd.growth) {
    for (const t of dd.newOnes) console.log(`FAIL: ${t.tag}: ${t.why} - published after the baseline was recorded, so this is a new body that names no commit`);
    const older = dd.fails.filter((f) => !dd.newOnes.includes(f));
    if (older.length) {
      console.log(`${older.length} failing body(ies) were published before the baseline and the count still grew, so a body that was counted as naming a commit has lost it. Every one of them follows, because a count cannot say which one moved.`);
      for (const t of older) console.log(`FAIL: ${t.tag}: ${t.why}`);
    }
    console.log(`standing debt: ${dd.count} post-cut-off bodies name no commit, against a recorded baseline of ${dd.baselineCount} recorded ${dd.recordedAt} - GREW by ${dd.growth}${floorLine}`);
  } else {
    console.log(`standing debt: ${dd.count} post-cut-off bodies name no commit, against a recorded baseline of ${dd.baselineCount} recorded ${dd.recordedAt} (no growth${dd.baselineCount > dd.count ? `, ${dd.baselineCount - dd.count} fewer` : ''})${floorLine}`);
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
  /* A TAG THE RECORD HAS NEVER HEARD OF IS NOT A RECORDING GAP ANY MORE. It is a tag that joined the debt: either
     one created after the record was written whose body names no commit, or a line somebody deleted to make the
     number fall. Both are the same fault and both are named. Measured 2026-12-30: 77 pre-rule tags were printed
     as "a recording gap rather than a body to repair", a third state that no run could ever close. */
  for (const t of debt.joinedPostFloor) console.log(`FAIL: ${t}: this tag's body names no commit and it was published after the floor (${debt.floorAsOf || 'no floor'}), so this is a new body without a commit - the one thing the ratchet guards`);
  if (debt.joinedPreFloor.length) console.log(`${debt.joinedPreFloor.length} body(ies) joined the record and were published before the floor (${debt.floorAsOf || 'none'}): ${debt.joinedPreFloor.join(', ')} - inside the declared floor, counted and not failed`);
  for (const t of debt.regressed) console.log(`FAIL: ${t}: was recorded with a commit in its body and its body no longer names one - a body that loses its commit is a new debt, not an old one`);
  for (const t of debt.amended) console.log(`AMENDED: ${t}: now names a commit, so remove its line from ${historyPath.split('/').pop()} and the debt shrinks`);
  for (const t of debt.stale) console.log(`STALE LINE: ${t}: the record has a line for this tag and the repository no longer has the tag - remove the line, or the ceiling stays higher than the archive and hides the next real growth`);
  if (debt.grew) console.log(`FAIL: the debt grew: ${debt.joinedPostFloor.length + debt.regressed.length} post-floor tag(s) joined it or lost a commit (${debt.count} historical bodies name no commit, floor ${debt.floorAsOf || 'none'})`);
  else console.log(`debt held: ${debt.count} historical bodies name no commit, none of them published after the floor (${debt.floorAsOf || 'none'})`);
  if (drafts.length) console.log(`drafts not judged: ${drafts.length} (${drafts.map((d) => d.tag).join(', ')}) - a draft has no tag and its body is not written until it publishes`);
}
const measured = count('PASS') + count('FAIL') + count('UNRESOLVED') + count('NAMED_OTHER') + count('NAMED_OTHER_ELSEWHERE') + reach + count('NAMED_ABSENT_RECORDED') + count('NAMED_UNMEASURED');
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
  /* A ROW NOBODY COULD PLACE IN A HISTORY IS NOT A PASS AND IS NOT A FAILED BODY. It is the third colour, and it
     is the one this run must not fold into green: the reader was asked whether the tag reaches the commit, and
     without the evidence it did not answer. */
  if (count('NAMED_UNMEASURED')) {
    console.log(`COULD-NOT-RUN: ${count('NAMED_UNMEASURED')} release(s) name a commit other than their tag's and no ancestry evidence was supplied, so whether the tag can reach that commit was not measured - a check that could not look must not share a colour with one that looked and agreed. Run this reader with --emit-ancestry, answer it with tools/release/ancestry-of-named-commits.sh, and pass the result back with --ancestry`);
    process.exit(3);
  }
  process.exit(unresolved || reach || debt.grew || debt.joined.length || debt.regressed.length || dd.growth || dd.unexplainedShrink || dd.staleException || dd.exceptionNoReason ? 1 : 0);
}
