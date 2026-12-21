#!/usr/bin/env node
/* How many packs carry a TRANSLATION of the PRISM caption sentences, printed on every run.
 *
 * Why this exists: a cell is either the English key (an honest fallback that ships English) or a value
 * that differs from it. Counted together they look like coverage, and the two caption sentences are the
 * newest text in the tree, so "the product is translated" was being read off a number that included
 * cells holding the English key. This prints the split, by name, so the number moves when a fill lands
 * and cannot be mistaken for done while it is not.
 *
 * It is a count, not a gate: debt that is printed and counted does not block a push, and a gate that
 * blocks every push is a gate people learn to bypass. Exit 0 when it read the packs, 3 when it read
 * nothing - a check that could not look has not answered.
 *
 * The limit travels with the number, in the output and here: this reads a value that differs from the
 * English key as a translation. It cannot tell a good translation from a wrong one, and a value that is
 * English worded differently would be counted as translated - the half-strings rule is what catches that
 * shape, and the identical-cell check is what catches the one this count deliberately excludes.
 *
 * Usage: node tools/release/i18n-caption-count.mjs [--dir prism/desk-src/app/i18n] [--list <keys.json>]
 *        node tools/release/i18n-caption-count.mjs --selftest
 */
import { readFileSync, readdirSync, existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join, basename } from 'node:path';
import { tmpdir } from 'node:os';

/* Files in a pack directory that are not a language: the English source itself, and the records written
   in English on purpose (a count, a provenance note, a vocabulary). Same idea as the half-strings gate's
   list, kept local so this check does not read a different set of files from the one it explains. */
const NOT_A_LOCALE = new Set(['en', 'index', 'terms', 'notice', 'complete', 'MANIFEST', 'provenance', 'origin', 'brand-debt', 'unreferenced']);
/* A language code as these trees write them: af, haw, ceb, zh-CN, sr-Latn. */
const LOCALE_CODE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;

/* Returns {code, message} instead of printing, so the selftest can drive the same paths. */
function count(dir, listFile) {
  if (!existsSync(dir)) return { code: 3, message: 'COULD-NOT-RUN: no pack directory at ' + dir };
  if (!existsSync(listFile)) return { code: 3, message: 'COULD-NOT-RUN: no key list at ' + listFile };
  let listed;
  try { listed = JSON.parse(readFileSync(listFile, 'utf8')).keys || []; } catch (e) { return { code: 3, message: 'COULD-NOT-RUN: ' + listFile + ' is not readable JSON: ' + e.message }; }
  if (!listed.length) return { code: 3, message: 'COULD-NOT-RUN: ' + listFile + ' lists no key' };

  const enPath = join(dir, 'en.json');
  if (!existsSync(enPath)) return { code: 3, message: 'COULD-NOT-RUN: no en.json in ' + dir + ', so there is no source to compare against' };
  const en = JSON.parse(readFileSync(enPath, 'utf8'));
  const stale = listed.filter((k) => !(k in en));
  if (stale.length) {
    return { code: 3, message: 'COULD-NOT-RUN: ' + stale.length + ' listed key(s) are not in en.json any more, so this count would '
      + 'measure nothing for them:\n' + stale.map((k) => '  ' + JSON.stringify(k.slice(0, 80) + (k.length > 80 ? '...' : ''))).join('\n') };
  }

  let files = 0, read = 0, translated = 0, fallback = 0, missing = 0;
  const fallbackLocales = [], missingLocales = [], skipped = [];
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const code = basename(f, '.json');
    /* A pack is a file named like a language. The directory also holds records written in English on
       purpose (a fill ledger once lived here), and a ledger counted as a locale would add cells that are
       not cells. Anything skipped for its name is printed, so a pack with an unusual code shows up as a
       skipped file instead of vanishing from the count. */
    if (!LOCALE_CODE.test(code) || NOT_A_LOCALE.has(code)) { skipped.push(f); continue; }
    files++;
    let pack;
    try { pack = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch (e) { return { code: 3, message: 'COULD-NOT-RUN: ' + f + ' is not readable JSON: ' + e.message }; }
    read++;
    for (const key of listed) {
      const v = pack[key];
      if (typeof v !== 'string' || !v.trim()) { missing++; missingLocales.push(code); continue; }
      if (v.trim() === key.trim()) { fallback++; fallbackLocales.push(code); continue; }
      translated++;
    }
  }
  if (!read) return { code: 3, message: 'COULD-NOT-RUN: read 0 of ' + files + ' pack file(s) in ' + dir };
  return { code: 0, dir, files, read, translated, fallback, missing, cells: read * listed.length, skipped: skipped.sort(),
    fallbackLocales: [...new Set(fallbackLocales)].sort(), missingLocales: [...new Set(missingLocales)].sort() };
}

function report(r) {
  if (r.code) { console.error(r.message); return r.code; }
  console.log('prism captions: ' + r.translated + ' of ' + r.cells + ' translated ('
    + r.fallback + ' english fallback, ' + r.missing + ' missing) - read ' + r.read + ' of ' + r.files + ' pack file(s) in ' + r.dir);
  if (r.fallback) console.log('  english fallback in ' + r.fallbackLocales.length + ' locale(s): ' + r.fallbackLocales.join(' '));
  if (r.missing) console.log('  no cell at all in ' + r.missingLocales.length + ' locale(s): ' + r.missingLocales.join(' '));
  if (r.skipped && r.skipped.length) console.log('  not counted, not named like a language: ' + r.skipped.join(' '));
  console.log('  note: a value that differs from the English key is counted as translated; this count does not judge the words.');
  return 0;
}

const args = process.argv.slice(2);
if (args.includes('--selftest')) {
  /* Planted in both directions, because a count that can only say "translated" is the fault this file
     was written to fix: a translated pack, a pack holding the English key, a pack with no cell at all,
     and a stale key list that must stop the run rather than report zero. */
  const tmp = mkdtempSync(join(tmpdir(), 'caption-count-'));
  const K1 = 'Alpha sentence with a {n} placeholder.';
  const K2 = 'Beta sentence, second one.';
  const listFile = join(tmp, 'keys.json');
  writeFileSync(listFile, JSON.stringify({ keys: [K1, K2] }));
  writeFileSync(join(tmp, 'en.json'), JSON.stringify({ [K1]: K1, [K2]: K2 }));
  writeFileSync(join(tmp, 'aa-AA.json'), JSON.stringify({ [K1]: 'Satz eins mit {n} Platzhalter.', [K2]: 'Satz zwei.' }));
  writeFileSync(join(tmp, 'bb-BB.json'), JSON.stringify({ [K1]: K1, [K2]: K2 }));
  writeFileSync(join(tmp, 'cc-CC.json'), JSON.stringify({ other: 'x' }));
  const r = count(tmp, listFile);
  const ok = r.code === 0 && r.read === 3 && r.files === 3 && r.translated === 2 && r.fallback === 2 && r.missing === 2
    && r.fallbackLocales.join() === 'bb-BB' && r.missingLocales.join() === 'cc-CC' && r.skipped.join() === 'en.json,keys.json';
  console.log('SELFTEST ' + (ok ? 'PASS' : 'FAIL') + ': a translated cell counts as translated, a cell holding the English key counts '
    + 'as fallback, a pack with no cell counts as missing, the locale lists name them, and a json file that is '
    + 'not named like a language is skipped and said so; got '
    + JSON.stringify({ read: r.read, files: r.files, translated: r.translated, fallback: r.fallback, missing: r.missing,
      fallbackLocales: r.fallbackLocales, missingLocales: r.missingLocales, skipped: r.skipped }));
  const staleList = join(tmp, 'stale.json');
  writeFileSync(staleList, JSON.stringify({ keys: [K1, 'a sentence that is no longer in en.json'] }));
  const s = count(tmp, staleList);
  console.log('SELFTEST ' + (s.code === 3 ? 'PASS' : 'FAIL') + ': a listed key that en.json no longer carries is COULD-NOT-RUN (exit 3), '
    + 'not a zero; got exit ' + s.code);
  const e = count(join(tmp, 'nowhere'), listFile);
  console.log('SELFTEST ' + (e.code === 3 ? 'PASS' : 'FAIL') + ': a directory that is not there is COULD-NOT-RUN (exit 3); got exit ' + e.code);
  try { rmSync(tmp, { recursive: true, force: true }); } catch (err) {}
  process.exit(ok && s.code === 3 && e.code === 3 ? 0 : 1);
}

const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
process.exit(report(count(opt('dir', join('prism', 'desk-src', 'app', 'i18n')), opt('list', join('tools', 'release', 'prism-caption-keys.json')))));
