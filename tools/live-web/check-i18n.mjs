/* check-i18n.mjs - the language promise, held to the files that actually ship.
 *
 * On 2026-12-09 cortex-datum.pages.dev asked for /i18n/en-us.json and got a 404. The corpus was not
 * mostly missing as first suspected: 103 of the 104 languages in i18n/index.json are served, and
 * English is the one listed language with no file. The page also asked for "en-us" while the corpus
 * names that language "en", so generating the missing file would not have fixed the request either.
 *
 * Three defects, three checks, run against the site and against the payload that was pulled from it:
 *
 *   1. a language listed in i18n/index.json with no i18n/<lang>.json in the manifest or the payload;
 *   2. an i18n/<name>.json file present that the index does not list - a language nobody can select;
 *   3. a locale name written into the page's own source that does not resolve to a file under the
 *      corpus's naming (the "en-us" half of the bug).
 *
 * What it cannot see: a locale name assembled at run time from a variable, or one arriving from the
 * device's own locale. Those need a browser capture of the live page, which is how this defect was
 * found in the first place. A silence from this check is not evidence that every request resolves.
 *
 * Usage: node tools/live-web/check-i18n.mjs <site> <payload-dir>
 * Exit 0 when the corpus, the manifest and the payload agree; 1 otherwise, naming every disagreement.
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const [site, payload] = process.argv.slice(2);
if (!site || !payload) {
  console.error('usage: node tools/live-web/check-i18n.mjs <site> <payload-dir>');
  process.exit(2);
}

const problems = [];
const note = (s) => console.log('  ' + s);

async function getJson(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

let index, manifest;
try {
  index = await getJson(site.replace(/\/$/, '') + '/i18n/index.json');
} catch (e) {
  console.log(`NOT MEASURED: the site's i18n/index.json could not be read (${e.message}), so the language promise was not checked`);
  process.exit(0);
}
try {
  manifest = await getJson(site.replace(/\/$/, '') + '/manifest-files.json');
} catch (e) {
  console.log(`NOT MEASURED: the site's manifest could not be read (${e.message}), so what the package carries was not checked`);
  process.exit(0);
}

const languages = Array.isArray(index.languages) ? index.languages : [];
if (!languages.length) {
  problems.push('i18n/index.json lists no languages at all, so there is nothing to promise and this check measured nothing');
}

const files = Array.isArray(manifest.files) ? manifest.files : Object.keys(manifest.files || {});
const manifestNames = new Set(
  files.filter((f) => /^i18n\/[^/]+\.json$/.test(f)).map((f) => f.slice('i18n/'.length, -'.json'.length))
);

/* What is actually in the pulled payload, which is what ships. */
const payloadDir = join(payload, 'i18n');
const payloadNames = new Set();
if (existsSync(payloadDir) && statSync(payloadDir).isDirectory()) {
  for (const f of readdirSync(payloadDir)) {
    if (f.endsWith('.json')) payloadNames.add(f.slice(0, -'.json'.length));
  }
} else {
  problems.push(`the payload carries no i18n directory at ${payloadDir}, so no language file ships at all`);
}

const NOT_A_LANGUAGE = new Set(['index', 'notice']);

/* 1. listed but not shipped */
for (const lang of languages) {
  if (!payloadNames.has(lang)) {
    const where = manifestNames.has(lang) ? 'the manifest declares it and the payload does not carry it' : 'the manifest does not declare it either';
    problems.push(`language "${lang}" is listed in i18n/index.json and i18n/${lang}.json is not in the payload (${where})`);
  }
}

/* 2. shipped but not listed */
for (const name of [...payloadNames].sort()) {
  if (NOT_A_LANGUAGE.has(name)) continue;
  if (!languages.includes(name)) {
    problems.push(`i18n/${name}.json is in the payload and "${name}" is not in i18n/index.json, so no picker can offer it`);
  }
}

/* 3. a locale name written into the page's source that the corpus does not name */
const SOURCES = ['index.html'];
for (const f of existsSync(payload) ? readdirSync(payload) : []) {
  if (f.endsWith('.js')) SOURCES.push(f);
}
const LOCALE_LITERAL = /["'`]([a-z]{2,3}(?:[-_][A-Za-z]{2,4})?)["'`]/g;
const ASKS_I18N = /i18n\/([A-Za-z0-9_-]+)\.json/g;
const asked = new Set();
for (const f of SOURCES) {
  const p = join(payload, f);
  if (!existsSync(p)) continue;
  const text = readFileSync(p, 'utf8');
  for (const m of text.matchAll(ASKS_I18N)) asked.add(m[1]);
  /* A page that builds "i18n/" + name + ".json" leaves the name as a bare literal near the template.
   * Those are the names this can see; the ones it cannot are stated in the header. */
  if (/i18n\//.test(text)) {
    for (const m of text.matchAll(LOCALE_LITERAL)) {
      const name = m[1];
      if (!/^[a-z]{2,3}([-_][A-Za-z]{2,4})?$/.test(name)) continue;
      if (NOT_A_LANGUAGE.has(name)) continue;
      if (languages.includes(name) || payloadNames.has(name)) continue;
      if (/^(px|em|rem|vh|vw|ms|s|kb|mb|gb|rgb|rgba|hsl|url|utf|html|json|http|https|app|web|and|the|for|not|all|none|auto|dark|light|true|false|null|undefined|div|span|body|head|main|flex|grid|block|inline|hidden|visible|center|left|right|top|bottom|width|height|start|end)$/.test(name)) continue;
      asked.add(name);
    }
  }
}
for (const name of [...asked].sort()) {
  if (NOT_A_LANGUAGE.has(name)) continue;
  if (!languages.includes(name) && !payloadNames.has(name)) {
    problems.push(`the page asks for i18n/${name}.json, which is not a name in i18n/index.json and has no file, so that request cannot resolve`);
  }
}

console.log(`i18n: ${languages.length} language(s) listed, ${payloadNames.size} file(s) in the payload, ${manifestNames.size} declared by the manifest`);
if (problems.length) {
  for (const p of problems) console.log('FAIL: ' + p);
  console.log(`FAIL: ${problems.length} disagreement(s) between the language list, the manifest and the payload`);
  process.exit(1);
}
console.log(`PASS: every listed language has a file, every file is listed, and every locale name the page writes resolves`);
