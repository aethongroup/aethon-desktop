#!/usr/bin/env node
// Two file lists decide what a desktop product ships, and nothing said they had to agree.
//
// Measured on 2026-12-21, three times in one hour, all in CORTEX 5.162.20:
//   - main.js loads icon.png, tb-preload.js and titlebar.html from __dirname. products.json's desktop.files did
//     not name them, so the payload left them out and the payload gate refused it (run 50847940530). A CORTEX
//     app with no icon and no titlebar was one build away.
//   - updater.cjs requires ./apply-update.cjs. products.json named it; electron-builder's build.files in the
//     product's package.json did not, so the AppImage and the dmg would have crashed on start with
//     "Cannot find module" (run 50848810419).
//
// Two lists, one payload and one package, and a file in one and not the other is either a build that cannot start
// or a file that ships and nothing uses. So they must name the same set, and a deliberate difference has to be
// written down here with the reason - not left for the next person to rediscover from a red leg.
//
// Run: node tools/ci/check-desktop-file-lists.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();

// Differences that are real and intended, each with the reason. A difference not listed here fails.
const ALLOWED = {
  // electron-builder always packs package.json and the whole web tree; products.json names package.json because
  // the payload packs files one by one, and names the web tree separately in desktop.web_dir.
  '*': {
    onlyProducts: ['package.json'],
    onlyBuilder: [],
    // electron-builder's own resources - the installers' icons and hooks it reads from its config, not files the
    // app loads at run time. They are named in the builder config and never required by main.js.
    builderResources: ['build/after-install.sh', 'build/icon.ico', 'build/icon.png', 'icon.ico', 'icon.icns'],
  },
};

// Globs are not file names: the web tree is declared as web_dir and matched by a pattern.
const isPattern = (f) => f.includes('*');

// A pattern in the builder's list still packs the files under it, so a literal name in products.json that a
// pattern covers is not a difference - it is the same file named twice, once by name and once by directory.
// Measured 2026-12-22: PRISM's build.files carries tools/**/* and products.json names
// tools/drive-chain-selftest.js, and this check called that "named in products.json but not packed by
// electron-builder ... the app throws Cannot find module on start" about a file the package does carry.
// A gate that reports a missing module the package ships is a gate that will be read past on the day a
// module really is missing, so patterns are resolved here rather than filtered out.
const patternToRegExp = (pat) => new RegExp('^' + pat
  .replace(/[.+^${}()|[\]\\]/g, '\\$&')
  .replace(/\*\*\//g, '\u0000')
  .replace(/\*\*/g, '\u0001')
  .replace(/\*/g, '[^/]*')
  .replace(/\u0000/g, '(?:.*/)?')
  .replace(/\u0001/g, '.*') + '$');
const coveredByPattern = (file, patterns) => patterns.some((pat) => patternToRegExp(pat).test(file));

function readJson(p) { return JSON.parse(readFileSync(p, 'utf8')); }

const products = readJson(join(ROOT, 'tools/release/products.json'));
const table = products.products || products;

const problems = [];
let checked = 0;

for (const [name, entry] of Object.entries(table)) {
  const desktop = entry && entry.desktop;
  if (!desktop || !desktop.dir || !Array.isArray(desktop.files)) continue;
  const pkgPath = join(ROOT, desktop.dir, 'package.json');
  let pkg;
  try { pkg = readJson(pkgPath); } catch { problems.push(`${name}: ${desktop.dir}/package.json could not be read, so what its package ships was not checked.`); continue; }
  const builder = (pkg.build && Array.isArray(pkg.build.files)) ? pkg.build.files : null;
  if (!builder) {
    problems.push(`${name}: ${desktop.dir}/package.json declares no build.files, so electron-builder packs its own default and nothing here can be compared with products.json.`);
    continue;
  }
  const allow = { ...ALLOWED['*'], ...(ALLOWED[name] || {}) };
  // A broad glob packs everything, so there is nothing to compare: the list is not a list of files.
  if (builder.some((f) => f === '**/*' || f === '*')) {
    console.log(`  ${name}: electron-builder packs ${builder.filter((f) => f === '**/*' || f === '*')[0]}, so the whole tree ships and the two lists cannot disagree`);
    checked++;
    continue;
  }
  const prodSet = new Set(desktop.files.filter((f) => !isPattern(f)));
  const buildSet = new Set(builder.filter((f) => !isPattern(f)));
  const builderPatterns = builder.filter((f) => isPattern(f) && f !== '**/*' && f !== '*');
  const onlyProducts = [...prodSet].filter((f) => !buildSet.has(f) && !coveredByPattern(f, builderPatterns) && !allow.onlyProducts.includes(f) && !(allow.builderResources || []).includes(f));
  const onlyBuilder = [...buildSet].filter((f) => !prodSet.has(f) && !allow.onlyBuilder.includes(f) && !(allow.builderResources || []).includes(f));
  checked++;
  if (onlyProducts.length || onlyBuilder.length) {
    const bits = [];
    if (onlyProducts.length) bits.push(`named in products.json but not packed by electron-builder: ${onlyProducts.join(', ')} (the payload would carry them and the package would not, so the app throws Cannot find module on start)`);
    if (onlyBuilder.length) bits.push(`packed by electron-builder but not named in products.json: ${onlyBuilder.join(', ')} (they ship, and the payload does not carry them - main.js loading one is a crash on start)`);
    problems.push(`${name} (${desktop.dir}): ${bits.join('; ')}. Fix the list that is wrong, or add the difference to ALLOWED in this file with the reason.`);
  }
}

if (!checked) {
  problems.push('no product declared both desktop.dir and desktop.files, so nothing was compared - this check cannot pass by finding nothing.');
}

if (problems.length) {
  console.log(`FAIL: ${problems.length} product(s) whose two file lists disagree:`);
  for (const p of problems) console.log(`  - ${p}`);
  process.exit(1);
}
console.log(`PASS: ${checked} product(s) - electron-builder's files and products.json's desktop.files name the same set`);
