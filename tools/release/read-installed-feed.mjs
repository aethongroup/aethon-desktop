#!/usr/bin/env node
/* read-installed-feed.mjs - the update feed an installed Electron app will ask, read out of the install.
 *
 * Why: on 2026-12-21 the CORTEX proof pressed Update now at 17:57 for a release published at 17:53:32Z.
 * The feed was still answering 5.162.20, so the app correctly offered nothing, and the run came back
 * COULD-NOT-PRESS - a verdict about the product for a fact about the feed's catch-up. The same thing cost
 * FORGE's 1.0.52 -> 1.0.53 earlier that day. A proof that presses before the feed answers measures
 * patience, and then files the answer as a defect.
 *
 * So the proof asks the app itself which feed it will ask, instead of naming a host and a slug in the
 * workflow: assemble.mjs writes app-config.json with updateBase and slug, and the shell builds
 * <updateBase>/version/<slug>/<platform> from them. A second list of products and hosts in the workflow
 * would be a second answer to the same question, and the two would drift.
 *
 * Usage: node read-installed-feed.mjs <install directory containing the exe>
 * Prints {"updateBase":...,"slug":...,"from":...} and exits 0, or prints what it looked for and exits 3.
 * Exit 3 is not "there is no feed": a product with its own main process may carry its feed some other way,
 * and the caller decides what to do with a build that does not say.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
const fail = (m) => { console.error('read-installed-feed: ' + m); process.exit(3); };
if (!dir) fail('usage: read-installed-feed.mjs <install directory>');
if (!existsSync(dir)) fail('no such directory: ' + dir);

const pick = (cfg, from) => ({
  updateBase: String((cfg && cfg.updateBase) || '').trim(),
  slug: String((cfg && cfg.slug) || '').trim(),
  from
});

const unpacked = join(dir, 'resources', 'app', 'app-config.json');
if (existsSync(unpacked)) {
  try {
    const cfg = JSON.parse(readFileSync(unpacked, 'utf8'));
    const out = pick(cfg, unpacked);
    if (!out.updateBase || !out.slug) fail(unpacked + ' carries no updateBase/slug: ' + JSON.stringify(out));
    console.log(JSON.stringify(out));
    process.exit(0);
  } catch (e) {
    fail(unpacked + ' could not be read as JSON: ' + String((e && e.message) || e));
  }
}

/* A packed archive stores each file's bytes verbatim, so the config is in there as its own JSON text.
   Read the two fields out of it rather than unpacking: the archive's header offsets are a second thing to
   get wrong, and a wrong offset here would be reported as a build with no feed. */
const archive = join(dir, 'resources', 'app.asar');
if (existsSync(archive)) {
  let text = '';
  try {
    text = readFileSync(archive, 'latin1');
  } catch (e) {
    fail(archive + ' could not be read: ' + String((e && e.message) || e));
  }
  const base = /"updateBase"\s*:\s*"([^"\\]*)"/.exec(text);
  const slug = /"slug"\s*:\s*"([^"\\]*)"/.exec(text);
  if (base && slug && base[1] && slug[1]) {
    console.log(JSON.stringify({ updateBase: base[1], slug: slug[1], from: archive }));
    process.exit(0);
  }
  fail('no updateBase and slug pair found inside ' + archive);
}

fail('this install has neither resources\\app\\app-config.json nor resources\\app.asar under ' + dir);
