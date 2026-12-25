#!/usr/bin/env node
/* One version names one artifact, so a version that already has a release is spent.

 * WHY THIS IS NOT A CONCURRENCY GROUP. The group is evaluated before any job exists, so it can only key off
 * what the dispatcher typed - and since 2026-12-25 a desktop caller no longer takes a typed version at all:
 * the number comes from the product's VERSION-ORDER file. A group keyed off a dispatch input is only as
 * honest as whoever typed it, which is the thing that change removed. This check runs after the number is
 * known and asks the repository a question with one answer.
 *
 *   node tools/release/refuse-spent-version.mjs --repo aethongroup/aethon-desktop --tag orion-desktop-v0.6.32
 *
 * Exit 0 the version is free, 1 it is spent (the release is named, with its URL), 3 the repository could not
 * be asked - and a guard that cannot look must not report the version free.
 */
import http from 'node:http';

/* check() never exits, so a self-test case can ask it what it does instead of spawning a process to find
 * out. The server below runs in this process and the calls are awaited, which is the shape that does not
 * hang: a child process spawned at a server living in the parent blocks on itself. */
export async function check({ repo, tag, token, api = 'https://api.github.com', timeoutMs = 20000 }) {
  if (!repo || !tag) return { kind: 'refused', why: 'a repository and a tag are both required' };
  const url = `${api}/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(url, {
      signal: ac.signal,
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'refuse-spent-version',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch (e) {
    return { kind: 'could-not-run', why: `the repository could not be asked about ${tag}: ${e && e.message ? e.message : e}` };
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 404) return { kind: 'free', tag };
  if (res.status === 200) {
    const body = await res.json().catch(() => ({}));
    return {
      kind: 'spent',
      tag,
      draft: !!body.draft,
      url: body.html_url || '(the release did not name its URL)',
    };
  }
  return {
    kind: 'could-not-run',
    why: `the repository answered ${res.status} for ${tag}, so whether that version is spent was not measured`,
  };
}

async function selfTest() {
  let ran = 0;
  let failed = 0;
  const case_ = (name, ok) => {
    ran += 1;
    if (ok) console.log(`PASS self-test: ${name}`);
    else {
      failed += 1;
      console.log(`SELF-TEST FAIL: ${name}`);
    }
  };

  let seenAuth = '';
  const server = http.createServer((req, res) => {
    seenAuth = req.headers.authorization || '';
    const tag = decodeURIComponent(req.url.split('/releases/tags/')[1] || '');
    if (tag === 'free-v1.0.0') {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end('{"message":"Not Found"}');
      return;
    }
    if (tag === 'spent-v1.0.1') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ html_url: 'https://example.invalid/releases/spent-v1.0.1', draft: false }));
      return;
    }
    if (tag === 'draft-v1.0.2') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ html_url: 'https://example.invalid/releases/draft-v1.0.2', draft: true }));
      return;
    }
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end('{"message":"boom"}');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const api = `http://127.0.0.1:${server.address().port}`;
  try {
    const free = await check({ repo: 'x/y', tag: 'free-v1.0.0', token: 't', api });
    case_('a tag with no release is free', free.kind === 'free');

    const spent = await check({ repo: 'x/y', tag: 'spent-v1.0.1', token: 't', api });
    case_('a published release for the tag is spent, and it is named with its URL',
      spent.kind === 'spent' && /spent-v1\.0\.1/.test(spent.url) && spent.draft === false);

    const draft = await check({ repo: 'x/y', tag: 'draft-v1.0.2', token: 't', api });
    case_('a draft release for the tag is spent too - the tag is taken either way',
      draft.kind === 'spent' && draft.draft === true);

    const broken = await check({ repo: 'x/y', tag: 'broken-v1.0.3', token: 't', api });
    case_('a server that cannot answer is could-not-run, not free',
      broken.kind === 'could-not-run' && /answered 500/.test(broken.why));

    case_('the token is sent as a bearer, so a private repository answers the same question', seenAuth === 'Bearer t');

    const nothing = await check({ repo: '', tag: 'x', api });
    case_('no repository is refused rather than answered', nothing.kind === 'refused');

    const dead = await check({ repo: 'x/y', tag: 'spent-v1.0.1', token: 't', api: 'http://127.0.0.1:1' });
    case_('a repository that cannot be reached is could-not-run, not free', dead.kind === 'could-not-run');
  } finally {
    await new Promise((r) => server.close(r));
  }
  console.log(`self-test: ${ran - failed}/${ran}`);
  return failed === 0 ? 0 : 1;
}

const ARGV = process.argv.slice(2);
const arg = (name, dflt = '') => {
  const i = ARGV.indexOf('--' + name);
  return i >= 0 && i + 1 < ARGV.length ? ARGV[i + 1] : dflt;
};

if (ARGV.includes('--self-test')) {
  process.exit(await selfTest());
}

const out = await check({
  repo: arg('repo', process.env.GITHUB_REPOSITORY),
  tag: arg('tag'),
  token: process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '',
  api: arg('api', 'https://api.github.com'),
});

if (out.kind === 'free') {
  console.log(`free: ${out.tag} has no release, so this version is unused`);
  process.exit(0);
}
if (out.kind === 'spent') {
  console.error(`SPENT: ${out.tag} already has ${out.draft ? 'a draft release' : 'a release'} at ${out.url} - one version names one artifact and a spent number stays spent, so this cut stops here instead of cutting the same number twice`);
  process.exit(1);
}
if (out.kind === 'refused') {
  console.error(`FAIL: ${out.why}`);
  process.exit(2);
}
console.error(`COULD NOT RUN: ${out.why} (exit 3)`);
process.exit(3);
