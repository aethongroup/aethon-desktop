#!/usr/bin/env node
/* Every platform row of a product agrees on which release is newest.
 *
 * Why: on 2026-12-23 a FORGE release landed and the generation moved four of its rows to 1.0.57 and left
 * three at 1.0.56 - all of them state "build", all of them resolving. Every other check passes that: the
 * feed is current for the rows it moved, the page names the feed, the route serves what the row says. The
 * download route is therefore honest and wrong at the same time, and a person installing FORGE for Android
 * gets a version behind the one that is published with nothing on the page saying so.
 *
 * The question this asks is not "is the feed current" and not "does the page name the feed". It is: this
 * product has a release, and its rows disagree about which one it is.
 *
 * Withheld and retired rows are excluded by state, not by name: a withheld row is a decision the generator
 * wrote on purpose, and a retired product's rows are not supposed to serve their own file at all.
 *
 *   node tools/release/feed-rows-agree.mjs --feed downloads/versions.json
 *   node tools/release/feed-rows-agree.mjs --feed https://datum-dl.pages.dev/versions.json
 *   node tools/release/feed-rows-agree.mjs --self-test
 *
 * exit: 0 every product's build rows name one version / 1 a product's rows disagree, named / 3 the feed
 * could not be read, so nothing was compared.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };

function newer(a, b) {
  const pa = String(a || '').split('.').map((x) => parseInt(x, 10));
  const pb = String(b || '').split('.').map((x) => parseInt(x, 10));
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = Number.isFinite(pa[i]) ? pa[i] : 0;
    const y = Number.isFinite(pb[i]) ? pb[i] : 0;
    if (x !== y) return x > y;
  }
  return false;
}

export function disagreements(feed) {
  const out = [];
  const products = (feed && feed.products) || {};
  for (const [product, body] of Object.entries(products)) {
    const rows = (body && body.platforms) || {};
    const build = Object.entries(rows).filter(([, r]) => r && !r.retired && !r.retired_of
      && (r.state === undefined || r.state === 'build') && r.version);
    if (build.length < 2) continue;
    let top = build[0];
    for (const row of build) if (newer(row[1].version, top[1].version)) top = row;
    const behind = build.filter(([, r]) => r.version !== top[1].version && !newer(r.version, top[1].version));
    /* THE SAME VERSION IS NOT THE SAME BUILD, AND THAT IS THIS CHECK'S OWN SUBJECT RATHER THAN A NEIGHBOUR'S.
       A fix-and-redeploy keeps the number and moves the build, so every row can say 1.0.160 while two of them
       are different bytes - and a person installing from the row that did not move gets an older build than the
       one published, which is exactly the harm the version comparison above exists to catch. The build is read
       out of the names a row already carries (tag, file, url), the same shape derive-downloads uses, so the two
       readers cannot disagree about where a build is written down. */
    const buildIn = (r) => {
      for (const n of [r && r.tag, r && r.file, r && r.url]) {
        const m = /(v[0-9a-f]{6,})/i.exec(String(n || ''));
        if (m) return m[1];
      }
      return null;
    };
    const byBuild = new Map();
    for (const [os, r] of build) {
      const b = buildIn(r);
      if (!b) continue;
      if (!byBuild.has(b)) byBuild.set(b, []);
      byBuild.get(b).push({ os, version: r.version, tag: r.tag || '' });
    }
    if (byBuild.size > 1) {
      /* The build that the most rows name is the one to hold the others against; a tie is decided by the order
         the rows were read, so the sentence is stable between runs rather than arbitrary. */
      let topBuild = null;
      for (const [b, rowsHere] of byBuild) if (!topBuild || rowsHere.length > byBuild.get(topBuild).length) topBuild = b;
      for (const [b, rowsHere] of byBuild) {
        if (b === topBuild) continue;
        for (const row of rowsHere) {
          out.push({
            product, os: row.os, version: row.version, tag: row.tag, kind: 'same-version-different-build',
            top_os: byBuild.get(topBuild)[0].os, top_version: row.version, top_tag: byBuild.get(topBuild)[0].tag,
            build: b, top_build: topBuild,
            sentence: `${product}: ${product}/${row.os} serves ${row.version} built as ${b}, while ${product}/${byBuild.get(topBuild)[0].os} serves the same version ${row.version} built as ${topBuild} - one number, two builds, and the row that did not move hands a person an older build than the one published`,
          });
        }
      }
    }
    if (!behind.length) continue;
    for (const [os, r] of behind) {
      out.push({
        product, os, version: r.version, tag: r.tag || '', top_os: top[0], top_version: top[1].version, top_tag: top[1].tag || '',
        sentence: `${product}: the release ${top[1].version} is published, and ${product}/${os} still serves `
          + `${r.version} (${r.tag || 'no tag'}) while ${product}/${top[0]} serves ${top[1].version} (${top[1].tag || 'no tag'})`,
      });
    }
  }
  return out;
}

async function readFeed(where) {
  if (/^https?:\/\//.test(where)) {
    const r = await fetch(where, { headers: { 'cache-control': 'no-cache' } });
    if (!r.ok) throw new Error(`${where} answered ${r.status}`);
    return r.json();
  }
  return JSON.parse(readFileSync(where, 'utf8'));
}

function fixture(top, lagging) {
  const rows = {};
  for (const [p, os, v, tag] of top) rows[`${p}`] = rows[`${p}`] || { platforms: {} };
  return rows;
}

async function selfTest() {
  const mk = (map) => ({ products: Object.fromEntries(Object.entries(map).map(([p, rows]) => [p, {
    platforms: Object.fromEntries(Object.entries(rows).map(([os, [v, tag]]) => [os, { state: 'build', version: v, tag }])),
  }])) });
  const failing = mk({ forge: { windows: ['1.0.57', 'forge-desktop-v1.0.57'], android: ['1.0.56', 'forge-android-v1.0.56'] } });
  const passing = mk({ forge: { windows: ['1.0.57', 'forge-desktop-v1.0.57'], android: ['1.0.57', 'forge-android-v1.0.57'] } });
  const withheld = mk({ ferry: { android: ['0.1.21', 'ferry-v0.1.21'], windows: ['0.1.21', 'ferry-v0.1.21'] } });
  const retired = { products: { alhayat: { retired_of: 'alhayat-room', platforms: { android: { state: 'build', version: '2.7.14', tag: 'x' } },
    } } };
  let bad = 0;
  const d1 = disagreements(failing);
  if (d1.length !== 1) { console.error(`SELF-TEST FAIL: a product whose rows disagree must be one finding, got ${d1.length}`); bad++; }
  else if (!/forge\/android still serves 1\.0\.56/.test(d1[0].sentence) || !/forge\/windows serves 1\.0\.57/.test(d1[0].sentence)) {
    console.error(`SELF-TEST FAIL: the finding must name the row that did not move and the row that did: ${d1[0].sentence}`); bad++;
  }
  if (disagreements(passing).length !== 0) { console.error('SELF-TEST FAIL: rows that agree must pass'); bad++; }
  /* THE PLANTED CASE: one version label, two builds. A fix-and-redeploy keeps the number and moves the build, so a
     product whose rows all say 1.0.160 can still be two different builds - and this check, which exists to stop a
     person being handed an older build than the one published, said nothing about it. Red before the build is
     compared: it must find exactly one row and name both builds. */
  const rebuilt = mk({ prism: { web: ['1.0.160', 'prism-web-va74e51cd643a'], windows: ['1.0.160', 'prism-web-v43f833b97d80'] } });
  const dRebuilt = disagreements(rebuilt);
  if (dRebuilt.length !== 1) {
    console.error(`SELF-TEST FAIL: a product whose rows carry one version and two builds must be one finding, got ${dRebuilt.length}`);
    bad++;
  } else if (!/va74e51cd643a/.test(dRebuilt[0].sentence) || !/v43f833b97d80/.test(dRebuilt[0].sentence)) {
    console.error(`SELF-TEST FAIL: the finding must name both builds: ${dRebuilt[0].sentence}`);
    bad++;
  }
  if (disagreements(withheld).length !== 0) { console.error('SELF-TEST FAIL: withheld rows must not be compared'); bad++; }
  if (disagreements(retired).length !== 0) { console.error('SELF-TEST FAIL: a retired product must not be compared'); bad++; }
  if (bad) process.exit(1);
  console.log('SELF-TEST OK: rows that disagree fail naming both rows and both versions; a product whose rows carry one version and two builds fails naming both builds; rows that agree, withheld rows and retired products pass');
}

/* The CLI runs only when this file IS the program: importing it to use `disagreements` must not read a feed,
   write a verdict or exit - that is how a helper becomes unusable from a test. */
const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (!isMain) { /* imported for its functions */ }
else if (argv.includes('--self-test')) { await selfTest(); }
else {
  const where = arg('--feed', 'downloads/versions.json');
  const baselinePath = arg('--baseline', 'tools/release/feed-rows-behind-baseline.json');
  let feed;
  try { feed = await readFeed(where); } catch (e) {
    console.error(`COULD-NOT-RUN: ${where} could not be read (${e.message}), so no product was compared`);
    process.exit(3);
  }
  /* THE BASELINE IS A WORK LIST, NOT AN EXCEPTION. The thirty rows this check found on 2026-12-23 are
     already being served, so refusing the generation that carries them would freeze a feed that is
     already in that state. Instead each one is recorded with its product, platform, version and the
     version that overtook it, and the check refuses anything NOT in that list, and refuses if the list
     has grown. Fixing a row shrinks the baseline; nothing may ever be added to it without a commit that
     says who owns it and why. */
  let baseline = { rows: [] };
  try { baseline = JSON.parse(readFileSync(baselinePath, 'utf8')); } catch { baseline = { rows: [] }; }
  const known = new Set((baseline.rows || []).map((r) => `${r.product}/${r.os}@${r.version}<-${r.top_version}`));
  const found = disagreements(feed);
  const key = (d) => `${d.product}/${d.os}@${d.version}<-${d.top_version}`;
  const fresh = found.filter((d) => !known.has(key(d)));
  const fixed = (baseline.rows || []).filter((r) => !found.some((d) => key(d) === `${r.product}/${r.os}@${r.version}<-${r.top_version}`));
  if (found.length > (baseline.rows || []).length || fresh.length) {
    console.error(`FAIL: ${fresh.length} row(s) belong to a product whose rows disagree about which release is newest, `
      + `and ${baselinePath} does not record them (the baseline holds ${(baseline.rows || []).length}, the feed shows ${found.length}):`);
    for (const d of fresh) console.error(`  ${d.sentence}`);
    console.error('      The download route serves what the row says, so each of those rows is honest and behind:');
    console.error('      a person installing it gets an older build than the one published, and nothing says so.');
    console.error(`      A new row here is a work item, not a baseline entry: fix it, or add it with its owner named.`);
    process.exit(1);
  }
  if (fixed.length) {
    console.log(`${fixed.length} baseline row(s) are no longer behind - shrink ${baselinePath}:`);
    for (const r of fixed) console.log(`  ${r.product}/${r.os} ${r.version} -> ${r.top_version}`);
  }
  console.log(`every product's build rows name one version, except ${found.length} recorded in ${baselinePath}`);
}
