#!/usr/bin/env node
// Advertise one candidate build in the update feed, for one product, for one short window.
//
// Why this exists. A publish gate that runs after the release is public is a report, not a gate: by the
// time it speaks, the bytes are already downloadable and the version is already offered to every
// installed app. The fix is to build the release as a draft, prove the in-app update against it, and
// promote only on green. The proof needs the app to see the candidate through its own feed, and a draft
// is not in the feed - so the feed has to be told about this one build, briefly, and then told to forget.
//
// This script is that telling. It rewrites a generated downloads directory in place so the pinned
// product/platform advertises the candidate, and marks the entry so anyone reading the feed can see a
// draft was advertised, by which run, and until when.
//
// Read the artefact back, never the script's own output. The first version of this file wrote a top-level
// "platforms" key into versions.json - which has none, it is {generated, products} - so it pinned three of
// the four feed files, printed success, and left products.<product>.platforms.<os> untouched, which is the
// one file the apps read. A pin that looks applied everywhere except where it counts makes the proof fail
// for the wrong reason and leaves the gate green on a candidate nobody was offered. The self-test plants
// that shape for exactly this reason.
//
// The pin is the risk, so the rules are here rather than in a paragraph of trust:
//   - a pin is one product, one platform, one version. Not a list, not a family.
//   - it must come from an authenticated run of this repository: the run id is checked against the
//     GitHub API and refused unless the run is this repo's, on the default branch, and started by
//     workflow_dispatch or a release. A pin nobody can trace to a run is not applied.
//   - it must not have expired. An expired pin is refused, not applied and ignored.
//   - the entry says so in the feed: advertised.pin, advertised.run_id, advertised.expires.
//   - removing the pin is a separate act (a regeneration without a pin), which is why the caller has to
//     do it in a step that runs whether the run passes or fails.
//
// Usage:
//   node tools/release/apply-pin.mjs --out downloads --pin pin.json --token PATH [--repo owner/name]
//   node tools/release/apply-pin.mjs --self-test
//
// Exit codes: 0 applied, 1 refused (with the reason printed), 2 usage.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return dflt;
  const v = process.argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
}

const REQUIRED = ['product', 'os', 'version', 'tag', 'file', 'url', 'sha256', 'size', 'published', 'run_id', 'expires'];

function refuse(why) {
  console.error('PIN REFUSED: ' + why);
  process.exit(1);
}

async function gh(path, token) {
  const res = await fetch('https://api.github.com' + path, {
    headers: {
      authorization: 'Bearer ' + token,
      accept: 'application/vnd.github+json',
      'user-agent': 'aethon-apply-pin'
    }
  });
  if (!res.ok) return { ok: false, status: res.status, body: await res.text() };
  return { ok: true, status: res.status, body: await res.json() };
}

// Which run may pin. Returns null when the pin is traceable, or a reason string when it is not.
export function pinRunProblem(run, repo, nowMs, defaultBranch = 'main') {
  if (!run) return 'the run it names could not be read';
  if (run.repository && run.repository.full_name && run.repository.full_name !== repo) {
    return `the run belongs to ${run.repository.full_name}, not ${repo}`;
  }
  if (run.head_repository && run.head_repository.full_name && run.head_repository.full_name !== repo) {
    return `the run was started from a fork (${run.head_repository.full_name})`;
  }
  if (run.head_branch !== defaultBranch) {
    return `the run is on ${run.head_branch || 'no branch'}, not ${defaultBranch}`;
  }
  if (!['workflow_dispatch', 'release', 'push'].includes(run.event)) {
    return `the run was started by ${run.event || 'nothing known'}, which is not a dispatch or a release`;
  }
  const started = Date.parse(run.created_at || '');
  if (Number.isFinite(started) && nowMs - started > 6 * 3600 * 1000) {
    return `the run started ${new Date(started).toISOString()}, more than six hours ago, so it cannot be pinning anything now`;
  }
  return null;
}

export function pinProblem(pin, nowMs) {
  for (const k of REQUIRED) {
    if (pin[k] === undefined || pin[k] === null || pin[k] === '') return `the pin has no ${k}`;
  }
  if (!/^[a-z0-9-]+$/.test(pin.product)) return `product "${pin.product}" is not a product id`;
  if (!/^[a-z0-9-]+$/.test(pin.os)) return `os "${pin.os}" is not a platform id`;
  if (!/^[0-9a-f]{64}$/.test(pin.sha256)) return 'sha256 is not 64 hex characters, so the pin cannot say which bytes it means';
  if (!/^https:\/\//.test(pin.url)) return 'the url is not https';
  if (!Number.isInteger(pin.size) || pin.size <= 0) return 'size is not a positive whole number of bytes';
  const exp = Date.parse(pin.expires);
  if (!Number.isFinite(exp)) return `expires "${pin.expires}" is not a time`;
  if (exp <= nowMs) return `the pin expired at ${new Date(exp).toISOString()}, so it is not applied`;
  if (exp - nowMs > 30 * 60 * 1000) return `the pin lasts until ${new Date(exp).toISOString()}, longer than the thirty minutes a candidate may be advertised`;
  return null;
}

export function applyToBody(body, pin, nowIso) {
  const platforms = body.platforms || {};
  const entry = {
    version: pin.version,
    tag: pin.tag,
    file: pin.file,
    url: pin.url,
    size: pin.size,
    published: pin.published,
    sha256: pin.sha256,
    notes: pin.notes || `candidate build, advertised for its own update proof until ${pin.expires}`,
    advertised: { pin: true, run_id: String(pin.run_id), expires: pin.expires, applied: nowIso }
  };
  const before = platforms[pin.os] ? platforms[pin.os].version : null;
  platforms[pin.os] = entry;
  body.platforms = platforms;
  body.advertised = { ...(body.advertised || {}), pin: true, run_id: String(pin.run_id), expires: pin.expires, applied: nowIso };
  return { body, before };
}

// The feed is four shapes of the same fact, and versions.json is the one the apps read, so getting this
// wrong means a pin that looks applied in three files and does nothing where it counts. Run 1 of this
// script did exactly that: it wrote a top-level "platforms" key into versions.json, which has none, and
// left products.orion.platforms.android alone. Each shape is named here and each one is self-tested.
export function applyToFeedFile(json, pin, nowIso) {
  if (!json || typeof json !== 'object') return { body: json, before: null, where: 'not JSON' };
  if (json.products && json.products[pin.product]) {
    const r = applyToBody(json.products[pin.product], pin, nowIso);
    return { body: json, before: r.before, where: `products.${pin.product}.platforms.${pin.os}` };
  }
  if (json.platforms && typeof json.platforms === 'object') {
    const r = applyToBody(json, pin, nowIso);
    return { body: json, before: r.before, where: `platforms.${pin.os}` };
  }
  if (json.product === pin.product && json.os === pin.os) {
    const before = json.version || null;
    Object.assign(json, {
      version: pin.version, tag: pin.tag, file: pin.file, url: pin.url, size: pin.size,
      published: pin.published, sha256: pin.sha256,
      notes: pin.notes || `candidate build, advertised for its own update proof until ${pin.expires}`,
      advertised: { pin: true, run_id: String(pin.run_id), expires: pin.expires, applied: nowIso }
    });
    return { body: json, before, where: 'this platform file directly' };
  }
  return { body: json, before: null, where: 'not a shape this script knows, left alone' };
}

async function selfTest() {
  const now = Date.parse('2026-12-09T15:00:00Z');
  const good = {
    product: 'orion', os: 'android', version: '0.5.2', tag: 'orion-android-v0.5.2',
    file: 'ORION-Android-0.5.2-release.apk', url: 'https://example.invalid/a.apk',
    sha256: 'a'.repeat(64), size: 1234, published: '2026-12-09T14:40:00Z',
    run_id: '48329922473', expires: '2026-12-09T15:10:00Z'
  };
  const cases = [
    ['a good pin is accepted', pinProblem(good, now), null],
    ['an expired pin is refused', pinProblem({ ...good, expires: '2026-12-09T14:59:00Z' }, now), /expired/],
    ['a pin lasting an hour is refused', pinProblem({ ...good, expires: '2026-12-09T16:10:00Z' }, now), /thirty minutes/],
    ['a missing run id is refused', pinProblem({ ...good, run_id: '' }, now), /no run_id/],
    ['a bad digest is refused', pinProblem({ ...good, sha256: 'xyz' }, now), /sha256/],
    ['a non-https url is refused', pinProblem({ ...good, url: 'http://example.invalid/a.apk' }, now), /https/]
  ];
  const run = (over) => ({ repository: { full_name: 'aethongroup/aethon-desktop' }, head_repository: { full_name: 'aethongroup/aethon-desktop' }, head_branch: 'main', event: 'workflow_dispatch', created_at: '2026-12-09T14:40:00Z', ...over });
  cases.push(['a dispatch on main is traceable', pinRunProblem(run({}), 'aethongroup/aethon-desktop', now), null]);
  cases.push(['a fork run is refused', pinRunProblem(run({ head_repository: { full_name: 'someone/fork' } }), 'aethongroup/aethon-desktop', now), /fork/]);
  cases.push(['another branch is refused', pinRunProblem(run({ head_branch: 'feat/x' }), 'aethongroup/aethon-desktop', now), /not main/]);
  cases.push(['a stale run is refused', pinRunProblem(run({ created_at: '2026-12-09T05:00:00Z' }), 'aethongroup/aethon-desktop', now), /six hours/]);
  /* A REWRITER KEEPS THE KEYS IT DID NOT MEAN TO CHANGE, and that is a case rather than a comment: the document
     below carries doorMaxAgeSeconds, the pin touches one platform row, and the field must still be there after. */
  {
    const doc = { generated: '2026-12-09T14:00:00.000Z', doorMaxAgeSeconds: 300, products: { orion: { platforms: { android: { version: '0.5.1' } } } } };
    const r = applyToFeedFile(doc, good, '2026-12-09T15:00:00Z');
    cases.push(['a document keeps the keys it did not mean to change',
      Object.prototype.hasOwnProperty.call(r.body, 'doorMaxAgeSeconds') ? null : 'doorMaxAgeSeconds was lost',
      null]);
  }
  let bad = 0;
  for (const [label, got, want] of cases) {
    const pass = want === null ? got === null : typeof want === 'boolean' ? got === want : typeof got === 'string' && want.test(got);
    if (!pass) { bad++; console.log(`FAIL ${label}: got ${JSON.stringify(got)}`); }
    else console.log(`ok   ${label}`);
  }
  const fleet = { generated: 'x', products: {
    orion: { product: 'orion', platforms: { android: { version: '0.5.1' }, web: { version: 'orion-web-v423' } } },
    lucid: { product: 'lucid', platforms: { android: { version: '1.9.98' } } }
  } };
  const fleetOut = applyToFeedFile(JSON.parse(JSON.stringify(fleet)), good, '2026-12-09T15:00:00Z');
  cases.length = 0;
  cases.push(['fleet: the product it names carries the candidate', fleetOut.body.products.orion.platforms.android.version === '0.5.2', true]);
  cases.push(['fleet: it says where it wrote', fleetOut.where === 'products.orion.platforms.android', true]);
  cases.push(['fleet: the version it replaced is reported', fleetOut.before === '0.5.1', true]);
  cases.push(['fleet: another product is untouched', fleetOut.body.products.lucid.platforms.android.version === '1.9.98', true]);
  cases.push(['fleet: no stray top-level platforms key', fleetOut.body.platforms === undefined, true]);
  cases.push(['fleet: the other platform of the same product is untouched', fleetOut.body.products.orion.platforms.web.version === 'orion-web-v423', true]);
  const single = applyToFeedFile({ product: 'orion', os: 'android', version: '0.5.1', generated: 'x' }, good, '2026-12-09T15:00:00Z');
  cases.push(['per-platform file: pinned', single.body.version === '0.5.2', true]);
  const body = { product: 'orion', platforms: { android: { version: '0.5.1' }, web: { version: 'orion-web-v423' } } };
  const { body: after, before } = applyToBody(body, good, '2026-12-09T15:00:00Z');
  const checks = [
    ['the pinned platform carries the candidate', after.platforms.android.version === '0.5.2'],
    ['the entry says a pin put it there', after.platforms.android.advertised && after.platforms.android.advertised.run_id === '48329922473'],
    ['the other platform is untouched', after.platforms.web.version === 'orion-web-v423'],
    ['the body records the pin', after.advertised && after.advertised.pin === true],
    ['the version it replaced is reported', before === '0.5.1']
  ];
  for (const [label, ok] of checks) { if (!ok) { bad++; console.log(`FAIL ${label}`); } else console.log(`ok   ${label}`); }
  console.log(bad === 0 ? 'SELFTEST PASS: apply-pin refuses what it should and applies only what it should' : `SELFTEST FAIL: ${bad} case(s)`);
  process.exit(bad === 0 ? 0 : 1);
}

async function main() {
  if ((IS_PROGRAM && process.argv.includes('--self-test'))) return selfTest();

  const out = resolve(String(arg('out', 'downloads')));
  const pinPath = arg('pin', '');
  const tokenPath = arg('token', process.env.GITHUB_TOKEN_FILE || '');
  const repo = String(arg('repo', 'aethongroup/aethon-desktop'));
  if (!pinPath || pinPath === true) { console.error('usage: apply-pin.mjs --out DIR --pin FILE --token FILE'); process.exit(2); }

  let pin;
  try { pin = JSON.parse(readFileSync(String(pinPath), 'utf8')); } catch (e) { refuse(`the pin file could not be read as JSON: ${e.message}`); }
  const nowMs = Date.now();
  const problem = pinProblem(pin, nowMs);
  if (problem) refuse(problem);

  const token = tokenPath ? readFileSync(String(tokenPath), 'utf8').trim() : process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
  if (!token) refuse('no token was given, so the pin cannot be traced to a run and will not be applied');
  const r = await gh(`/repos/${repo}/actions/runs/${pin.run_id}`, token);
  if (!r.ok) refuse(`the run ${pin.run_id} could not be read (HTTP ${r.status}), so the pin cannot be traced to a run`);
  const runProblem = pinRunProblem(r.body, repo, nowMs);
  if (runProblem) refuse(runProblem);

  const nowIso = new Date(nowMs).toISOString();
  const fleetPath = join(out, 'versions.json');
  if (existsSync(fleetPath)) {
    const fleet = JSON.parse(readFileSync(fleetPath, 'utf8'));
    if (fleet.products && !fleet.products[pin.product]) {
      refuse(`there is no product "${pin.product}" in the feed; the products it carries are ${Object.keys(fleet.products).join(', ')}`);
    }
  }
  const candidates = [
    join(out, 'versions.json'),
    join(out, 'version', `${pin.product}.json`),
    join(out, pin.product, 'latest.json'),
    join(out, 'version', pin.product, `${pin.os}.json`)
  ].filter((p) => existsSync(p));
  if (!candidates.length) refuse(`no generated feed files under ${out}, so there is nothing to pin`);

  const changed = [];
  for (const t of candidates) {
    const before = JSON.parse(readFileSync(t, 'utf8'));
    const { body: after, before: was, where } = applyToFeedFile(before, pin, nowIso);
    if (where.startsWith('not a shape')) refuse(`${t} is ${where}; the pin cannot be applied there`);
    /* A REWRITER PROVES IT KEPT WHAT IT DID NOT MEAN TO CHANGE. This script reads a document, edits one branch and
       writes the whole thing back, which is the shape that drops a key it does not know about - and on 2026-12-24
       two consecutive generations of the served feed carried every key the generator writes except
       doorMaxAgeSeconds, which is exactly what such a drop looks like from outside. This function mutates in place
       and returns the same object, so it cannot be the one that dropped it; the assertion is here so that the next
       change to it cannot become the one that does, and so that a drop is refused at the writer rather than
       discovered days later on the host. */
    const lost = Object.keys(before).filter((k) => !Object.prototype.hasOwnProperty.call(after, k));
    if (lost.length) {
      refuse(`${t} would be written without ${lost.join(', ')}, which it carried before the pin; a rewriter that drops a key it did not mean to change is how a field disappears from a served document`);
    }
    writeFileSync(t, JSON.stringify(after, null, 2) + '\n');
    changed.push(`${t}: ${where}, ${was || 'nothing'} -> ${pin.version}`);
  }
  console.log(`PIN APPLIED: ${pin.product}/${pin.os} ${pin.version} from run ${pin.run_id}, until ${pin.expires}`);
  console.log(`  advertised in the feed itself: run_id ${pin.run_id}, expires ${pin.expires}`);
  for (const c of changed) console.log('  ' + c);
}

main().catch((e) => refuse(`unhandled: ${e && e.message}`));
