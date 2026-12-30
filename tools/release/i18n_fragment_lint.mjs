// Lint: a locale value must be a value, not a fragment of an instruction or a captured menu.
//
// Why this exists: lucid-web/i18n/la.js carried "Color \nshould be \nColores" and forge-site/i18n/la.json
// carried the same line. Both passed every gate, because the guard runs in the translation worker on
// the way in and nothing checked a pack on the way out. A leaked instruction reaches a user as
// visible text in the product, which is worse than an English value: English reads as untranslated.
//
// A newline alone is not evidence. Long sentences legitimately span lines - Latin's provider-error
// message does, with blank lines around its "(Res technicae: {error})" line - so a newline only
// counts when what follows it is an English instruction.
//
// Usage:  node i18n_fragment_lint.mjs            lint every product pack
//         node i18n_fragment_lint.mjs --self-test  prove the rules can fail
import fs from 'fs';
import { fileURLToPath } from 'node:url';
import path from 'path';
import vm from 'vm';
import { eonAndroidPacks, eonTreeDir } from './eon-tree.mjs';
import { placeholdersKept } from './i18n_roundtrip_prover.mjs';

/* AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
   --selftest quietly ran its live check for --self-test, the spelling used everywhere else in the tree: a
   misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and any
   other argument that starts with -- stops the script by name. A positional argument is left alone. */
/* THE GUARD BELONGS TO THIS SCRIPT AS A PROGRAM, NOT TO EVERY PROGRAM THAT IMPORTS IT. It read the parent's
   argv, so importing this module from a script with any flag of its own killed that script at import time:
   measured 2026-12-30, `i18n_route_fill.mjs --endpoint http://127.0.0.1:8099` - the fill's own documented
   way to prove a refusal path against a local stub without spending a neuron - died with "REFUSED: this
   script does not take --endpoint" before it read a pack. A module is not a program; the same rule the fill
   itself already applies. */
/* IS THIS MODULE THE PROGRAM? The realpath, not a filename pattern: a symlink, a relative invocation from
   another directory or a copy under a different name all resolve to the same file, and a regex on argv[1]
   reads every one of them as "not the program" and skips the guard entirely. */
const IS_PROGRAM = (() => {
  if (!process.argv[1]) return false;
  try {
    const a = fs.realpathSync(process.argv[1]);
    const b = fs.realpathSync(fileURLToPath(import.meta.url));
    return a === b;
  } catch { return false; }
})();
const MODE_ARGV = IS_PROGRAM ? process.argv.slice(2) : [];
const SELFTEST_FLAG = MODE_ARGV.some((a) => a === '--self-test' || a === '--selftest');
if (IS_PROGRAM) {
  const unknown = MODE_ARGV.find((a) => a.startsWith('--') && a !== '--self-test' && a !== '--selftest');
  if (unknown) {
    console.log(`REFUSED: this script does not take ${JSON.stringify(unknown)}. It accepts --self-test (or --selftest), and nothing else.`);
    process.exit(2);
  }
}

const INSTRUCTION_LINE = /^\s*(should be|should read|means|meaning|translate|translation|do not|don't|instead of|note that|note:|i\.e\.|e\.g\.|use |keep )/i;
const OPTIONS_ARTIFACT = /\n\s*@@/;

export function check(key, value) {
  if (typeof value !== 'string') return null;
  if (OPTIONS_ARTIFACT.test(value)) return 'options-artifact';
  const lines = value.split('\n');
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line && INSTRUCTION_LINE.test(line)) return 'instruction-line';
  }
  // The key with an English sentence appended is not a translation of the key. A cognate that keeps
  // the key and adds its own grammar is: Tagalog "Case" -> "Case ng titik" and Hausa's
  // "Cloud Identity & Daidaitawa" are correct, so the tail has to contain an English function word
  // before this fires, not merely be longer than the key.
  if (value !== key && value.startsWith(key) && /\s/.test(value.slice(key.length, key.length + 1))) {
    const tail = value.slice(key.length).trim().toLowerCase();
    if (/(^|\s)(the|of|and|with|for|to|is|are|that|this|should|be|not)(\s|$)/.test(tail)) return 'key-plus-sentence';
  }
  return null;
}

/* A VALUE MUST KEEP THE SHAPE OF ITS SOURCE, and until 2026-12-23 nothing checked that.
 *
 * The rule this exists for was asked for by the review lane over NUR's German pack: the work list there includes
 * cells that are FRAGMENTS - ' days', ' min', ' of surah ', ' pages' - which the app concatenates. A reader that
 * sees three words translates them as words, and the result is German that is technically correct and unusable
 * when it is joined to the number beside it. Two things go wrong and both are invisible to every other check: the
 * leading or trailing space is lost (so '5Tage' is rendered), and the terminal punctuation the source carries is
 * dropped or invented. The prover checks placeholders and brand names; this file checked for leaked instructions.
 * Neither looked at whitespace. Measured on the rule itself: shape(' days', 'Tage') returned null before this.
 *
 * What it does NOT claim: that the words are right. It is a shape check, and a wrong translation with the right
 * shape passes it - that is the reader's job, not this one's.
 */
export function shape(source, value) {
  if (typeof source !== 'string' || typeof value !== 'string') return null;
  const lead = (s) => /^\s/.test(s);
  const trail = (s) => /\s$/.test(s);
  if (lead(source) !== lead(value)) return 'leading-space-' + (lead(source) ? 'lost' : 'added');
  if (trail(source) !== trail(value)) return 'trailing-space-' + (trail(source) ? 'lost' : 'added');
  /* The last mark, not the last character: a source ending in a closing quote after its full stop still ends the
     sentence, and requiring the value to end in a quote it never had would be the check inventing a rule. */
  const mark = (s) => { const m = String(s).trim().match(/([.!?:…])["')\]]?$/); return m ? m[1] : ''; };
  const want = mark(source), got = mark(value);
  if (want && want !== got) return 'terminal-mark-' + want + '-to-' + (got || 'none');
  if (!placeholdersKept(source, value)) return 'placeholder';
  return null;
}

const PRODUCTS = [
  ['PRISM', 'prism/desk-src/app/i18n', 'json'],
  ['LUCID', 'lucid-web/i18n', 'js'],
  // EON ships from the Android tree, which is where the packs are built from; the web copy is a
  // mirror, so both are scanned and neither is assumed to agree with the other.
  ['EON', eonAndroidPacks(), 'js'],
  ['EON-web', 'eon-web/i18n', 'js'],
  ['CORTEX', 'cortex/desk-src/app/i18n', 'json'],
  ['FORGE', 'forge-site/i18n', 'json'],
];

function packs(dir, kind) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.' + kind)) continue;
    if (['index.json', 'origin.json', 'notice.json', 'provenance.js', 'folder-seeds.js', 'en.js', 'i18n-origin.json'].includes(f)) continue;
    const p = path.join(dir, f);
    if (kind === 'json') {
      try { out.push([p, { [f.replace('.json', '')]: JSON.parse(fs.readFileSync(p, 'utf8')) }]); } catch (e) {}
    } else {
      const ctx = { window: {} }; vm.createContext(ctx);
      try { vm.runInContext(fs.readFileSync(p, 'utf8'), ctx); } catch (e) { continue; }
      const T = ctx.window.LUCIDTR || ctx.window.EONTR;
      if (T) out.push([p, T]);
    }
  }
  return out;
}

// Only scan when this file is the program being run. Imported for check() by the fill, it must not
// run the whole fleet scan and exit the importer - that is what a module-level main does.
const isMain = process.argv[1] && process.argv[1].endsWith('i18n_fragment_lint.mjs');
const selfTest = isMain && SELFTEST_FLAG;
if (!isMain) { /* imported: check() only */ }
else {
if (selfTest) {
  const cases = [
    ['Color', 'Color \nshould be \nColores', 'instruction-line'],           // the real leaked line
    ['Gradient', 'Gradient\n@@ 1 @@\nHanze', 'options-artifact'],           // a captured menu
    ['Video', 'Video do not use', 'key-plus-sentence'],
    // must pass: a translated paragraph that spans lines, and an ordinary cognate
    ['Sorry, I could not answer just now.\n\n(Technical details: {error})',
      'Ignosce, nunc respondere non potui.\n\n(Res technicae: {error})', null],
    ['Export', 'Exportovat', null],
  ];
  let bad = 0;
  for (const [k, v, want] of cases) {
    const got = check(k, v);
    const ok = got === want;
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${JSON.stringify(v).slice(0, 40)} -> ${got}${ok ? '' : ` (expected ${want})`}`);
  }
  console.log(bad ? `VERDICT FAIL [fragment lint]: ${bad}` : 'VERDICT PASS [fragment lint]: leaked lines and captured menus refused, translated paragraphs pass');
  process.exit(bad ? 1 : 0);
}

let failures = 0;
for (const [name, dir, kind] of PRODUCTS) {
  for (const [file, packsByName] of packs(dir, kind)) {
    for (const [loc, pack] of Object.entries(packsByName)) {
      if (!pack || typeof pack !== 'object') continue;
      for (const [k, v] of Object.entries(pack)) {
        const why = check(k, v);
        if (why) { failures++; console.log(`FAIL ${name} ${loc} ${file} ${JSON.stringify(k)}: ${why} -> ${JSON.stringify(v).slice(0, 90)}`); }
      }
    }
  }
}
console.log(failures ? `VERDICT FAIL [fragment lint]: ${failures} value(s)` : 'VERDICT PASS [fragment lint]: no fragments or captured menus in any pack');
process.exit(failures ? 1 : 0);
}