#!/usr/bin/env node
/* The router's tag families, written down so a change to them is visible in review.

   The parity table used to be a second, hand-kept copy of the families the router resolves from, and
   derive-downloads refused a generation when the two disagreed. Deriving the parity table straight from
   the router would have made that comparison compare an object with itself - a check that can only print
   green, which is the fault this tree spent 2026-12-15 removing everywhere else.

   So the router stays the only source: this file derives the families from worker.js and writes them to
   router-families.json, and the parity check compares that record against the router. The record is never
   read by anything that ships - nothing resolves a tag family from it, and no URL is built from it. It
   exists to be a file that can disagree, and to make a family change a diff instead of a surprise.

     node tools/release/router-families.mjs --write     regenerate the record
     node tools/release/router-families.mjs --check     compare it to the router, both directions
     node tools/release/router-families.mjs --self-test

   A record older than the router fails, and a record still carrying a family the router has dropped fails,
   each naming the command that fixes it. */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROUTER = join(HERE, 'datum-dl-worker', 'worker.js');
export const RECORD = join(HERE, 'router-families.json');
const PLATFORMS = ['windows', 'linux', 'linux-deb', 'mac', 'mac-intel', 'android', 'web'];

/* Derived through the router's own functions, not by re-reading its literal: a table parsed out of the
   source would be a third opinion about what the families mean. prefixesFor is the function the routes
   themselves call, so mac here is mac.concat(desk) and linux is linux.concat(desk), exactly as served. */
export async function derive(routerPath = ROUTER) {
  const src = readFileSync(routerPath, 'utf8');
  const shimPath = join(tmpdir(), 'router-families-' + process.pid + '.mjs');
  writeFileSync(shimPath, src + '\nexport { PRODUCTS, prefixesFor };\n');
  try {
    const R = await import(pathToFileURL(shimPath).href + '?v=' + process.pid);
    const out = {};
    const raw = {};
    for (const [product, fam] of Object.entries(R.PRODUCTS)) {
      raw[product] = Object.fromEntries(Object.entries(fam).map(([k, v]) => [k, Array.isArray(v) ? [...v] : v]));
      const row = {};
      for (const os of PLATFORMS) {
        const p = R.prefixesFor(fam, os);
        row[os] = Array.isArray(p) ? [...new Set(p)] : null;
      }
      out[product] = row;
    }
    return { families: out, raw };
  } finally {
    try { writeFileSync(shimPath, ''); } catch { /* best effort */ }
  }
}

export function compare(record, router) {
  const findings = [];
  for (const product of Object.keys(router)) {
    if (!record[product]) { findings.push(`${product}: in the router and not in the record - the record is older than the router`); continue; }
    for (const os of PLATFORMS) {
      const a = (record[product][os] || []).join(',');
      const b = (router[product][os] || []).join(',');
      if (a !== b) findings.push(`${product}/${os}: record [${a}] vs router [${b}]`);
    }
  }
  for (const product of Object.keys(record)) {
    if (!router[product]) findings.push(`${product}: in the record and not in the router - the record still carries a family the router has dropped`);
  }
  return findings;
}

const FIX = 'regenerate it with: node tools/release/router-families.mjs --write';

async function main() {
  const { families: router, raw } = await derive();
  if (process.argv.includes('--write')) {
    writeFileSync(RECORD, JSON.stringify({ generated: new Date().toISOString(), families: router, raw }, null, 2) + '\n');
    console.log(`wrote ${Object.keys(router).length} product(s) to ${RECORD}`);
    return 0;
  }
  if (process.argv.includes('--self-test')) {
    const record = JSON.parse(JSON.stringify(router));
    const failures = [];
    if (compare(record, router).length) failures.push('an identical record was reported as disagreeing');
    const older = JSON.parse(JSON.stringify(record)); delete older[Object.keys(older)[0]];
    if (!compare(older, router).some((f) => /older than the router/.test(f))) failures.push('a record missing a product did not fail as stale');
    const extra = JSON.parse(JSON.stringify(record)); extra.zzgone = { windows: ['zz-v'] };
    if (!compare(extra, router).some((f) => /dropped/.test(f))) failures.push('a record carrying a dropped family did not fail');
    const moved = JSON.parse(JSON.stringify(record)); const k = Object.keys(moved)[0]; moved[k].windows = ['zz-other-v'];
    if (!compare(moved, router).some((f) => new RegExp(k + '/windows').test(f))) failures.push('a changed family was not named by product and platform');
    if (failures.length) { for (const f of failures) console.error('self-test FAIL: ' + f); return 1; }
    console.log('self-test: an identical record agrees; a missing product fails as older than the router; a family the router dropped fails; a changed family is named by product and platform');
    return 0;
  }
  const findings = compare(JSON.parse(readFileSync(RECORD, 'utf8')).families, router);
  if (findings.length) {
    console.error(`FAIL: router-families.json disagrees with the router in ${findings.length} place(s):`);
    for (const f of findings) console.error('  ' + f);
    console.error('  ' + FIX);
    return 1;
  }
  console.log(`router families: the record matches the router in ${Object.keys(router).length} product(s)`);
  return 0;
}

const invokedDirectly = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) process.exit(await main());
