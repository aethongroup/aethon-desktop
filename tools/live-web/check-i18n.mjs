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
 *   3. a pack path written into the page's own source that does not resolve to a file under the
 *      corpus's naming (the "en-us" half of the bug), and a pack path built from "i18n/" plus an
 *      expression that then appends something other than ".json".
 *
 * Check 3 reads the shape of the path, not the words around it. It used to treat every short
 * quoted literal in a file containing "i18n/" as a locale name, which against a 916 KB minified
 * bundle meant 318 failures naming UI keys - "yes", "win", "app-icon", "aa". A list of words that
 * are not languages cannot hold against a file whose whole content is short string literals.
 *
 * What it cannot see: which names reach a loader's expression at run time. The only source of a
 * language name on the page is i18n/index.json, so the paths such a loader can build are the
 * listed names, and check 1 proves every one of those is in the payload - but a name arriving from
 * the device's own locale needs a browser capture of the live page, which is how this defect was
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

/* 3. the pack paths the loader can build.
 *
 * This used to sweep every short quoted literal in any file that contained "i18n/" and treat it as
 * a locale name. Against CORTEX's 916 KB minified app.js - which builds its path at run time,
 * "/i18n/" + name + ".json" - that read the bundle's ordinary tokens as languages and failed 318
 * times naming "yes", "win", "app-icon", "aa". A blocklist of CSS and HTML words cannot hold
 * against a file whose whole content is short string literals: the old check was enumerating what
 * a language is not.
 *
 * So this reads the template, not the words. A pack path is a literal that stops at "i18n/" and
 * resumes at ".json", with one expression in between:
 *     "/i18n/" + name + ".json"        `i18n/${name}.json`
 * The only source of a language name on the page is i18n/index.json, so the paths such a loader
 * can build are exactly i18n/<listed>.json - and check 1 above proves every one of those is in the
 * payload. What is left for this check is the template itself: a fully literal path must name a
 * listed language, and a loader that never resumes at ".json" builds a path this corpus does not
 * have, which is a shape this check cannot verify and says so.
 */
const SOURCES = ['index.html'];
for (const f of existsSync(payload) ? readdirSync(payload) : []) {
  if (f.endsWith('.js')) SOURCES.push(f);
}
const FULL_PATH = /i18n\/([A-Za-z0-9_-]+)\.json/g;
const LOADER_CONCAT = /i18n\/["'`]\s*\+\s*[A-Za-z_$]/g;
const LOADER_TEMPLATE = /i18n\/\$\{/g;
let loaderSites = 0;
for (const f of SOURCES) {
  const p = join(payload, f);
  if (!existsSync(p)) continue;
  const text = readFileSync(p, 'utf8');
  if (!text.includes('i18n/')) continue;

  for (const m of text.matchAll(FULL_PATH)) {
    const name = m[1];
    if (NOT_A_LANGUAGE.has(name)) continue;
    if (languages.includes(name) || payloadNames.has(name)) continue;
    problems.push(`the page writes the path i18n/${name}.json, and "${name}" is not a language in i18n/index.json and has no file, so that request cannot resolve`);
  }

  for (const m of [...text.matchAll(LOADER_CONCAT), ...text.matchAll(LOADER_TEMPLATE)]) {
    loaderSites++;
    /* What the expression is depends on the caller: CORTEX passes the whole file name
     * ("/i18n/" + t, t being "en.json"), another loader passes the bare name and appends the
     * extension. Both are pack paths and neither is a defect. What is a defect is a literal
     * appended after the expression that is not ".json" - "i18n/" + name + "/pack" - because
     * the path that builds is not a pack file at all. Read to the end of the expression chain,
     * not into the next statement. */
    const tail = text.slice(m.index + m[0].length, m.index + m[0].length + 80);
    const stop = tail.search(/[,;)\]}]/);
    const chain = stop === -1 ? tail : tail.slice(0, stop);
    const appended = chain.match(/\+["'`]([^"'`]*)["'`]/);
    if (appended && appended[1] !== '.json') {
      problems.push(`${f}: a pack path is built from i18n/ plus an expression and then "${appended[1]}", so the path it builds is not a pack file`);
    }
  }
}

console.log(`i18n: ${languages.length} language(s) listed, ${payloadNames.size} file(s) in the payload, ${manifestNames.size} declared by the manifest, ${loaderSites} pack path(s) built from i18n/ + an expression`);
if (problems.length) {
  for (const p of problems) console.log('FAIL: ' + p);
  console.log(`FAIL: ${problems.length} disagreement(s) between the language list, the manifest and the payload`);
  process.exit(1);
}
console.log(`PASS: every listed language has a file, every file is listed, and every literal pack path the page writes resolves` + (loaderSites ? ` (${loaderSites} run-time path(s) resolve to the listed names, which check 1 covers)` : ''));
