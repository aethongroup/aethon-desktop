#!/usr/bin/env node
/* A release tag must point at the commit the release says it was built from.
 *
 * Measured 2026-12-23: lucid-desktop-v1.10.139 pointed at 2496410e7 - an ident-web commit - because the
 * release was created with target_commitish "main", and the release body itself named 9141eb88 as the commit
 * it was built from. The tag is the artefact a person reads when they want to know what produced the bytes,
 * so a tag on the branch head is worse than a refusal: it names a tree that never produced them.
 *
 * This asks the question of every release: the tag's commit, against the commit the body names. It prints
 * both ids on a mismatch, and it says COULD-NOT-MEASURE when the body names no commit at all rather than
 * counting that release as correct.
 *
 * Usage: node tools/release/tag-provenance.mjs [--repo owner/name] [--limit N] [--json]
 * Needs GITHUB_TOKEN (or GH_TOKEN) in the environment.
 * Exit: 0 every measured release agrees, 1 one does not, 3 could not look.
 */
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
const REPO = arg('repo', 'aethongroup/aethon-desktop');
const LIMIT = Number(arg('limit', '100'));
const asJson = process.argv.includes('--json');
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
if (!TOKEN) { console.log('COULD-NOT-RUN: no GITHUB_TOKEN or GH_TOKEN in the environment, so the releases could not be read'); process.exit(3); }

const api = async (p) => {
  const res = await fetch('https://api.github.com' + p, { headers: { authorization: 'Bearer ' + TOKEN, accept: 'application/vnd.github+json', 'user-agent': 'tag-provenance' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${p}`);
  return res.json();
};

/* The commit a body names as the one it was built from. The bodies in this repository say it in several
   ways - "built at commit <sha>", "from <sha>", "provenance: ... at commit <sha>" - so this takes the sha
   that follows one of those phrases, and falls back to the only 40-hex sha in the body when there is exactly
   one. Several shas with no phrase is not a measurement, it is a guess, and it returns null. */
function builtCommit(body) {
  const text = String(body || '');
  const phrase = /(?:built at commit|built from|built at|provenance[^\n]*?commit)\s*[: ]?\s*([0-9a-f]{7,40})\b/i.exec(text);
  if (phrase) return phrase[1];
  const all = [...new Set((text.match(/\b[0-9a-f]{40}\b/g) || []))];
  return all.length === 1 ? all[0] : null;
}

let releases = [];
try {
  for (let page = 1; releases.length < LIMIT; page += 1) {
    const batch = await api(`/repos/${REPO}/releases?per_page=100&page=${page}`);
    if (!batch.length) break;
    releases = releases.concat(batch);
  }
} catch (e) {
  console.log(`COULD-NOT-RUN: the releases of ${REPO} could not be read (${e.message})`);
  process.exit(3);
}
releases = releases.slice(0, LIMIT);

const rows = [];
for (const r of releases) {
  const built = builtCommit(r.body);
  let tagSha = null, note = '';
  try {
    const ref = await api(`/repos/${REPO}/git/ref/tags/${encodeURIComponent(r.tag_name)}`);
    if (ref.object.type === 'tag') {
      const obj = await api(`/repos/${REPO}/git/tags/${ref.object.sha}`);
      tagSha = obj.object.sha; note = 'annotated';
    } else tagSha = ref.object.sha;
  } catch (e) { note = 'the tag could not be read: ' + e.message; }
  rows.push({ tag: r.tag_name, tagSha, built, note, url: r.html_url });
}

const measured = rows.filter((x) => x.built && x.tagSha);
const mismatched = measured.filter((x) => !(x.tagSha === x.built || x.tagSha.startsWith(x.built) || x.built.startsWith(x.tagSha)));
const unmeasured = rows.filter((x) => !x.built || !x.tagSha);

if (asJson) {
  console.log(JSON.stringify({ repo: REPO, releases: rows.length, measured: measured.length, mismatched: mismatched.length, unmeasured: unmeasured.length, rows }, null, 2));
} else {
  for (const m of mismatched) console.log(`FAIL ${m.tag}: tag -> ${m.tagSha.slice(0, 12)} but the release says it was built from ${m.built.slice(0, 12)}`);
  for (const u of unmeasured) console.log(`could-not-measure ${u.tag}: ${u.built ? 'the tag could not be read' : 'the release body names no built commit'}`);
  console.log(`tag provenance: ${rows.length} releases, ${measured.length} measured, ${mismatched.length} mismatched, ${unmeasured.length} could not be measured`);
}
process.exit(mismatched.length ? 1 : 0);
