#!/usr/bin/env node
/*
 * Does a Pages project build from git on its own, or can only a token deploy it?
 *
 * Why this exists, measured 2026-12-16: four surfaces - datumhq, aethon-eon, almahdy-store, orion-2t5 - were
 * serving a commit that no run of any workflow names, while their deploy workflows were red or had failed four
 * minutes earlier. The only mechanism that produces a deployment of a main commit with no run behind it is
 * Cloudflare building the push on its own side, through a git integration. A project with a git source deploys
 * on every push whether or not the workflow that gates and records it ran, so the record can never account for
 * it - and that is a hand path wearing a button.
 *
 * This reads the source configuration of every project in tools/ci/surfaces.json and says, per project, which
 * of the two it is. It changes nothing.
 *
 * Usage:
 *   CF_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... node tools/ci/pages-sources.mjs
 *   node tools/ci/pages-sources.mjs --self-test      # no network, planted sources
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const has = (k) => argv.includes('--' + k);

const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID || '';
const TOKEN = process.env.CF_API_TOKEN || '';
const SURFACES = process.env.SURFACES || path.join('tools', 'ci', 'surfaces.json');

async function http(url, headers = {}) {
  try {
    const r = await fetch(url, { headers });
    const text = await r.text();
    let body = null;
    try { body = JSON.parse(text); } catch { body = text; }
    return { ok: r.ok, status: r.status, body };
  } catch (e) {
    return { ok: false, status: 0, body: String((e && e.message) || e) };
  }
}

/* One project's answer, in the two shapes that matter and one that says nothing was read. */
export function describeSource(project) {
  const src = project && project.source;
  if (!src || !src.type) {
    return { kind: 'direct', line: `${project && project.name}: direct upload, source null - only a token can deploy it` };
  }
  const c = src.config || {};
  const where = [c.owner, c.repo_name].filter(Boolean).join('/') || (c.repo_id ? `repo id ${c.repo_id}` : 'a repository it does not name');
  const branch = c.production_branch || c.production_deploy_command ? (c.production_branch || '(no production branch named)') : '(no branch named)';
  return { kind: 'git', line: `${project && project.name}: GIT INTEGRATION (${src.type}) connected to ${where}, branch ${branch} - it builds and deploys on push, with no workflow, no gate and no record line` };
}

async function main() {
  if (has('self-test')) {
    const cases = [
      [{ name: 'p-direct', source: null }, 'direct'],
      [{ name: 'p-nosource' }, 'direct'],
      [{ name: 'p-git', source: { type: 'github', config: { owner: 'aethongroup', repo_name: 'site-datum', production_branch: 'main' } } }, 'git'],
      [{ name: 'p-git-nobranch', source: { type: 'gitlab', config: { owner: 'g', repo_name: 'r' } } }, 'git'],
    ];
    let bad = 0;
    for (const [p, want] of cases) {
      const got = describeSource(p).kind;
      if (got !== want) { bad++; console.log(`FAIL ${p.name}: ${got} (wanted ${want})`); }
      else console.log(`ok   ${p.name}: ${got} - ${describeSource(p).line}`);
    }
    console.log(bad ? `FAIL: ${bad} planted case(s)` : 'ok: every planted case came back as expected');
    process.exit(bad ? 1 : 0);
  }

  if (!TOKEN || !ACCOUNT) {
    console.log('COULD-NOT-RUN: this needs CF_API_TOKEN and CLOUDFLARE_ACCOUNT_ID to read a project\'s source configuration, and this run holds neither. Nothing here is a statement about any project.');
    process.exit(3);
  }
  const declared = JSON.parse(fs.readFileSync(SURFACES, 'utf8'));
  const projects = [...new Set((declared.surfaces || []).filter((s) => s.kind !== 'worker').map((s) => s.project).filter(Boolean))];
  let git = 0, direct = 0, unread = 0;
  for (const name of projects) {
    const r = await http(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/pages/projects/${name}`, { Authorization: `Bearer ${TOKEN}` });
    const p = r.ok && r.body && r.body.result;
    if (!p) {
      /* A project this token cannot read is named, never counted as direct: the two answers are opposites and
         guessing between them is how a git integration survives a check that was written to find it. */
      unread++;
      console.log(`COULD-NOT-RUN ${name}: the API answered ${r.status || 'nothing'} - ${String((r.body && (r.body.errors && JSON.stringify(r.body.errors))) || '').slice(0, 120)}`);
      continue;
    }
    const d = describeSource(p);
    if (d.kind === 'git') git++; else direct++;
    console.log(d.line);
  }
  console.log(`\n${direct} direct upload, ${git} building from git on push, ${unread} could not be read`);
  if (git) process.exit(1);
  if (unread) process.exit(3);
  process.exit(0);
}

main().catch((e) => { console.log(`COULD-NOT-RUN: the check itself failed before it could read a project: ${(e && e.message) || e}`); process.exit(3); });
