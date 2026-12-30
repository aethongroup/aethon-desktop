#!/usr/bin/env node
/* A TAG A WORKFLOW NAMES MUST BE A TAG SOMEBODY PUBLISHED.
 *
 * Why this exists: majlis-rooms-release.yml defaulted its bundle_tag to `ci-handoff-majlis`, a release that
 * has never existed in any repository in the org. The lane looked like a capability - it had a workflow, a tag
 * input and a publish step - and it had never had anything to build, so the product's Android platform read as
 * "merely unpublished" in every count for weeks. alhayat-bidi-ime.yml carries the same shape with
 * `ci-handoff-alhayat`. A source that never existed is not a gap in the build; it is a claim nobody checked.
 *
 * WHAT IT READS. Two kinds of literal tag reference, and only literals:
 *   1. the DEFAULT of a tag-ish workflow_dispatch input - a default is asked for every time nobody overrides it,
 *      which is what makes it different from a variable;
 *   2. a literal first argument to `gh release download`.
 * A variable cannot be wrong until somebody runs it, and this tool says nothing about those. The scan is
 * deliberately narrow for a reason measured on 2026-12-30: a loose multi-line regex read the word "default"
 * inside a description ("(default: the published Windows installer)") and reported it as the input's value, so
 * a correct line was nearly patched. The parser below therefore requires the `default:` key to sit at the same
 * indentation as the description it belongs to, and the self-test carries that exact case.
 *
 * WHAT IT COSTS. One release-list read per REPOSITORY per run, never one per tag: 16 literal defaults over 15
 * tags would otherwise be 16 API calls against a shared unauthenticated quota. The read is
 * tools/release/release-lists.mjs, the generator's own cursor reader, so this is not a second implementation of
 * a list read.
 *
 * THE THREE STATES, because two of them look alike from a log:
 *   exists     the repository's release list carries the tag
 *   missing    the list was read and does not carry it - a phantom, unless the baseline already names it
 *   unmeasured the list could not be read (no token, rate limited, repository absent). NEVER reported as missing:
 *              an unread repository is not an empty one, and this tool exists because a plausible-but-unchecked
 *              claim is the defect.
 *
 * usage:
 *   node tools/release/phantom-sources.mjs [--dir .github/workflows] [--repo owner/name]
 *                                          [--baseline tools/release/phantom-sources-baseline.json]
 *                                          [--cache /tmp/phantom-sources-cache.json] [--self-test]
 *   0  every literal tag exists, or is in the baseline with the date it was confirmed missing
 *   1  a literal tag names a release that does not exist and the baseline does not know about it
 *   3  could not run: no token, or a repository whose list could not be read, or nothing to scan
 */
import { readdirSync, readFileSync, writeFileSync, mkdtempSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { readReleaseList } from './release-lists.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const argv = process.argv.slice(2);
const arg = (name, dflt = '') => {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : dflt;
};
const SELF_TEST = argv.includes('--self-test');

const TAG_KEY = /tag/i;
/* A tag a person would recognise: a version-shaped or family-shaped name. Anything with a space, a parenthesis
 * or a `$` is prose or an expression and is not a tag this tool can judge - it says so rather than guessing. */
const TAG_SHAPE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/* THE SCAN. Line-based on purpose: the fleet's workflows are YAML that a full parser would also have to
 * interpret, and the two facts wanted here are the key's indentation and the line it sits on. */
export function scanText(text, file) {
  const out = [];
  const lines = text.split('\n');
  let inInputs = false;
  let inputsIndent = -1;
  let inputKey = null;
  let inputIndent = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*#/.test(line) || !line.trim()) continue;
    const indent = line.match(/^\s*/)[0].length;
    if (/^\s*inputs:\s*$/.test(line)) { inInputs = true; inputsIndent = indent; inputKey = null; continue; }
    if (inInputs && indent <= inputsIndent && !/^\s*inputs:\s*$/.test(line)) { inInputs = false; inputKey = null; }
    if (inInputs) {
      const k = line.match(/^(\s+)([A-Za-z0-9_-]+):\s*$/);
      if (k && indent > inputsIndent) { inputKey = k[2]; inputIndent = indent; continue; }
      /* THE DEFAULT LINE, AND ONLY THE DEFAULT LINE. Same indentation as the key's children; a `description:`
       * that happens to contain the word default is a different line and is never read as a value. */
      const d = line.match(/^(\s+)default:\s*(.*?)\s*$/);
      if (d && inputKey && TAG_KEY.test(inputKey) && indent === inputIndent + 2) {
        const value = d[2].replace(/^['"]|['"]$/g, '').trim();
        if (value && TAG_SHAPE.test(value)) {
          out.push({ tag: value, kind: 'default', input: inputKey, where: `${file}:${i + 1}` });
        }
        inputKey = null;
      }
    }
    const dl = line.match(/gh release download\s+(['"]?)([A-Za-z0-9][A-Za-z0-9._-]*)\1(?:\s|$)/);
    if (dl) out.push({ tag: dl[2], kind: 'download', where: `${file}:${i + 1}` });
  }
  return out;
}

export function scanDir(dir) {
  const files = readdirSync(dir).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml')).sort();
  const rows = [];
  for (const f of files) rows.push(...scanText(readFileSync(join(dir, f), 'utf8'), f));
  return rows;
}

/* ONE READ PER REPOSITORY. `lists` is a function so the self-test can hand in a fake one: the thing under test
 * is the decision, not the network. */
export async function verify(candidates, { repo, lists, cache = null }) {
  const byRepo = new Map();
  for (const c of candidates) {
    const r = c.repo || repo;
    if (!byRepo.has(r)) byRepo.set(r, []);
    byRepo.get(r).push(c);
  }
  const rows = [];
  const unread = [];
  for (const [r, cs] of byRepo) {
    let tags = cache && cache[r];
    if (!tags) {
      try {
        const list = await lists(r);
        tags = new Set(list.map((rel) => rel.tag_name));
        if (cache) cache[r] = [...tags];
      } catch (e) {
        if (!(e && e.couldNotRun)) throw e;
        unread.push(`${r}: ${e.message}`);
        for (const c of cs) rows.push({ ...c, repo: r, state: 'unmeasured', why: e.message });
        continue;
      }
    } else {
      tags = new Set(tags);
    }
    for (const c of cs) rows.push({ ...c, repo: r, state: tags.has(c.tag) ? 'exists' : 'missing' });
  }
  return { rows, unread };
}

/* THE BASELINE holds the tags already confirmed missing, with the date they were confirmed. A phantom that is
 * known prints once as known; one that is new fails. A baseline entry is a decision somebody made with
 * evidence, so it carries the evidence - and it does not make the tag exist. */
export function judge(rows, baseline) {
  const known = new Map((baseline.entries || []).map((e) => [`${e.repo}\u0000${e.tag}`, e]));
  const fail = [], knownLines = [], unreadLines = [];
  /* ONE LINE PER REPOSITORY, NOT ONE PER TAG. Measured 2026-12-30: a run with no token printed the same
   * fifty-word reason 35 times and buried the tags inside it. What a reader needs is which repository was not
   * read, why, and which tags were therefore not judged. */
  const unreadByRepo = new Map();
  for (const row of rows) {
    if (row.state === 'unmeasured') {
      const k = row.repo;
      if (!unreadByRepo.has(k)) unreadByRepo.set(k, { why: row.why, tags: [] });
      unreadByRepo.get(k).tags.push(`${row.tag} (${row.where})`);
      continue;
    }
    if (row.state === 'exists') continue;
    const b = known.get(`${row.repo}\u0000${row.tag}`);
    if (b) { knownLines.push(`${row.repo} ${row.tag} (${row.where}): confirmed missing ${b.confirmed_missing} - ${b.evidence}`); continue; }
    fail.push(`${row.repo} ${row.tag} (${row.where}, ${row.kind === 'default' ? `default of input "${row.input}"` : 'gh release download'}): no release in that repository carries this tag, and the baseline does not name it. A workflow that asks for it asks for something that never existed.`);
  }
  for (const [repo, v] of unreadByRepo) {
    unreadLines.push(`${repo}: UNMEASURED - ${v.why} Tags not judged: ${v.tags.join(', ')}`);
  }
  return { fail, knownLines, unreadLines };
}

/* ---------------- self-test ---------------- */
if (SELF_TEST) {
  const ok = (cond, name) => { console.log((cond ? 'ok   ' : 'FAIL ') + name); if (!cond) process.exitCode = 1; };
  const dir = mkdtempSync(join(tmpdir(), 'phantom-'));
  mkdirSync(dir, { recursive: true });
  const write = (name, body) => writeFileSync(join(dir, name), body);

  write('good.yml', `on:
  workflow_dispatch:
    inputs:
      tag:
        description: 'Release tag whose installer is measured (default: the published Windows installer)'
        required: false
        default: 'lucid-desktop-v1.9.97'
        type: string
jobs: {}
`);
  write('phantom.yml', `on:
  workflow_dispatch:
    inputs:
      bundle_tag:
        description: 'Source bundle'
        required: false
        default: 'ci-handoff-majlis'
        type: string
jobs: {}
`);
  write('empty.yml', `on:
  workflow_dispatch:
    inputs:
      tag:
        description: 'Tag'
        required: false
        default: ''
        type: string
jobs: {}
`);
  write('download.yml', `jobs:
  a:
    steps:
      - run: gh release download packs-prism-1.0.60 --pattern x
`);
  write('notatag.yml', `on:
  workflow_dispatch:
    inputs:
      note:
        description: 'A note that mentions sentrix-v9.9.9 and is not a tag input'
        required: false
        default: 'sentrix-v9.9.9'
        type: string
jobs: {}
`);

  const rows = scanDir(dir);
  const byFile = (f) => rows.filter((r) => r.where.startsWith(f));

  /* THE CASE THAT COST A PATCH. A description containing the word "default" is not a default, and the only
   * value this file contributes is the real one on its own line. */
  ok(byFile('good.yml').length === 1 && byFile('good.yml')[0].tag === 'lucid-desktop-v1.9.97',
    'a description that mentions a default is not read as the value, and the real default is');
  ok(byFile('phantom.yml').length === 1 && byFile('phantom.yml')[0].tag === 'ci-handoff-majlis',
    'a literal default is found by the input name that carries it');
  ok(byFile('empty.yml').length === 0, 'an empty default is not a candidate - it names nothing to check');
  ok(byFile('download.yml').length === 1 && byFile('download.yml')[0].tag === 'packs-prism-1.0.60',
    'a literal gh release download argument is found');
  ok(byFile('notatag.yml').length === 0, 'an input that is not tag-ish is left alone even when its value looks like a tag');

  const baseline = { entries: [{ repo: 'aethongroup/aethon-desktop', tag: 'ci-handoff-majlis', confirmed_missing: '2026-12-30', evidence: '404 in every repository in the org' }] };
  const lists = async (repo) => {
    if (repo === 'aethongroup/aethon-desktop') return [{ tag_name: 'lucid-desktop-v1.9.97' }, { tag_name: 'packs-prism-1.0.60' }];
    throw Object.assign(new Error('no token'), { couldNotRun: true });
  };
  const v = await verify(rows, { repo: 'aethongroup/aethon-desktop', lists });
  const j = judge(v.rows, baseline);
  ok(j.fail.length === 0, 'a default naming a tag that EXISTS comes back clean, so the sweep can say yes as well as no');
  ok(j.knownLines.length === 1 && /confirmed missing 2026-12-30/.test(j.knownLines[0]),
    'a phantom the baseline already names prints once with its date instead of failing again');

  const newPhantom = await verify([{ tag: 'ci-handoff-nowhere', kind: 'default', input: 'bundle_tag', where: 'x.yml:3' }], { repo: 'aethongroup/aethon-desktop', lists });
  const j2 = judge(newPhantom.rows, baseline);
  ok(j2.fail.length === 1 && /no release in that repository carries this tag/.test(j2.fail[0]),
    'a NEW phantom fails by name, and the sentence says what was asked for and where');

  const unread = await verify([{ tag: 'anything', kind: 'default', input: 'tag', where: 'y.yml:1' }], { repo: 'aethongroup/other', lists });
  const j3 = judge(unread.rows, baseline);
  ok(j3.fail.length === 0 && j3.unreadLines.length === 1 && /UNMEASURED/.test(j3.unreadLines[0]),
    'a repository that could not be read is UNMEASURED, never missing');

  const cache = {};
  await verify(rows, { repo: 'aethongroup/aethon-desktop', lists, cache });
  const second = await verify([{ tag: 'lucid-desktop-v1.9.97', kind: 'default', input: 'tag', where: 'z.yml:1' }], { repo: 'aethongroup/aethon-desktop', lists: async () => { throw new Error('a second read was made'); }, cache });
  ok(second.rows[0].state === 'exists', 'the second pass reuses the cached list rather than reading the repository again - one read per repository per run');

  console.log(process.exitCode ? 'phantom-sources self-test: FAILED' : 'phantom-sources self-test: every case answers what it should');
  process.exit(process.exitCode || 0);
}

/* ---------------- live run ---------------- */
/* IMPORTING THIS FILE MUST NOT RUN IT. The self-test and the fixtures import scanDir and judge, and the first
 * version of this file executed the live pass on import - so a caller that wanted the parser got an exit 3 from
 * a network read it never asked for. */
const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) await live();
async function live() {
const dir = arg('dir', join(root, '.github', 'workflows'));
const repo = arg('repo', process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop');
const baselinePath = arg('baseline', join(root, 'tools', 'release', 'phantom-sources-baseline.json'));
const cachePath = arg('cache', '');
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

let baseline = { entries: [] };
try {
  baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
} catch (e) {
  console.log(`COULD-NOT-RUN: the baseline at ${baselinePath} could not be read (${e.message}), so a phantom the project already accepted cannot be told from a new one.`);
  process.exit(3);
}

const candidates = scanDir(dir);
if (!candidates.length) {
  console.log(`COULD-NOT-RUN: no literal tag reference was found under ${dir}, so nothing was checked. An empty scan is not a clean one.`);
  process.exit(3);
}

const cache = {};
const { rows } = await verify(candidates, {
  repo,
  cache,
  lists: (r) => readReleaseList(r, { token }),
});
if (cachePath) {
  try { writeFileSync(cachePath, JSON.stringify(cache, null, 1)); } catch { /* a cache that cannot be written costs a read, not a verdict */ }
}
const { fail, knownLines, unreadLines } = judge(rows, baseline);
const exists = rows.filter((r) => r.state === 'exists').length;
console.log(`scanned ${candidates.length} literal tag reference(s) in ${dir}: ${exists} exist, ${fail.length} new phantom(s), ${knownLines.length} known, ${unreadLines.length} unmeasured`);
for (const line of knownLines) console.log('  known: ' + line);
for (const line of unreadLines) console.log('  COULD-NOT-RUN: ' + line);
for (const line of fail) console.log('  FAIL: ' + line);
if (fail.length) process.exit(1);
if (unreadLines.length) {
  console.log('COULD-NOT-RUN: some repositories were not read, so this run is not a verdict about them.');
  process.exit(3);
}
console.log('every literal tag a workflow names is a tag its repository has published');
}
