#!/usr/bin/env node
/* DOES THIS TAG BELONG TO THE FAMILY IT WAS CUT FOR.
 *
 * The router decides that with familyMatch, which reads what follows the family prefix: an id is hex and at
 * least six characters, or a version starts with a digit, or a web tag carries its site suffix. A string
 * prefix match is a different and weaker question, and on 2026-12-18 the two answers differed on one tag.
 *
 * forge-web-vvaacfd55 was cut by a template that prefixed "v" to an id that already carried one
 * (build-id.py prints vaacfd55). The feed-newest gate matched it by string prefix and redded every page
 * deploy for four hours; the router's familyMatch read "vaacfd55" after "forge-web-v", found neither hex nor
 * a digit, and put the release in no family at all - so the feed's resolver never chose it and the row
 * stayed on the release before it. One instrument shouted, the other said nothing, and both were reading
 * the same fact by different rules.
 *
 * So there is one rule, and it is the router's, taken from the Worker's own source rather than restated.
 *
 * Usage:
 *   import { familyMatch, tagIsInFamily } from './tag-family.mjs';
 *   node tools/release/tag-family.mjs --self-test
 *   node tools/release/tag-family.mjs <tag> <prefix> [<prefix>...]     (exit 0 in a family, 1 not)
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORKER = fileURLToPath(new URL('./datum-dl-worker/worker.js', import.meta.url));
const src = readFileSync(WORKER, 'utf8');
const fnSrc = src.match(/function familyMatch\(tag, prefix\) \{[\s\S]*?\n\}/);
if (!fnSrc) {
  console.error('COULD-NOT-RUN: the router\'s familyMatch could not be read out of datum-dl-worker/worker.js, so no tag was judged against a family.');
  process.exit(3);
}
export const familyMatch = new Function(`${fnSrc[0]}\nreturn familyMatch;`)();

/* A tag is in a family when ANY of that family's prefixes accepts it, which is how the router asks the
   question for a product that ships under more than one prefix (lucid-mac-v, lucid-desktop-v). */
export function tagIsInFamily(tag, prefixes) {
  return (prefixes || []).some((p) => familyMatch(tag, p));
}

/* The doubled-prefix case, named. A template that prefixes a letter the id already carries is the defect
   this module exists for, and the sentence should say which letter rather than "not in family". */
export function doubledPrefix(tag, prefixes) {
  for (const p of prefixes || []) {
    if (!String(tag).startsWith(p)) continue;
    const rest = String(tag).slice(p.length);
    if (!rest) continue;
    const last = p.slice(-1);
    if (rest.charAt(0) === last && !familyMatch(tag, p)) return { prefix: p, letter: last, rest };
  }
  return null;
}

/* Batch mode, for a caller with many tags and one process: `--batch` reads a tag per line on stdin and
   prints one JSON object, tag -> { product: { platform: prefix } }. The rule is asked here, once, so a
   Python tool does not restate it and cannot drift from it. */
function batch() {
  const doc = JSON.parse(readFileSync(fileURLToPath(new URL('./router-families.json', import.meta.url)), 'utf8'));
  const families = doc.families || doc;
  const tags = readFileSync(0, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
  const out = {};
  for (const tag of tags) {
    const hit = {};
    for (const [product, plats] of Object.entries(families)) {
      for (const [plat, prefixes] of Object.entries(plats || {})) {
        const p = (prefixes || []).find((pr) => familyMatch(tag, pr));
        if (p) { hit[product] = hit[product] || {}; hit[product][plat] = p; }
      }
    }
    out[tag] = hit;
  }
  process.stdout.write(JSON.stringify(out));
  return 0;
}

function selfTest() {
  let n = 0;
  const ok = (c, what) => { if (!c) { console.error('FAIL: ' + what); process.exit(1); } console.log('  ok ' + what); n++; };
  ok(familyMatch('forge-web-vaacfd55', 'forge-web-v'), 'an id that already carries its v parses back into the family');
  ok(!familyMatch('forge-web-vvaacfd55', 'forge-web-v'), 'the doubled v does NOT parse back into the family - the 2026-12-18 case');
  const d = doubledPrefix('forge-web-vvaacfd55', ['forge-web-v']);
  ok(d && d.letter === 'v' && d.rest === 'vaacfd55', 'the refusal can name the doubled letter and what is left after the prefix');
  ok(familyMatch('lucid-web-v6a2df01', 'lucid-web-v'), 'a content-addressed web id parses');
  ok(familyMatch('lucid-desktop-v1.10.72', 'lucid-desktop-v'), 'a version tag parses');
  ok(!familyMatch('orion-sim-v0.3.4', 'orion-v'), 'a different product whose name starts the same way does not');
  ok(familyMatch('lucid-web-vf1764be-s72227a6', 'lucid-web-v'), 'a web tag carrying its site build parses');
  ok(!familyMatch('lucid-web-vszz', 'lucid-web-v'), 'a suffix that is not a build is not claimed');
  console.log(`\nself-test: ${n} checks passed`);
}

/* ONLY WHEN THIS FILE IS THE PROGRAM. release-window.mjs learned this the hard way: its self-test ran at
   import time and exited the process that imported it, so a caller's own --self-test printed six cases and
   nothing else while both workflows stayed green. A module that exits its importer is not a check. */
const isEntry = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntry && process.argv.includes('--self-test')) { selfTest(); process.exit(0); }
if (isEntry && process.argv.includes('--batch')) { process.exit(batch()); }
const argv = isEntry ? process.argv.slice(2) : [];
if (argv.length >= 2) {
  const [tag, ...prefixes] = argv;
  if (tagIsInFamily(tag, prefixes)) { console.log(`IN FAMILY: ${tag} parses into ${prefixes.join(' or ')}`); process.exit(0); }
  const d = doubledPrefix(tag, prefixes);
  console.log(`NOT IN FAMILY: ${tag} does not parse into ${prefixes.join(' or ')}` + (d ? ` - the prefix "${d.prefix}" is followed by another "${d.letter}", so the id already carries it (rest: ${d.rest})` : ''));
  process.exit(1);
}
