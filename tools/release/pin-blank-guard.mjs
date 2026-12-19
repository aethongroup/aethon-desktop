#!/usr/bin/env node
/* THE PIN'S COPY OF A PRODUCT'S RULE, CHECKED AGAINST THE PRODUCT'S OWN TOOL, BEFORE THE DEPLOY PUBLISHES.
 *
 * Measured 2026-12-19, eon 1.12.31 (site deploy 50532280828, step 17): eon's own rule began blanking
 * eon.js's RELEASE before hashing, and the pin's products.json still blanked only VER. The deploy published
 * the site, then the release cut derived 0f52b926 for a tree whose version.json said 7e256f30 and refused to
 * name it - "the tag's id and the bytes disagree" - so the site advertised a version with no web release
 * behind it until the pin moved (aethon-desktop f93b80d7). The site was live and the download was not.
 *
 * The class: which literals are blanked before hashing is a fact recorded twice - once in the product's own
 * tool, once in the pin's products.json - and nothing compared them. pin-def-guard.mjs compares id_def, and
 * that is why the four earlier pin moves were caught before publishing; a change to the blank list is the
 * same class and had no guard at all. This is that guard, and it reads the product's own rule rather than
 * trusting the declaration: the declaration is the thing being checked.
 *
 * What is compared, for one product, between the pin's products.json and the product's own tool:
 *   blank   every (file, literal regex) the product blanks must be blanked by the pin, and the pin must not
 *           blank anything the product does not - blanking an extra literal makes the pin's id blind to a
 *           change the product's id sees, which is a different id for the same bytes.
 *   skip    every carrier the product leaves out of its hash (sw.js, index.html, version.json on eon) must be
 *           left out by the pin, and the other way round.
 *   A rule file whose lists cannot be read is NOT a pass: exit 3, naming what could not be read. "No
 *   disagreement found" and "nobody could read the rule" are different answers.
 *
 * Usage:
 *   node tools/release/pin-blank-guard.mjs --pin <dir> --main <products.json> --product eon --repo <tree>
 *   node tools/release/pin-blank-guard.mjs --selftest
 *
 * --repo is the product's checkout (the deploying tree); the rule file comes from the product's own
 * `mirrors` declaration, resolved inside it, so a declaration pointing at a file that is not there is exit 3.
 */
import { readFileSync, existsSync, mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';

const argv = process.argv.slice(2);
const arg = (name, dflt) => {
  const i = argv.indexOf('--' + name);
  return i > -1 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt;
};

/* The product's own rule, read out of its own tool. Two shapes are recognised, and only these: an
   ID_LITERALS-style list of { rel, re } entries (eon's tools/sync-builds.mjs), and a hashedFiles-style
   filter that leaves carriers out with `rel !== '<name>'`. A rule written another way is exit 3, not a
   guess - a parser that shrugs and reports agreement is the defect this file exists to end. */
export function blankLiteralsFrom(text) {
  const out = [];
  for (const m of text.matchAll(/\{\s*rel:\s*'([^']+)'\s*,\s*re:\s*\/((?:\\.|[^/\\])+)\/[gimsuy]*\s*\}/g)) {
    out.push({ file: m[1], regex: m[2] });
  }
  return out;
}

export function skipCarriersFrom(text) {
  const at = text.indexOf('function hashedFiles');
  if (at < 0) return null;
  const body = text.slice(at, text.indexOf('\n}', at) + 2);
  const out = [];
  for (const m of body.matchAll(/!==\s*'([^']+)'/g)) out.push(m[1]);
  return out;
}

export function rulePathFromMirrors(mirrors) {
  if (!mirrors) return null;
  const m = String(mirrors).match(/([A-Za-z0-9_./-]+\.(?:mjs|js|py))\b/);
  return m ? m[1] : null;
}

const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const blankKey = (b) => `${norm(b.file)}\u0000${norm(b.regex)}`;
const setOf = (xs) => new Set(xs.map(blankKey));

function compare(product, pinSpec, ruleText) {
  const problems = [];
  const unreadable = [];
  const fp = (pinSpec && pinSpec.web && pinSpec.web.build && pinSpec.web.build.fingerprint) || null;
  if (!fp) return { problems: [`${product}: the pin's products.json carries no fingerprint block for this product, so it derives the id by a rule this guard cannot read`], unreadable: [] };

  const ruleBlanks = blankLiteralsFrom(ruleText);
  if (!ruleBlanks.length) unreadable.push(`${product}: no blank literal (an ID_LITERALS-style { rel, re } entry) could be read from the product's own tool`);
  const pinBlanks = Array.isArray(fp.blank) ? fp.blank : [];
  const ruleSet = setOf(ruleBlanks);
  const pinSet = setOf(pinBlanks);
  for (const b of ruleBlanks) {
    if (!pinSet.has(blankKey(b))) problems.push(`${product}: the product's own tool blanks ${b.file} matching /${b.regex}/ and the pin does not - the pin would derive a different id for the same bytes`);
  }
  for (const b of pinBlanks) {
    if (!ruleSet.has(blankKey(b))) problems.push(`${product}: the pin blanks ${b.file} matching /${b.regex}/ and the product's own tool does not - the pin's id would be blind to a change the product's id sees`);
  }

  const ruleSkip = skipCarriersFrom(ruleText);
  const pinSkip = Array.isArray(fp.skip) ? fp.skip : [];
  if (ruleSkip === null) {
    unreadable.push(`${product}: no hashedFiles-style exclusion list could be read from the product's own tool, so the skip list was not compared`);
  } else {
    const rs = new Set(ruleSkip.map(norm));
    const ps = new Set(pinSkip.map(norm));
    for (const s of rs) if (!ps.has(s)) problems.push(`${product}: the product's own tool leaves ${s} out of its hash and the pin does not - the two ids would name different file sets`);
    for (const s of ps) if (!rs.has(s)) problems.push(`${product}: the pin leaves ${s} out of its hash and the product's own tool does not`);
  }
  return { problems, unreadable };
}

function run(pinDir, mainProducts, product, repo) {
  const pinPath = join(pinDir, 'tools/release/products.json');
  if (!existsSync(pinPath)) return { code: 3, lines: [`COULD-NOT-RUN: no products.json at ${pinPath}, so the pin's rule could not be read.`] };
  let pin, main;
  try { pin = JSON.parse(readFileSync(pinPath, 'utf8')); } catch (e) { return { code: 3, lines: [`COULD-NOT-RUN: ${pinPath} is not JSON (${e.message}).`] }; }
  try { main = JSON.parse(readFileSync(mainProducts, 'utf8')); } catch (e) { return { code: 3, lines: [`COULD-NOT-RUN: ${mainProducts} is not JSON (${e.message}), so the product's declaration could not be read.`] }; }
  const mainSpec = main[product];
  const pinSpec = pin[product];
  if (!mainSpec) return { code: 3, lines: [`COULD-NOT-RUN: main's products.json has no entry for ${product}.`] };
  const mirrors = mainSpec?.web?.build?.fingerprint?.mirrors;
  const ruleRel = rulePathFromMirrors(mirrors);
  if (!ruleRel) return { code: 3, lines: [`COULD-NOT-RUN: ${product} declares no mirrors path, so this guard does not know where its own rule lives.`] };
  const ruleFile = join(repo, ruleRel);
  if (!existsSync(ruleFile)) return { code: 3, lines: [`COULD-NOT-RUN: ${product} declares its rule at ${ruleRel} and there is no such file in ${repo}.`] };
  const { problems, unreadable } = compare(product, pinSpec, readFileSync(ruleFile, 'utf8'));
  if (unreadable.length) return { code: 3, lines: unreadable.map(u => 'COULD-NOT-RUN: ' + u) };
  if (problems.length) return { code: 1, lines: problems.map(p => 'FAIL: ' + p).concat([`FAIL: ${problems.length} difference(s) between the pin's copy of ${product}'s rule and ${product}'s own tool. Move the pin to the commit that carries the rule, and do not rename the bytes.`]) };
  return { code: 0, lines: [`ok: the pin's copy of ${product}'s rule blanks and skips what ${product}'s own tool does (${ruleRel})`] };
}

/* ------------------------------------------------------------------ self-test */
function selftest() {
  const tmp = [];
  let cases = 0, failed = 0;
  const CASES = 4;
  const check = (name, cond, detail) => {
    if (cond) console.log(`ok    ${name}${detail ? ' (' + detail + ')' : ''}`);
    else { failed++; console.log(`FAIL  ${name}${detail ? ' (' + detail + ')' : ''}`); }
  };
  const fixture = (pinBlank, pinSkip, ruleText) => {
    const d = mkdtempSync(join(tmpdir(), 'pin-blank-'));
    tmp.push(d);
    mkdirSync(join(d, 'pin/tools/release'), { recursive: true });
    const spec = { owner: 'x/y', web: { build: { fingerprint: { mirrors: 'x/y tools/sync-builds.mjs contentFingerprint', skip: pinSkip, blank: pinBlank } } } };
    writeFileSync(join(d, 'pin/tools/release/products.json'), JSON.stringify({ eon: spec }));
    writeFileSync(join(d, 'main-products.json'), JSON.stringify({ eon: spec }));
    mkdirSync(join(d, 'repo/tools'), { recursive: true });
    writeFileSync(join(d, 'repo/tools/sync-builds.mjs'), ruleText);
    return d;
  };
  const RULE = `const ID_LITERALS = [
  { rel: 'eon.js', re: /\\bvar VER='[^']*'/ },
  { rel: 'eon.js', re: /\\bvar RELEASE='[^']*'/ }
];
export function hashedFiles(src = SRC) {
  return walk(src).filter(rel => rel !== 'sw.js' && rel !== 'index.html' && rel !== 'version.json').sort();
}
`;
  const GOOD = [
    { file: 'eon.js', regex: "\\bvar VER='[^']*'" },
    { file: 'eon.js', regex: "\\bvar RELEASE='[^']*'" }
  ];
  const SKIP = ['sw.js', 'index.html', 'version.json'];
  const go = (d) => run(join(d, 'pin'), join(d, 'main-products.json'), 'eon', join(d, 'repo'));

  try {
    cases++;
    {
      const r = go(fixture(GOOD, SKIP, RULE));
      check('a pin that matches the product\'s own tool is quiet', r.code === 0 && r.lines.length === 1, `exit ${r.code}`);
    }
    cases++;
    {
      const r = go(fixture([GOOD[0]], SKIP, RULE));
      check('a pin missing a literal the product blanks fails, and names it',
        r.code === 1 && r.lines.some(l => /RELEASE/.test(l)), `exit ${r.code}`);
    }
    cases++;
    {
      const r = go(fixture(GOOD, SKIP, RULE.replace(" && rel !== 'version.json'", '')));
      check('a pin that skips a carrier the product hashes fails, and names it',
        r.code === 1 && r.lines.some(l => /version\.json/.test(l)), `exit ${r.code}`);
    }
    cases++;
    {
      const r = go(fixture(GOOD, SKIP, 'const NOTHING = 1;\n'));
      check('a rule that cannot be read is not a pass', r.code === 3, `exit ${r.code}`);
    }
  } finally {
    for (const d of tmp) { try { rmSync(d, { recursive: true, force: true }); } catch (e) {} }
  }
  if (cases !== CASES) { failed++; console.log(`FAIL  ${cases} of ${CASES} cases ran`); }
  console.log(`pin-blank-guard --selftest: ${cases}/${CASES} cases, ${failed ? failed + ' failure(s)' : 'every case passed'}`);
  return failed ? 1 : 0;
}

if (argv.includes('--selftest')) process.exit(selftest());

const pinDir = arg('pin', 'pinned');
const mainProducts = arg('main', '');
const product = arg('product', '');
const repo = arg('repo', '.');
if (!mainProducts || !product) {
  console.error('usage: pin-blank-guard.mjs --pin <dir> --main <products.json> --product <name> --repo <tree> | --selftest');
  process.exit(3);
}
const result = run(pinDir, mainProducts, product, repo);
for (const l of result.lines) (result.code === 0 ? console.log : console.error)(l);
process.exit(result.code);
