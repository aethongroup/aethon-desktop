/* The packaged app and the site are two trees carrying one set of English keys.
 *
 * Measured 2026-12-11: shade.js shows its empty-state sentence through t(), the ku pack carries a real
 * translation, and cortex/desk-src/app/i18n/en.json did not carry the key at all. English worked by
 * accident - t() returns the key when it is missing, and the key is the English sentence - so the one
 * language nobody checks was the fragile one. The same drift had already happened for 'More'.
 *
 * What this checks, and what it used to check. Until 2026-12-12 it required the two dictionaries to hold
 * exactly the same keys. That is only true while both trees happen to ask for the same strings, and on
 * 2026-12-12 a site-only string ("More actions", asked by src/apps/files.js and by nothing in the desk app)
 * turned it red on every commit that carried it - including a LUCID release branch whose only commit was a
 * janitor script. The colour was right about a difference and wrong about a defect, which costs more than a
 * missing check: it teaches everyone to ignore the gate.
 *
 * So the rule is now the one the comment always meant: a key that exists in one dictionary and not the other
 * is a failure only if the tree whose dictionary lacks it actually asks for it. A key only one tree asks for
 * is a difference, printed and not failed on, because the other tree has nothing to show for it.
 *
 *   node tools/check-desk-i18n-parity.mjs            (from cortex/site-src)
 *   node tools/check-desk-i18n-parity.mjs --json
 *   node tools/check-desk-i18n-parity.mjs --self-test
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const SITE = dirname(dirname(fileURLToPath(import.meta.url)));
const CORTEX = dirname(SITE);
const DESK = join(CORTEX, 'desk-src', 'app');

const load = (p, what) => {
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) { console.error('i18n parity: FAIL - cannot read the ' + what + ' dictionary at ' + p + ': ' + e.message); process.exit(1); }
};

/* Does this tree's own source ask for the key? A literal search of the strings the source carries, which is
   the same question t() asks at runtime and needs no parser. */
function asksFor(root, keys) {
  const hits = new Map();
  const want = new Set(keys);
  const walk = (dir) => {
    let entries;
    try { entries = readdirSync(dir); } catch (e) { return; }
    for (const f of entries) {
      const p = join(dir, f);
      let st;
      try { st = statSync(p); } catch (e) { continue; }
      if (st.isDirectory()) { if (!/node_modules|^\.git$|i18n$/.test(f)) walk(p); continue; }
      if (!/\.(js|mjs|html|css)$/.test(f)) continue;
      let text;
      try { text = readFileSync(p, 'utf8'); } catch (e) { continue; }
      for (const k of want) {
        if (hits.has(k)) continue;
        if (text.includes(k)) hits.set(k, p);
      }
      if (hits.size === want.size) return;
    }
  };
  walk(root);
  return hits;
}

function check({ sitePath, deskPath, deskRoot, siteRoot, quiet }) {
  const site = load(sitePath, 'site');
  const desk = load(deskPath, 'desktop');
  const onlySite = Object.keys(site).filter((k) => !(k in desk));
  const onlyDesk = Object.keys(desk).filter((k) => !(k in site));
  /* Only the keys whose tree does not have them are worth a search: the question is whether that tree asks
     for a string its dictionary cannot answer. */
  const siteGap = asksFor(deskRoot, onlySite);
  const deskGap = asksFor(siteRoot, onlyDesk);
  const real = [...siteGap.keys()].map((k) => ({ key: k, missingFrom: 'desktop', dict: deskPath, usedIn: siteGap.get(k) }))
    .concat([...deskGap.keys()].map((k) => ({ key: k, missingFrom: 'site', dict: sitePath, usedIn: deskGap.get(k) })));
  const benign = onlySite.filter((k) => !siteGap.has(k)).map((k) => ({ key: k, only: 'site' }))
    .concat(onlyDesk.filter((k) => !deskGap.has(k)).map((k) => ({ key: k, only: 'desk' })));
  return { site: Object.keys(site).length, desk: Object.keys(desk).length, sitePath, deskPath, onlySite, onlyDesk, real, benign };
}

function report(r, { json, quiet }) {
  if (json) { console.log(JSON.stringify(r, null, 1)); }
  else if (!quiet) {
    console.log('i18n parity: site ' + r.site + ' keys, desktop ' + r.desk + ' keys');
    for (const b of r.benign) console.log('  ' + b.only + '-only, and the other tree does not ask for it: ' + b.key);
  }
  /* One line per finding, naming the dictionary, the key and the file that asks for it. A red that does not
     say which two things were compared cannot be triaged by the person it lands on, and this gate already
     blocked a LUCID release from a CORTEX paths filter once. */
  for (const g of r.real) console.error('  ' + g.missingFrom + ' dictionary ' + g.dict + ' is missing ' + JSON.stringify(g.key) + ', which ' + g.usedIn + ' asks for');
  if (r.real.length) {
    console.error('i18n parity: FAIL - comparing ' + r.sitePath + ' (' + r.site + ' keys) with ' + r.deskPath + ' (' + r.desk + ' keys); ' + r.real.length + ' key(s) are asked for by a tree whose dictionary does not carry them, so that tree shows a fallback instead of a translation');
    return 1;
  }
  if (!json && !quiet) console.log('i18n parity: the two dictionaries agree wherever both trees ask for the same key');
  return 0;
}

if (process.argv.includes('--self-test')) {
  /* Three cases, because the failure this replaces was a check that could not tell a difference from a
     defect: same sets pass, a key the other tree asks for fails, a key it does not ask for passes and says
     so. Each case builds its own little tree, so the fixture cannot drift away from the check. */
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const mk = (files) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'parity-'));
    for (const [rel, body] of Object.entries(files)) {
      const p = path.join(root, rel);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, body);
    }
    return root;
  };
  const cases = [
    { name: 'the same keys pass', files: { 'site/en.json': '{"A":"A","B":"B"}', 'desk/en.json': '{"A":"A","B":"B"}', 'desk/app.js': 't("A")' }, want: 0 },
    { name: 'a key the desk asks for and its dictionary lacks fails', files: { 'site/en.json': '{"A":"A","B":"B"}', 'desk/en.json': '{"A":"A"}', 'desk/app.js': 'x=t("B")' }, want: 1 },
    { name: 'a site-only key the desk never asks for passes', files: { 'site/en.json': '{"A":"A","B":"B"}', 'desk/en.json': '{"A":"A"}', 'desk/app.js': 'x=t("A")' }, want: 0 },
  ];
  let bad = 0;
  for (const c of cases) {
    const root = mk(c.files);
    const r = check({ sitePath: path.join(root, 'site/en.json'), deskPath: path.join(root, 'desk/en.json'), deskRoot: path.join(root, 'desk'), siteRoot: path.join(root, 'site') });
    const got = report(r, { json: false, quiet: true });
    const ok = got === c.want;
    if (!ok) bad++;
    console.log((ok ? 'ok   ' : 'FAIL ') + c.name + ' (exit ' + got + ', wanted ' + c.want + ')');
  }
  process.exit(bad ? 1 : 0);
}

const r = check({ sitePath: join(SITE, 'public', 'i18n', 'en.json'), deskPath: join(DESK, 'i18n', 'en.json'), deskRoot: DESK, siteRoot: join(SITE, 'src') });
process.exit(report(r, { json: process.argv.includes('--json'), quiet: false }));
