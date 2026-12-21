#!/usr/bin/env node
/* Half-translated sentences, found mechanically: the closed set of English function words.
 *
 * A pack can carry every key and still hold English sentences - "Read-only browser of device
 * storage" sitting in a German pack that the presence gate called complete. Key counts cannot see
 * that. The little words can: no language on the list shares "the, and, with, your, onto, into,
 * that, from, this, these, those, their, there, which, while, would, should, because, before,
 * after, about, only". Nouns are deliberately not in the set: apps, site, dashboard and friends are
 * legitimate loanwords and must stay untouched.
 *
 * The baseline only shrinks on its own. Growing it needs --accept-new, which prints every entry it
 * is about to accept, because a guard that writes its own baseline and then reads it back can never
 * fail.
 *
 * Usage:
 *   node tools/release/i18n-english-words.mjs --dir <packs>   # gate: fail on any hit not in the baseline
 *                                                             # (no directory, no default: exit 3)
 *   node tools/release/i18n-english-words.mjs --print-all     # list every hit, pass or fail
 *   node tools/release/i18n-english-words.mjs --accept-new    # print and accept the current new hits
 *   node tools/release/i18n-english-words.mjs --selftest      # planted English sentence, expect red
 */
import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync, rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { englishWordRx } from './i18n-english-words-common.mjs';

const args = process.argv.slice(2);
const flag = (k) => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
/* Options that take a value, so the parser can tell a value from a directory someone typed. */
const VALUE_OPTS = new Set(['--web', '--dir', '--baseline', '--max-report']);
/* A positional directory used to be ignored in silence: `node i18n-english-words.mjs eon-android-src/www/i18n`
 * read lucid-web/i18n, printed "read 104 of 104 pack file(s) in lucid-web/i18n" and PASSed, so a lane running
 * it per tree got a green for LUCID while believing it had measured EON. A false green, and the worse
 * direction. A positional directory is honoured now, two of them is a refusal, and so is a positional
 * alongside --dir, because guessing which one was meant is how the wrong tree gets measured quietly. */
function resolveDir(argv) {
  const positional = [];
  let dirOpt = null, webOpt = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (VALUE_OPTS.has(a)) {
      const v = argv[i + 1];
      if (a === '--dir') dirOpt = v;
      if (a === '--web') webOpt = v;
      i++;
      continue;
    }
    if (a.startsWith('--')) continue;
    positional.push(a);
  }
  if (positional.length > 1) return { error: 'REFUSING: ' + positional.length + ' directories on the command line (' + positional.join(', ') + '). Name one.', code: 2 };
  if (positional.length && dirOpt) return { error: 'REFUSING: both --dir and a positional directory were given (' + positional[0] + '). Name one.', code: 2 };
  /* No default. A default here is not a convenience: it reads one product's packs and prints the number as if
     it were the tree that was asked about, which is a green for a product nobody measured. Naming nothing is
     could-not-run, never a pass and never a red. */
  const dir = positional[0] || dirOpt || (webOpt ? join(webOpt, 'i18n') : null);
  if (!dir) return { error: 'COULD-NOT-RUN: no pack directory was named, and this gate has no default - a default would read one product\'s packs and report the result as another\'s. Name the directory (positional, --dir, or --web <tree>).', code: 3 };
  return { dir };
}

const RESOLVED = flag('selftest') ? { dir: null } : resolveDir(args);
if (RESOLVED.error) { console.error(RESOLVED.error); process.exit(RESOLVED.code); }
const DIR = RESOLVED.dir;
/* One baseline per pack directory, named after it, so a product's known strings cannot hide another
   product's new ones. The LUCID baseline keeps its historical path when no --dir is given. */
/* One baseline per pack directory, named after it, so a product's known strings cannot hide another
   product's new ones. The LUCID baseline keeps its historical path, because that file is committed and read
   by the workflow that runs this gate on lucid-web/i18n. */
const BASELINE = opt('baseline', DIR === join('lucid-web', 'i18n')
  ? 'tools/release/i18n-english-words.baseline.json'
  : join('tools', 'release', 'baselines', 'i18n-english-words',
      String(DIR).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.json'));
/* One record, one home. This baseline's name normalises to the same letters as several other ways of
   writing it, and a second file carrying the same aggregate record under one of those spellings is not
   tidiness: the next person edits whichever one their grep found, this reader keeps comparing against the
   other, and both look maintained. That happened here - i18n_english_words-baseline.json was read by a
   second copy of this gate while i18n-english-words-baseline.json carried "into", a word the shared list
   deliberately dropped because it is a real word in Xhosa and Zulu. The shape test is what keeps the
   per-string record beside it out of this: entries, not counts, is a different record. */
function collidingHomes(dir, baseName) {
  const norm = (n) => n.toLowerCase().replace(/[^a-z0-9]/g, '');
  const want = norm(baseName);
  const out = [];
  for (const f of readdirSync(dir)) {
    if (f === baseName || norm(f) !== want) continue;
    let doc = null;
    try { doc = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch { continue; }
    if (doc && typeof doc === 'object' && doc.counts && typeof doc.counts === 'object') out.push(f);
  }
  return out;
}

/* Not locale packs: release metadata that happens to sit beside them. */
/* brand-debt.json is the brand-name translation debt record: a note, a generator, two counts. Its
   prose is English by design and the brand gate, not this one, owns what it lists. */
/* origin.json is the record of where the machine-made packs came from (a note, a rule, a per-locale
   count), written in English on purpose like provenance.json. Its prose was being read as three
   half-translated UI strings and failing the pass on text no interface ever shows. */
/* folder-seeds and chat-title-seeds are not language packs: tools/i18n/gen-folder-seeds.mjs writes
   them as `window.LUCID_FOLDER_SEEDS = {...}` and `window.LUCID_CHAT_TITLE_SEEDS = {...}`, so the pack
   shape this scan requires (`X['xx-XX'] = {...}`) does not apply and reading either as one throws
   "not a keyed object literal". folder-seeds threw on the served directory and left this gate red for
   a file that was never a pack; chat-title-seeds is the second file that generator writes, added to
   the same skip the same day, because it is the same shape from the same writer - and it is English
   on purpose: its own header says it is every word the "New chat" label has been written in, the
   English literal included. Skipped by name, and the selftest plants both to keep the skip narrow
   and visible: a new file in that directory still has to be read or be named here. */
const META = new Set(['notice', 'complete', 'unreferenced', 'index', 'MANIFEST', 'en', 'en-US', 'provenance', 'folder-seeds', 'chat-title-seeds', 'origin', 'brand-debt', 'terms']);   /* terms.json is a product's vocabulary - English by design, not a half-translated pack */

/* The word set and the Unicode boundary live in one file, shared with the PRISM copy of this
   gate: two copies of the list is how the same boundary bug had to be fixed twice in one night. */
const RE = englishWordRx();

function loadPack(file, dir = DIR) {
  const src = readFileSync(join(dir, file), 'utf8');
  if (file.endsWith('.json')) return JSON.parse(src);
  /* The object does not have to be the last thing in the file. Forty EON packs carry a comment after the
     assignment ("EONP is a protocol name, so its value is EONP in every language"), and the pattern this
     replaces demanded that the closing brace end the file. Those forty threw, the caller skipped them with
     a bare `continue`, and the scan printed "58 pack(s)" for a directory of 98: a gate reading 59% of the
     tree and reporting a number that looks like all of it. An ig value carrying the English word "the"
     sat unread the whole time. Find the assignment, then take the object by brace depth, so whatever
     follows it is none of this function's business. */
  const at = src.search(/\]\s*=\s*\{/);
  if (at < 0) throw new Error(file + ': not a keyed object literal');
  const open = src.indexOf('{', at);
  let depth = 0, end = -1, inStr = null, esc = false;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (inStr) { if (esc) { esc = false; continue; } if (c === '\\') { esc = true; continue; } if (c === inStr) inStr = null; continue; }
    if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (!depth) { end = i; break; } }
  }
  if (end < 0) throw new Error(file + ': unbalanced object literal');
  return new Function('return (' + src.slice(open, end + 1) + ');')();
}

function scanPacks(dir = DIR) {
  const hits = [];
  const unreadable = [];
  let read = 0;
  let files = 0;
  const codesRead = new Set();
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js') || f.endsWith('.json'))) {
    const code = f.replace(/\.(js|json)$/, '');
    if (META.has(code)) continue; /* the source itself is English on purpose, and metadata is not a pack */
    files++;
    let pack;
    try { pack = loadPack(f, dir); } catch (e) { unreadable.push(e.message); continue; }
    if (pack && typeof pack === 'object' && Object.keys(pack).length) { read++; codesRead.add(code); }
    for (const [key, val] of Object.entries(pack)) {
      const v = String(val || '');
      if (!v.trim()) continue;
      /* a value identical to its English key is a fallback, not a half-translated sentence: the
         presence gate owns that, and this one would fire on every pack's untranslated tail */
      if (v.trim() === String(key).trim()) continue;
      const found = [...new Set((v.match(RE) || []).map(w => w.toLowerCase()))];
      if (found.length) hits.push({ code, key, val: v, words: found });
    }
  }
  return { hits, packs: read, files, unreadable, localesRead: codesRead.size, locales: new Set(hits.map((h) => h.code)).size };
}

function id(h) { return h.code + '\u0000' + h.key; }

function readBaseline() {
  if (!existsSync(BASELINE)) return null;
  try { return JSON.parse(readFileSync(BASELINE, 'utf8')); } catch (e) { return null; }
}

/* A missing baseline is not an empty one: "no file" would read as "nothing is known", which is the
   strongest claim this gate can make, so it is never assumed. A new pack directory gets its baseline
   with --init-baseline, and that file is committed. */
function requireBaseline() {
  const base = readBaseline();
  if (base && Array.isArray(base.entries)) return base;
  if (flag('init-baseline')) {
    writeBaseline([]);
    console.log('baseline created: ' + BASELINE + ' (empty, committed with the pack directory)');
    return { entries: [] };
  }
  console.log('FAIL: no readable baseline at ' + BASELINE + '. A missing baseline is not an empty one;'
    + ' run --init-baseline once and commit the file.');
  process.exit(1);
}

function writeBaseline(entries) {
  const out = {
    note: 'Known half-translated strings: English function words inside a non-English pack. This file only shrinks on its own; growing it needs --accept-new, which prints every entry it accepts.',
    at: new Date().toISOString().slice(0, 10),
    entries: [...entries].sort()
  };
  writeFileSync(BASELINE, JSON.stringify(out, null, 1) + '\n');
}

function show(h) {
  console.log('  ' + h.code + '  ' + JSON.stringify(h.key.slice(0, 46)) + '  [' + h.words.join(',') + ']  -> '
    + JSON.stringify(h.val.slice(0, 60)));
}

/* Before measuring: is this baseline the only file claiming this record? A gate that reads one of two
   homes reports a number about the file nobody edits. */
/* Skipped under --selftest so the planted cases below can run in a directory of their own; on a real run
   the refusal is the point, and it is the same function the planted cases exercise. */
/* A directory that is not there is not a directory with no hits: readdir would throw and the step would read
   as a red about the packs. Named, and could-not-run. */
if (!flag('selftest') && !existsSync(DIR)) {
  console.error('COULD-NOT-RUN: ' + DIR + ' does not exist in this checkout, so there are no packs to read. '
    + 'Name the directory the packs are in; an absent directory is not a clean tree.');
  process.exit(3);
}

const homes = flag('selftest') ? [] : collidingHomes(dirname(BASELINE), basename(BASELINE));
if (homes.length) {
  console.error('COULD NOT MEASURE: ' + BASELINE + ' is not the only file claiming the English-word record - '
    + homes.join(', ') + ' carries the same shape under a name that normalises to it. This reader reads '
    + BASELINE + '; the other would be edited by the next person and never read. Delete one, then run again.');
  process.exit(3);
}

/* Under --selftest the real tree is not read: the planted cases below run in a directory of their own, and a
   selftest that needs a product's packs on disk cannot run in a repo that does not carry them. */
const scanned = flag('selftest') ? { hits: [], packs: 0, files: 0, unreadable: [], locales: 0 } : scanPacks();
const hits = scanned.hits;
/* Under --selftest there is no product directory, so there is no baseline to require: the planted cases below
   carry their own expectations. */
const base = flag('selftest') ? { entries: [] } : requireBaseline();
const known = new Set((base && base.entries) || []);
const hitIds = new Set(hits.map(id));
const fresh = hits.filter(h => !known.has(id(h)));
const stale = [...known].filter(e => !hitIds.has(e));

/* The coverage comes first in this line on purpose: "97 pack(s)" was printed for a directory of 97 while
   40 of them were throwing, and the number read like the whole tree. Now the line says how many files
   were there and how many were read. */
console.log('english function words: ' + hits.length + ' hit(s) in ' + scanned.locales + ' locale(s); read '
  + scanned.packs + ' of ' + scanned.files + ' pack file(s) in ' + DIR
  + '; baseline ' + known.size);
/* A pack this scan could not read is not a pack it measured, and silence about it is how forty EON packs
   sat outside this gate for as long as they carried a comment after the assignment. Name them and fail. */
if (scanned.unreadable.length) {
  console.log('\nFAIL: ' + scanned.unreadable.length + ' pack(s) in ' + DIR + ' could not be read, so this pass measured less than it claims:');
  for (const u of scanned.unreadable.slice(0, 20)) console.log('   ' + u);
}
if (flag('print-all')) for (const h of hits) show(h);
else for (const h of fresh.slice(0, 12)) show(h);
if (fresh.length > 12 && !flag('print-all')) console.log('  … ' + (fresh.length - 12) + ' more (use --print-all)');

if (stale.length) {
  /* the baseline may only shrink by itself: entries that no longer hit are dropped, never kept */
  const kept = new Set([...known].filter(e => hitIds.has(e)));
  if (flag('accept-new')) for (const h of fresh) kept.add(id(h));
  writeBaseline(kept);
  console.log('baseline shrank by ' + stale.length + ' entr' + (stale.length === 1 ? 'y' : 'ies')
    + (flag('accept-new') ? ', ' + fresh.length + ' new entr' + (fresh.length === 1 ? 'y' : 'ies') + ' accepted' : ''));
}

if (flag('selftest')) {
  /* prove it bites: a pack holding an English sentence must be flagged by this scan */
  const tmp = join('tools', 'release', '.selftest-pack');
  mkdirSync(tmp, { recursive: true });
  const sample = {
    'New chat': 'Read-only browser of device storage with your files',   /* must be flagged */
    'Keep': 'Read-only: Squads kënnen an v0 keng Daten änneren',          /* hyphenated term kept: must NOT be flagged */
    'Term': 'stateless a read-only: et ännert ni d\'Erënnerung',          /* same, mid-sentence */
    'Town': 'Los Andželas',            /* Lithuanian: "and" sits inside a word, must not be flagged */
    'Day': 'pandërtuara',              /* Albanian: same shape */
    'Everything': 'yonke into',        /* Xhosa/Zulu: "into" is a real word, must not be flagged */
    'Brand': 'Lucid works with no keys on a free provider'              /* must be flagged: "with" */
  };
  writeFileSync(join(tmp, 'xx-XX.js'),
    "window.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR['xx-XX'] = " + JSON.stringify(sample, null, 1) + ";\n");
  const planted = scanPacks(tmp).hits;
  const flagged = planted.map(h => h.key).sort();
  const want = ['Brand', 'New chat'];
  const caught = JSON.stringify(flagged) === JSON.stringify(want);
  console.log('SELFTEST ' + (caught ? 'PASS' : 'FAIL') + ': the English sentences must be flagged and the '
    + 'Lithuanian, Albanian and Xhosa strings must not; the scan flagged ' + JSON.stringify(flagged)
    + ' (expected ' + JSON.stringify(want) + ')');
  /* The argument parser, in the shapes that were wrong before: a bare positional is a directory, --dir is a
     directory, a flag with a value is not a directory, and two directories or a positional beside --dir is a
     refusal. Without the first two a per-tree run measures the default tree and reports it as that tree. */
  const parseCases = [
    [['eon-android-src/www/i18n'], 'eon-android-src/www/i18n'],
    [['--dir', 'x/y'], 'x/y'],
    [['--web', 'eon-web'], 'eon-web/i18n'],
    [['--selftest', 'z/i18n'], 'z/i18n'],
    [['--init-baseline', 'z/i18n'], 'z/i18n']
  ];
  const parseBad = parseCases.filter(([argv, want]) => resolveDir(argv).dir !== want).map(([argv]) => argv.join(' '));
  const refusals = [['a', 'b'], ['--dir', 'x', 'y']].filter((argv) => !resolveDir(argv).error).map((argv) => argv.join(' '));
  /* And the case that made this a gate instead of a decoration: no directory named at all is could-not-run,
     not the nearest tree's result. A default that reads lucid-web and prints it as EON is the false green. */
  const bare = resolveDir([]);
  const bareOk = bare.code === 3 && !bare.dir && /COULD-NOT-RUN/.test(bare.error || '');
  console.log('SELFTEST ' + (bareOk ? 'PASS' : 'FAIL') + ': naming no directory must be could-not-run (exit 3), '
    + 'not a scan of some default tree; got ' + JSON.stringify(bare));
  const parseOk = parseBad.length === 0 && refusals.length === 0 && bareOk;
  console.log('SELFTEST ' + (parseOk ? 'PASS' : 'FAIL') + ': a positional directory, --dir, and a flag with a value '
    + 'must each resolve to the directory named, and two directories or a positional beside --dir must be refused'
    + (parseBad.length ? '; resolved wrong: ' + parseBad.join(' | ') : '')
    + (refusals.length ? '; not refused: ' + refusals.join(' | ') : ''));
  /* The loader bug was a shape bug: a pack whose object is followed by a comment was unreadable, and an
     unreadable pack was skipped in silence. Both shapes are planted here, so the next person to touch
     loadPack() sees a red test rather than a green number. */
  writeFileSync(join(tmp, 'yy-YY.js'),
    "window.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR['yy-YY'] = "
    + JSON.stringify({ 'Comment': 'Kopiere to the file' }, null, 1)
    + ";\n/* EONP is a protocol name, so its value is EONP in every language */\n");
  writeFileSync(join(tmp, 'zz-ZZ.js'), "window.LUCIDTR = notAnObject;\n");
  /* The generated folder index, in the shape gen-folder-seeds.mjs actually writes it. It must not
     land in unreadable and must not be counted as a pack, or the served directory stays red. */
  writeFileSync(join(tmp, 'folder-seeds.js'), "window.LUCID_FOLDER_SEEDS = {\"Chats\":\"Chats\"};\n");
  /* The second file that same generator writes, in its own shape. It carries English words by design
     (every wording of the "New chat" label, English literal included), so it must be skipped by name
     and never read as a pack - and it must not be skipped in silence either: the selftest plants it. */
  writeFileSync(join(tmp, 'chat-title-seeds.js'), "window.LUCID_CHAT_TITLE_SEEDS = {\"New chat\":\"New chat\"};\n");
  const shape = scanPacks(tmp);
  const readTrailingComment = shape.hits.some(h => h.code === 'yy-YY' && h.key === 'Comment');
  const namedUnreadable = shape.unreadable.length === 1 && /zz-ZZ\.js/.test(shape.unreadable[0]);
  const counted = shape.files === 3 && shape.packs === 2;
  const seedsSkipped = !shape.unreadable.some(u => /folder-seeds|chat-title-seeds/.test(u));
  const shapesOk = readTrailingComment && namedUnreadable && counted && seedsSkipped;
  console.log('SELFTEST ' + (shapesOk ? 'PASS' : 'FAIL') + ': a pack with a comment after the object must be '
    + 'read and flagged, an unreadable pack must be named and not silently skipped, and the counts must say '
    + 'so; got read ' + shape.packs + ' of ' + shape.files + ' file(s), unreadable ' + JSON.stringify(shape.unreadable)
    + ', trailing-comment pack flagged ' + readTrailingComment
    + ', generated folder-seeds.js and chat-title-seeds.js skipped ' + seedsSkipped);
  try { rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  /* The one-home guard, with the same planted cases the PRISM copy carried before this file absorbed it:
     a second file claiming the same record must be refused, and the per-string record beside it - which
     normalises to the same letters - must not be. A guard that has never failed is a claim, so the second
     home is planted here and the refusal is asserted by name. */
  const homeCase = (name, files, want) => {
    const dir = mkdtempSync(join(tmpdir(), 'i18n-home-'));
    for (const [f, body] of Object.entries(files)) writeFileSync(join(dir, f), body);
    const got = collidingHomes(dir, 'i18n-english-words.baseline.json');
    rmSync(dir, { recursive: true, force: true });
    return { name, want, got };
  };
  const record = JSON.stringify({ note: 'x', words: [], counts: {} });
  const homes = [
    homeCase('a second file claiming the same record is refused', {
      'i18n-english-words.baseline.json': record,
      'i18n-english-words-baseline.json': record,
    }, ['i18n-english-words-baseline.json']),
    homeCase('the per-string baseline beside it is a different record, not a second home', {
      'i18n-english-words.baseline.json': record,
      'i18n-english-words.entries.json': JSON.stringify({ note: 'x', at: '2026-12-08', entries: [] }),
    }, [])
  ];
  const homesOk = homes.every(h => JSON.stringify(h.got) === JSON.stringify(h.want));
  for (const h of homes) {
    console.log('SELFTEST ' + (JSON.stringify(h.got) === JSON.stringify(h.want) ? 'PASS' : 'FAIL')
      + ': ' + h.name + '; got ' + JSON.stringify(h.got) + ' (expected ' + JSON.stringify(h.want) + ')');
  }
  if (!caught || !shapesOk || !parseOk || !homesOk) process.exit(1);
}

/* A clean pass and a pass that read nothing must not look the same. */
if (!scanned.packs && !flag('selftest')) {
  console.log('\nFAIL: read 0 packs in ' + DIR + ', so this pass measured nothing. Check the directory.');
  process.exit(1);
}

if (scanned.unreadable.length) process.exit(1);
if (scanned.packs !== scanned.files) {
  console.log('\nFAIL: read ' + scanned.packs + ' of ' + scanned.files + ' pack file(s) in ' + DIR + ' with no '
    + 'unreadable pack reported, so the count and the directory disagree.');
  process.exit(1);
}

if (fresh.length && !flag('accept-new')) {
  console.log('\nFAIL: ' + fresh.length + ' half-translated string(s) not in the baseline. Fix them, or run '
    + '--accept-new and read every line it accepts.');
  process.exit(1);
}
console.log('\nPASS: no non-English pack holds an English function word outside the baseline');
