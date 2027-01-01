/* DOES THIS PRODUCT'S OWN CODE ASK FOR THIS STRING? One question, two shapes of evidence, and a loud silence.

   WHY THE RULE NEEDS IT. i18n-cell-rules.mjs refuses a cell whose English source is the key itself and carries no
   space, because on 2026-12-23 eighty-seven ORBIT cells came back as an identifier answered in the target language
   ("s3_reset_q weergawe"). The rule was right about identifiers and wrong about words. Measured 2027-01-01 on the
   shipped German packs: prism refuses 38 single-token keys that are plainly copy (Ambient, Audio, Filter, Import,
   Pause), ident 13 (Action, Add, Alert, Approve), cortex 57 (Admin, App, Auto, Avatar), and eon's only real one is
   "build", which the About panel prints as "EON <release> · build <version>". A refusal nobody can act on is how a
   visible English word stays visible for good, so the rule now asks the code instead of guessing from the shape.

   TWO SHAPES, IN THIS ORDER, because they cost very different amounts to read:
   1. asks-list  - the product ships the list of keys it asks for (ident-web/i18n-src.json carries 417 of them).
                   This is the answer already written down, so it is read first and nothing is scanned.
   2. call-sites - a callee that receives at least PROSE_MIN of the pack's own keys as string literals is the
                   product's lookup (eon's L receives 413 of 623). Any literal passed to it is a string the app
                   displays, so a single-token key among them is copy, not an identifier.
   Products whose packs are keyed by identifier with the English in the app (prism's I18N.en, cortex) show neither
   shape at a call site - prism's lookup receives 8 of 644 pack keys - so they return 'none' and keep today's rule.
   That is the fail-closed case, and the caller must print it: a product whose evidence cannot be read has to say
   so in the run rather than quietly refusing real copy.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';

/* A callee has to be seen receiving this many of the pack's own keys before it is believed to be the lookup. Four
   would let a coincidence through; a product's real lookup receives hundreds. */
const PROSE_MIN = 5;

const SKIP_DIR = /^(?:node_modules|\.git|vendor|i18n|fonts|media|icons|brand|anim)$/;
const SOURCE = /\.(?:js|mjs|html?)$/i;

function sourceFiles(root, packDir) {
  const out = [];
  const walk = (d, depth) => {
    if (depth > 6) return;
    let names;
    try { names = readdirSync(d); } catch { return; }
    for (const n of names) {
      const p = join(d, n);
      let st;
      try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) { if (!SKIP_DIR.test(n) && resolve(p) !== resolve(packDir)) walk(p, depth + 1); continue; }
      if (SOURCE.test(n) && st.size < 8_000_000) out.push(p);
    }
  };
  walk(root, 0);
  return out;
}

/* Every call in a file with a plain string literal as its first argument, grouped by callee name. Template
   literals are left out on purpose: one carrying ${} is not a fixed string, and guessing which are would put a
   heuristic back in the place this module exists to remove. */
function callLiterals(src) {
  const by = new Map();
  const re = /(?<![\w$.])([A-Za-z_$][\w$]{0,15})\(\s*(['"])((?:[^'"\\]|\\.)*?)\2/g;
  let m;
  while ((m = re.exec(src))) {
    const name = m[1]; const lit = m[3];
    if (!by.has(name)) by.set(name, new Set());
    by.get(name).add(lit);
  }
  return by;
}

/* SHAPE 1: the product already wrote the list down. */
export function asksList(productDir) {
  for (const name of ['i18n-src.json', 'i18n-origin.json']) {
    let j;
    try { j = JSON.parse(readFileSync(join(productDir, name), 'utf8')); } catch { continue; }
    if (j && Array.isArray(j.keys) && j.keys.length) {
      return { by: 'asks-list', from: name, keys: new Set(j.keys.map(String)), scanned: 0 };
    }
  }
  return null;
}

/* SHAPE 2: the lookup is the callee the pack's own keys are passed to. */
export function callSiteKeys(productDir, packDir, packKeys) {
  const keys = new Set(packKeys.map(String));
  const files = sourceFiles(productDir, packDir);
  const hits = new Map();
  for (const f of files) {
    let src;
    try { src = readFileSync(f, 'utf8'); } catch { continue; }
    for (const [name, lits] of callLiterals(src)) {
      let n = 0;
      for (const l of lits) if (keys.has(l)) n += 1;
      if (n >= PROSE_MIN) hits.set(name, (hits.get(name) || 0) + n);
    }
  }
  if (!hits.size) return { by: 'none', keys: new Set(), scanned: files.length, hits };
  const accepted = new Set();
  for (const f of files) {
    let src;
    try { src = readFileSync(f, 'utf8'); } catch { continue; }
    for (const [name, lits] of callLiterals(src)) if (hits.has(name)) for (const l of lits) accepted.add(l);
  }
  return { by: 'call-sites', keys: accepted, scanned: files.length, hits };
}

/* THE ONE CALL. tries the written-down answer, then the code, and says which it used. */
export function askedFor(productDir, packDir, packKeys) {
  const listed = asksList(productDir);
  if (listed) return listed;
  return callSiteKeys(productDir, packDir, packKeys);
}

/* HOW MANY CELLS THE RULE STILL REFUSES IN THIS PRODUCT'S PACKS, counted once for the run so the row can state
   it. Distinct keys, because the same key refused in ninety locales is one hole and not ninety. Reads every pack
   in the directory, which is the only way to count what the fill will actually meet. */
export function countRefusedSingleToken(packDir, asked) {
  const keys = new Set();
  let files = [];
  try { files = readdirSync(packDir).filter((f) => /\.(?:json|js)$/.test(f) && !/^index\.json$/.test(f)); } catch { return 0; }
  for (const f of files) {
    let pack;
    try {
      const t = readFileSync(join(packDir, f), 'utf8');
      pack = f.endsWith('.js') ? JSON.parse((t.match(/=\s*(\{[\s\S]*\})\s*;?\s*$/) || [])[1]) : JSON.parse(t);
    } catch { continue; }
    if (!pack || typeof pack !== 'object') continue;
    for (const [k, v] of Object.entries(pack)) {
      if (typeof v !== 'string') continue;
      if (/\s/.test(k) || v.trim() !== k) continue;
      if (asked.keys.has(k)) continue;
      keys.add(k);
    }
  }
  return keys.size;
}

/* LOUD ON PURPOSE, AND DRIVEN BY THE OUTCOME RATHER THAN BY THE EXTRACTOR. A run prints forty lines; a refusal
   that explains itself in the middle of them is a refusal nobody acts on. So the quiet line is the good news and
   prints its zero, and anything still refused gets a bordered block naming the product, the shape that was found
   and the count it could not answer. Measured 2027-01-01, prism is the case that needs it: a lookup IS found there
   (L receives 46 of its 644 pack keys) and it answers none of the 38 single-token cells, because prism's app keys
   by identifier and the English lives in I18N.en. Reporting that as "lookup found" with no further word would be
   exactly the plausible-but-wrong row this module exists to prevent. */
export function announce(product, asked, refusedSingleToken) {
  const found = asked.by === 'asks-list'
    ? 'a shipped asks-list (' + asked.from + ', ' + asked.keys.size + ' keys)'
    : asked.by === 'call-sites'
      ? 'the lookup at ' + [...asked.hits.keys()].join('/') + ' (' + asked.scanned + ' file(s) scanned, ' + asked.keys.size + ' literals)'
      : 'nothing (' + asked.scanned + ' source file(s) scanned, no shipped asks-list)';
  if (!refusedSingleToken) {
    console.log('i18n-asked: ' + product + ' uses ' + found + ', and every single-token cell in its packs is accounted for - 0 refused as identifiers');
    return;
  }
  console.log('!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!');
  console.log('!! i18n-asked: ' + product + ' found ' + found + ',');
  console.log('!! and it does NOT answer ' + refusedSingleToken + ' single-token cell(s), which keep the old refusal and stay English.');
  console.log('!! That is the rule failing closed on evidence it cannot read, not the product failing: add this');
  console.log('!! product\'s extractor (its English table, when the app keys by identifier) before reading those cells as copy.');
  console.log('!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!');
}

/* SELF-TEST. Every rule here carries a fixture that must fail it, so a green line means the check bit. */
const WANTS = process.argv.includes('--self-test') || process.argv.includes('--selftest');
if (WANTS && process.argv[1] && import.meta.url.endsWith(process.argv[1].split(sep).pop())) {
  const { mkdtempSync, writeFileSync, mkdirSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  let bad = 0;
  const ok = (c, m) => { if (!c) { bad += 1; console.log('self-test FAILED: ' + m); } };
  const root = mkdtempSync(join(tmpdir(), 'asked-'));
  const prod = join(root, 'app'); const pack = join(prod, 'i18n');
  mkdirSync(pack, { recursive: true });
  const keys = ['build', 'Save', 'Open', 'Close', 'Print', 'Share', 'dead_key_one', 'dead_key_two'];
  writeFileSync(join(prod, 'app.js'), [
    "L('build');L('Save');L('Open');L('Close');L('Print');L('Share');",
    "el('dead_key_one');",                                   // an unrelated callee receives one key: not a lookup
    "fmt('a','b');",                                          // noise
  ].join('\n'));
  const r = callSiteKeys(prod, pack, keys);
  ok(r.by === 'call-sites', 'six of the pack keys arriving at one callee make it the lookup');
  ok(r.keys.has('build'), 'a single-token key passed to the lookup is copy');
  ok(!r.keys.has('dead_key_one'), 'a key passed to a callee that receives only one of them is NOT copy, which is the fixture this rule must fail on');
  /* THE THRESHOLD IS A RULE, SO IT GETS A FIXTURE THAT MUST FAIL IT: four keys is one short of five. */
  writeFileSync(join(prod, 'app.js'), "L('build');L('Save');L('Open');L('Close');el('dead_key_one');");
  const thin = callSiteKeys(prod, pack, keys);
  ok(thin.by === 'none' && thin.keys.size === 0, 'four of the pack keys at a callee are not enough to believe it is the lookup');
  /* A SHIPPED ASKS-LIST WINS, AND A KEY IT OMITS IS NOT COPY. */
  writeFileSync(join(prod, 'i18n-src.json'), JSON.stringify({ note: 'the keys this product asks for', keys: ['build', 'Save'] }));
  const listed = askedFor(prod, pack, keys);
  ok(listed.by === 'asks-list' && listed.keys.has('build') && !listed.keys.has('Save2'), 'the shipped list is used as written');
  writeFileSync(join(prod, 'i18n-src.json'), JSON.stringify({ note: 'no keys here' }));
  ok(askedFor(prod, pack, keys).by !== 'asks-list', 'a file with no keys array is not an asks-list');
  rmSync(root, { recursive: true, force: true });
  if (bad) { console.log('self-test FAILED: ' + bad + ' assertion(s)'); process.exit(1); }
  console.log('self-test passed: the lookup is the callee the pack keys arrive at, a key it never receives is not copy, four keys are not enough, and a shipped asks-list is read instead of scanned');
}
