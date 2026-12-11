#!/usr/bin/env node
/**
 * deploy-guard - refuse an upload into a product's Cloudflare Pages project unless the tree came
 * from that product's own repo, at a commit that is on that repo's remote, and carries the same
 * version stamp as the repo's committed one.
 *
 * Why this exists: on 2026-12-10 a directory from one product's repo (aethon-desktop/eon-web) was
 * pushed into another product's project (aethon-eon). It looked identical to production apart from
 * build stamps, so a diff said "same", and it was three releases old, so production went backwards.
 * Resemblance is not currency. The check that answers "is this the current tree of this product"
 * is a comparison against that product's repo, not against the live page.
 *
 *   node tools/release/deploy-guard.mjs --project aethon-eon --dir web/public
 *   node tools/release/deploy-guard.mjs --project aethon-eon --deployment 894a72a4
 *   node tools/release/deploy-guard.mjs --self-test
 *
 * Exit 0 pass, 1 refuse (the reason is printed), 3 could-not-measure (nothing was deployed).
 *
 * A project with no entry in PRODUCTS is refused with 3: an unmapped project has no recorded
 * deploy source, so there is nothing to check the tree against. Add the entry rather than pass.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// One row per product project. `dir` is the directory that project's deploy publishes, `stamp` is
// the file inside it that names the version. Every row was read off the product's own repo, not
// guessed: aethon-eon web/public, aethonforge public, orion the repo root.
const PRODUCTS = {
  'aethon-eon': { repo: 'aethongroup/eon', dir: 'web/public', stamp: 'version.json' },
  aethonforge: { repo: 'aethongroup/forge', dir: 'public', stamp: 'version.json' },
  orion: { repo: 'aethongroup/orion-web', dir: '.', stamp: 'version.json' },
};

// The keys of a version stamp that name the tree. Anything else in the file (notes, packs, assets)
// may legitimately change without the tree changing.
const IDENTITY = ['product', 'version', 'build', 'fingerprint', 'deploy', 'cache'];

function run(cmd, args, cwd) {
  return execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function tryRun(cmd, args, cwd) {
  try {
    return run(cmd, args, cwd);
  } catch {
    return null;
  }
}

function repoNameFromUrl(url) {
  if (!url) return null;
  const m = String(url).trim().match(/([^/:]+)\/([^/]+?)(?:\.git)?$/);
  return m ? `${m[1]}/${m[2]}` : null;
}

function parseStamp(text, where) {
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`${where} is not JSON, so it names no version`);
  }
  const out = {};
  for (const k of IDENTITY) if (json[k] !== undefined) out[k] = String(json[k]);
  if (Object.keys(out).length === 0) throw new Error(`${where} carries none of ${IDENTITY.join(', ')}`);
  return out;
}

// compareStamps returns [] when the two stamps name the same tree, and one line per key that differs.
function compareStamps(mine, theirs, mineLabel, theirLabel) {
  const diffs = [];
  const keys = new Set([...Object.keys(mine), ...Object.keys(theirs)]);
  for (const k of keys) {
    if (mine[k] !== theirs[k]) diffs.push(`${k}: ${mineLabel} says ${mine[k] ?? '(absent)'}, ${theirLabel} says ${theirs[k] ?? '(absent)'}`);
  }
  return diffs;
}

function refuse(lines) {
  for (const l of lines) console.error(`REFUSE ${l}`);
  process.exit(1);
}

function cannotMeasure(lines) {
  for (const l of lines) console.error(`COULD-NOT-MEASURE ${l}`);
  process.exit(3);
}

function checkDir(project, dirArg, stampArg) {
  const entry = PRODUCTS[project];
  if (!entry) cannotMeasure([`no deploy source recorded for project ${project}`, `known projects: ${Object.keys(PRODUCTS).join(', ')}`]);
  const dir = path.resolve(dirArg);
  if (!existsSync(dir)) cannotMeasure([`${dir} does not exist`]);

  const top = tryRun('git', ['rev-parse', '--show-toplevel'], dir);
  if (!top) refuse([`${dir} is not inside a git checkout, so it names no commit`]);

  const origin = repoNameFromUrl(tryRun('git', ['remote', 'get-url', 'origin'], top));
  if (!origin) cannotMeasure([`${top} has no origin remote, so its repo cannot be named`]);
  if (origin.toLowerCase() !== entry.repo.toLowerCase()) {
    refuse([
      `${project} deploys from ${entry.repo}, and this tree is in ${origin}`,
      `a directory inside another product's repo is not a deploy source for this project`,
    ]);
  }

  const rel = path.relative(top, dir) || '.';
  const wantRel = entry.dir === '.' ? '.' : entry.dir;
  if (rel !== wantRel) refuse([`${project} deploys ${wantRel}, and this tree is ${rel}`]);

  const stampPath = path.join(dir, entry.stamp);
  if (!existsSync(stampPath)) cannotMeasure([`${stampPath} is missing, so the tree carries no version`]);
  const mine = parseStamp(readFileSync(stampPath, 'utf8'), stampPath);

  const committedRaw = tryRun('git', ['show', `HEAD:${rel === '.' ? '' : rel + '/'}${entry.stamp}`], top);
  if (!committedRaw) cannotMeasure([`HEAD:${rel}/${entry.stamp} is not in ${top}, so there is nothing to compare against`]);
  const theirs = parseStamp(committedRaw, `${entry.repo}@HEAD:${rel}/${entry.stamp}`);

  const diffs = compareStamps(mine, theirs, 'the tree', 'the repo at HEAD');
  if (diffs.length) refuse([`the tree is not the tree this repo commits`, ...diffs]);

  const head = run('git', ['rev-parse', 'HEAD'], top);
  const onRemote = tryRun('git', ['merge-base', '--is-ancestor', 'HEAD', 'origin/main'], top);
  if (onRemote === null) refuse([`HEAD ${head.slice(0, 12)} of ${origin} is not on origin/main`, `a deploy from a commit that is not on the remote cannot be traced back to anything`]);

  if (stampArg) {
    const exists = tryRun('git', ['cat-file', '-e', `${stampArg}^{commit}`], top);
    if (exists === null) refuse([`the deploy would be stamped ${stampArg}, which does not exist in ${origin}`]);
  }

  console.log(`PASS ${project}: ${origin} ${rel} at ${head.slice(0, 12)} on origin/main, stamp ${JSON.stringify(mine)}`);
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'cache-control': 'no-cache' }, redirect: 'follow' });
  if (!res.ok) return null;
  return await res.text();
}

async function checkDeployment(project, id) {
  const entry = PRODUCTS[project];
  if (!entry) cannotMeasure([`no deploy source recorded for project ${project}`, `known projects: ${Object.keys(PRODUCTS).join(', ')}`]);

  const host = `https://${id}.${project}.pages.dev`;
  const servedRaw = await fetchText(`${host}/${entry.stamp}?cb=${Date.now()}`);
  if (!servedRaw) cannotMeasure([`${host}/${entry.stamp} did not answer, so this deployment cannot be read`]);
  const served = parseStamp(servedRaw, `${host}/${entry.stamp}`);

  const dirPart = entry.dir === '.' ? '' : `${entry.dir}/`;
  const committedRaw = await fetchText(`https://raw.githubusercontent.com/${entry.repo}/main/${dirPart}${entry.stamp}?cb=${Date.now()}`);
  if (!committedRaw) cannotMeasure([`${entry.repo} main has no ${dirPart}${entry.stamp} to compare against`]);
  const committed = parseStamp(committedRaw, `${entry.repo}@main:${dirPart}${entry.stamp}`);

  const diffs = compareStamps(served, committed, `deployment ${id}`, `${entry.repo} main`);
  if (diffs.length) refuse([`deployment ${id} of ${project} is not the tree ${entry.repo} main commits`, ...diffs]);

  console.log(`PASS ${project}: deployment ${id} carries ${JSON.stringify(served)}, the same stamp as ${entry.repo} main`);
}

function selfTest() {
  const cases = [];
  const eq = (name, ok) => cases.push([name, ok]);

  eq('same stamp passes', compareStamps({ version: '1.12.16', build: '0.89' }, { version: '1.12.16', build: '0.89' }, 'a', 'b').length === 0);
  eq('an older version is named', compareStamps({ version: '1.12.11' }, { version: '1.12.16' }, 'a', 'b').length === 1);
  eq('a missing key is named', compareStamps({ build: '0.89' }, { build: '0.89', fingerprint: '972ed80a' }, 'a', 'b').length === 1);
  eq('an extra key is named', compareStamps({ build: '0.89', deploy: 'v1' }, { build: '0.89' }, 'a', 'b').length === 1);
  eq('repo url with .git names the repo', repoNameFromUrl('https://github.com/aethongroup/eon.git') === 'aethongroup/eon');
  eq('repo url without .git names the repo', repoNameFromUrl('https://github.com/aethongroup/eon') === 'aethongroup/eon');
  eq('an ssh url names the repo', repoNameFromUrl('git@github.com:aethongroup/eon.git') === 'aethongroup/eon');
  eq('a stamp with no identity keys is rejected', (() => { try { parseStamp('{"notes":"x"}', 'f'); return false; } catch { return true; } })());
  eq('a stamp that is not JSON is rejected', (() => { try { parseStamp('<html>', 'f'); return false; } catch { return true; } })());

  // The guard's own path, end to end. Every case above is a helper: compareStamps, repoNameFromUrl,
  // parseStamp. None of them runs checkDir, so nothing proved that the stamp the guard accepts is the one
  // written in the tree - a guard that compared two stamps it had assembled itself, or accepted any stamp
  // at all, would pass all of them. This builds a checkout whose committed stamp is known, gives it an
  // origin/main that carries it, and reads what the guard says.
  {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'deploy-guard-'));
    const repo = path.join(tmp, 'repo');
    mkdirSync(path.join(repo, 'web', 'public'), { recursive: true });
    const git = (...a) => spawnSync('git', a, { cwd: repo, encoding: 'utf8' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 'self-test@example.invalid');
    git('config', 'user.name', 'self-test');
    git('remote', 'add', 'origin', 'git@github.com:aethongroup/eon.git');
    const stampFile = path.join(repo, 'web', 'public', 'version.json');
    writeFileSync(stampFile, JSON.stringify({ version: '1.12.16', build: '0.89' }));
    git('add', '-A');
    git('commit', '-qm', 'the stamp');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    const runGuard = () => spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--project', 'aethon-eon', '--dir', path.join(repo, 'web', 'public')], { encoding: 'utf8' });
    const ok = runGuard();
    eq('the guard accepts a tree whose stamp is the one committed, and says which stamp',
      ok.status === 0 && /PASS aethon-eon/.test(ok.stdout) && ok.stdout.includes('"version":"1.12.16"') && ok.stdout.includes('"build":"0.89"'));
    writeFileSync(stampFile, JSON.stringify({ version: '1.12.17', build: '0.89' }));
    const bad = runGuard();
    eq('a stamp the repo does not commit is refused, naming the key and both values',
      bad.status === 1 && /version: the tree says 1\.12\.17/.test(bad.stderr) && /the repo at HEAD says 1\.12\.16/.test(bad.stderr));
  }

  let failed = 0;
  for (const [name, ok] of cases) {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
    if (!ok) failed++;
  }
  console.log(`${cases.length - failed}/${cases.length} self-test cases pass`);
  process.exit(failed ? 1 : 0);
}

const args = process.argv.slice(2);
const get = (flag) => {
  const i = args.indexOf(flag);
  return i === -1 ? null : args[i + 1];
};

if (args.includes('--self-test')) selfTest();
const project = get('--project');
const dir = get('--dir');
const deployment = get('--deployment');
const stamp = get('--stamp');

if (!project) cannotMeasure(['--project is required', 'usage: deploy-guard.mjs --project <pages-project> (--dir <tree> | --deployment <id>)']);
if (dir && deployment) cannotMeasure(['pass one of --dir or --deployment, not both']);

if (dir) checkDir(project, dir, stamp);
else if (deployment) await checkDeployment(project, deployment);
else cannotMeasure(['nothing to check: pass --dir <tree> or --deployment <id>']);
