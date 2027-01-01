#!/usr/bin/env node
/* THE WRITER IS THE GATE. Payload releases were created by hand, one curl at a time, and four of them went out tonight with
 * a one-line description and no commit in the body - the release-body check then counted them, correctly, as "the body names
 * no commit". A check after the fact catches that; a writer that cannot produce it prevents it.
 *
 * So this script refuses three things before it sends anything:
 *   - a commit that is not 40 lowercase hex characters, because a short sha in a body is a build id wearing provenance's coat;
 *   - a tag that already has a release, because one tag must not hold two sets of bytes;
 *   - a payload directory with no manifest in it, because a release of loose files is not a payload.
 *
 * Usage:
 *   GH_TOKEN=... node tools/release/payload-release.mjs \
 *     --tag lucid-payload-v1.10.178-vabcd1234 \
 *     --commit <40 hex> --title 'LUCID payload 1.10.178' \
 *     --notes 'what changed' --dir /tmp/payload178 [--repo aethongroup/aethon-desktop] [--dry-run]
 *
 *   node tools/release/payload-release.mjs --self-test
 *
 * Exit: 0 created (or --dry-run accepted) | 2 refused, with the reason named | 3 could not look.
 */
import fs from 'node:fs';
import path from 'node:path';

const HEX40 = /^[0-9a-f]{40}$/;

function opt(argv, name, fallback) {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
}

export function validate({ tag, commit, dir }) {
  if (!tag) return 'no --tag was given, so there is nothing to name';
  if (!commit) return 'no --commit was given: a payload release without the commit it was built from is a body the release-body check can only count';
  if (!HEX40.test(commit)) return 'the commit must be 40 lowercase hex characters, got ' + JSON.stringify(commit) + ' (' + String(commit).length + ')';
  if (!dir) return 'no --dir was given, so there is no payload to upload';
  if (!fs.existsSync(dir)) return 'the payload directory does not exist: ' + dir;
  const files = fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f)).isFile());
  if (!files.length) return 'the payload directory holds no files: ' + dir;
  if (!files.some((f) => /manifest\.json$/.test(f))) return 'the payload directory carries no *manifest.json, so it is not a payload: ' + dir;
  return null;
}

export function bodyFor({ title, notes, commit }) {
  const head = title || 'payload';
  const rest = (notes || '').trim();
  return head + (rest ? ': ' + rest : '') + '\n\nBuilt from ' + commit + '.\n';
}

async function api(url, token, init) {
  const res = await fetch(url, Object.assign({}, init, {
    headers: Object.assign({ authorization: 'Bearer ' + token, accept: 'application/vnd.github+json' }, (init && init.headers) || {}),
  }));
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 300) }; }
  return { status: res.status, body };
}

async function main(argv) {
  if (argv.includes('--self-test')) {
    // THE FIXTURE IS BUILT HERE, NOT BORROWED FROM THE MACHINE. The first version used /tmp for "a payload directory", which
    // passed on a laptop that happened to hold a manifest and failed on a runner that did not - a test of the machine.
    const fsx = await import('node:fs');
    const osx = await import('node:os');
    const pathx = await import('node:path');
    const good = fsx.mkdtempSync(pathx.join(osx.tmpdir(), 'payload-ok-'));
    fsx.writeFileSync(pathx.join(good, 'thing-manifest.json'), '{}');
    const empty = fsx.mkdtempSync(pathx.join(osx.tmpdir(), 'payload-empty-'));
    fsx.writeFileSync(pathx.join(empty, 'loose.tar.gz'), 'x');
    const cases = [
      ['a good commit and a payload directory', { tag: 't', commit: 'a'.repeat(40), dir: good }, 'ok'],
      ['a short sha', { tag: 't', commit: 'b484a8f6d', dir: good }, 'refused'],
      ['a sha with capitals', { tag: 't', commit: 'A'.repeat(40), dir: good }, 'refused'],
      ['no commit at all', { tag: 't', commit: '', dir: good }, 'refused'],
      ['no tag', { tag: '', commit: 'a'.repeat(40), dir: good }, 'refused'],
      ['a directory that does not exist', { tag: 't', commit: 'a'.repeat(40), dir: '/tmp/definitely-not-here-1234' }, 'refused'],
      ['a directory with no manifest in it', { tag: 't', commit: 'a'.repeat(40), dir: empty }, 'refused'],
    ];
    let bad = 0;
    for (const [name, args, want] of cases) {
      const why = validate(args);
      const got = why ? 'refused' : 'ok';
      const ok = got === want;
      console.log((ok ? 'PASS: ' : 'FAIL: ') + name + ' -> ' + got + (why ? ' (' + why.slice(0, 70) + ')' : ''));
      if (!ok) bad++;
    }
    // THE BODY ALWAYS NAMES THE COMMIT, and that is asserted rather than assumed.
    //
    // AND THE ASSERTION HAS TO TEST HEX, NOT THE LETTER c. This case used to be built with
    // 'c'.repeat(40) and checked against /Built from c{40}\./ - forty literal letter c's. That passes for a
    // commit that is not a commit and fails for a real one: measured 2027-01-01, the guard that is supposed to
    // guarantee the line exists was testing a sentence no real sha produces. A real commit is hex, so the case
    // uses one, the pattern says [0-9a-f], and the forty-c body is now the case that must be refused.
    const realCommit = '4f19' + 'a'.repeat(36);
    const body = bodyFor({ title: 'LUCID payload 1.10.178', notes: 'the deny answer is measured', commit: realCommit });
    const ok = /Built from [0-9a-f]{40}\./.test(body);
    console.log((ok ? 'PASS: ' : 'FAIL: ') + 'the body names the commit in 40 hex');
    if (!ok) bad++;
    /* c IS a hex digit, so forty c's is a legal sha - the old pattern's defect was that it accepted ONLY
       forty c's, not that it accepted them. The case that must be refused is a body whose "commit" is not forty
       hex characters at all: a word, a short sha, a forty-one character string. */
    const notHex = bodyFor({ title: 'x', commit: 'z'.repeat(40) });
    const short = bodyFor({ title: 'x', commit: '4f19a' });
    const long = bodyFor({ title: 'x', commit: '4f19' + 'a'.repeat(37) });
    const refused = [notHex, short, long].every((b) => !/Built from [0-9a-f]{40}\./.test(b));
    console.log((refused ? 'PASS: ' : 'FAIL: ') + 'a body whose commit is not forty hex characters is refused (a word, a short sha, forty-one characters)');
    if (!refused) bad++;
    const total = cases.length + 1;
    console.log('payload-release self-test: ' + (total - bad) + ' of ' + total + ' cases behaved');
    return bad ? 2 : 0;
  }

  const repo = opt(argv, 'repo', 'aethongroup/aethon-desktop');
  const args = { tag: opt(argv, 'tag'), commit: opt(argv, 'commit'), dir: opt(argv, 'dir') };
  const title = opt(argv, 'title', args.tag);
  const notes = opt(argv, 'notes', '');
  const dry = argv.includes('--dry-run');

  const why = validate(args);
  if (why) {
    console.log('REFUSED: ' + why);
    return 2;
  }

  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
  if (!token) {
    console.log('COULD-NOT-RUN: no GH_TOKEN or GITHUB_TOKEN in the environment, so nothing was sent');
    return 3;
  }

  const existing = await api('https://api.github.com/repos/' + repo + '/releases/tags/' + encodeURIComponent(args.tag), token);
  if (existing.status === 200) {
    console.log('REFUSED: ' + args.tag + ' already has a release (id ' + existing.body.id + ', draft=' + existing.body.draft + '), and one tag must not hold two sets of bytes');
    return 2;
  }
  if (existing.status !== 404) {
    console.log('COULD-NOT-RUN: the release list answered ' + existing.status + ' for ' + args.tag + ', so whether the tag is free is unknown');
    return 3;
  }

  const payload = {
    tag_name: args.tag,
    name: args.tag,
    body: bodyFor({ title, notes, commit: args.commit }),
    draft: false,
    prerelease: false,
  };
  if (dry) {
    console.log('would create ' + args.tag + ' from ' + args.commit + ' with ' + fs.readdirSync(args.dir).length + ' file(s)');
    console.log('body:\n' + payload.body);
    return 0;
  }

  const created = await api('https://api.github.com/repos/' + repo + '/releases', token, { method: 'POST', body: JSON.stringify(payload) });
  if (created.status >= 300) {
    console.log('FAIL: the release was not created: ' + created.status + ' ' + JSON.stringify(created.body).slice(0, 300));
    return 1;
  }
  const id = created.body.id;
  console.log('created ' + args.tag + ' id=' + id + ' from ' + args.commit);
  for (const name of fs.readdirSync(args.dir)) {
    const full = path.join(args.dir, name);
    if (!fs.statSync(full).isFile()) continue;
    const up = await api('https://uploads.github.com/repos/' + repo + '/releases/' + id + '/assets?name=' + encodeURIComponent(name), token, {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body: fs.readFileSync(full),
    });
    console.log('  ' + (up.status < 300 ? 'uploaded ' + name : 'FAIL ' + name + ': ' + up.status + ' ' + JSON.stringify(up.body).slice(0, 200)));
    if (up.status >= 300) return 1;
  }
  console.log('done: ' + args.tag + ' carries its commit in its body');
  return 0;
}

if (import.meta.url === 'file://' + process.argv[1]) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}
