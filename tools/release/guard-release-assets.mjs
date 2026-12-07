#!/usr/bin/env node
/* guard-release-assets.mjs - refuse to replace an asset that a gate may already have tested.
 *
 * Why: REDLINE re-ran its Windows gate on the same commit after a flaky first failure. A draft
 * release for that version already existed and still carried the first attempt's installer, so the
 * gate downloaded and tested the old asset, and the publish step then uploaded the new installer
 * over it with --clobber. The bytes at the public URL were never the bytes the gate tested.
 *
 * The rule this enforces: a build may only be uploaded under a name that does not already exist on
 * the release, or that already exists with exactly these bytes. Different bytes under the same name
 * stop the run, loudly, before anything is uploaded.
 *
 * Usage
 *   node guard-release-assets.mjs --repo owner/name --tag lucid-desktop-v1.9.31 FILE [FILE...]
 *
 * Exit 0: every file is either new or byte-identical to what is there.
 * Exit 1: at least one file would replace different bytes. Nothing has been uploaded.
 * Exit 2: the guard could not read the release, so it cannot vouch for it.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, mkdtempSync, readdirSync, rmSync, statSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { tmpdir } from 'node:os';

const argv = process.argv.slice(2);
const arg = (n) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const repo = arg('repo');
const tag = arg('tag');
const files = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--repo' && argv[i - 1] !== '--tag');

if (!repo || !tag || !files.length) {
  console.error('usage: guard-release-assets.mjs --repo owner/name --tag TAG FILE [FILE...]');
  process.exit(2);
}

const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const gh = (args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

let existing = [];
try {
  const out = gh(['release', 'view', tag, '--repo', repo, '--json', 'assets']);
  existing = (JSON.parse(out).assets || []).map(a => a.name);
} catch (e) {
  const msg = String(e.stderr || e.message || '');
  if (/release not found|not found|HTTP 404/i.test(msg)) {
    console.log(`${tag} does not exist yet on ${repo}: nothing to collide with`);
    process.exit(0);
  }
  console.error(`could not read ${tag} on ${repo}, so this run cannot vouch for its assets:\n${msg}`);
  process.exit(2);
}

const tmp = mkdtempSync(join(tmpdir(), 'guard-rel-'));
let bad = 0;
try {
  for (const f of files) {
    if (!existsSync(f) || !statSync(f).isFile()) continue;
    const name = basename(f);
    if (!existing.includes(name)) { console.log(`${name}: new on ${tag}`); continue; }
    const dir = join(tmp, name);
    execFileSync('mkdir', ['-p', dir]);
    try {
      gh(['release', 'download', tag, '--repo', repo, '--pattern', name, '--dir', dir, '--clobber']);
    } catch (e) {
      console.error(`${name}: could not download the existing asset to compare it:\n${e.stderr || e.message}`);
      bad++;
      continue;
    }
    const got = readdirSync(dir).filter(n => n === name).map(n => join(dir, n))[0];
    if (!got) { console.error(`${name}: listed on ${tag} but did not download`); bad++; continue; }
    const a = sha(got), b = sha(f);
    if (a === b) { console.log(`${name}: already on ${tag} with these exact bytes (${b})`); continue; }
    bad++;
    console.error(`FAIL: ${name} is already on ${tag} with different bytes.`);
    console.error(`      on the release: ${a}`);
    console.error(`      this build:     ${b}`);
    console.error('      A gate that downloaded the existing asset tested bytes this run would replace.');
    console.error('      Delete that release, or cut a new version. Nothing was uploaded.');
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (bad) process.exit(1);
console.log(`PASS: nothing this run uploads replaces different bytes on ${tag}`);
