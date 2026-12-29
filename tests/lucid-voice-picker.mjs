#!/usr/bin/env node
/*
 * The voice picker's labels are the engine's own names, or they are decoration.
 *
 * The worker accepts a voice only when it is one of GEMINI_VOICES; anything else falls through to the
 * next model, which means a picker entry with a name the engine does not know is a row a person can
 * choose and hear no change from. That is the failure this checks: not that the picker renders, but that
 * every voice it offers is a voice the engine will actually speak with.
 *
 * It also holds the two things the picker was asked for and that are easy to lose in an edit:
 *   - eight voices, each id distinct, because eight settings of one voice is what he rejected;
 *   - one preview line, shared by every row, because eight clips of eight different sentences cannot be
 *     compared by ear.
 *
 * usage: node tests/lucid-voice-picker.mjs [--self-test]
 * exit: 0 clean, 1 findings, 3 could not run.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

/* AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
   --selftest quietly ran its live check for --self-test, the spelling used everywhere else in the tree: a
   misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and any
   other argument that starts with -- stops the script by name. A positional argument is left alone. */
const MODE_ARGV = process.argv.slice(2);
const SELFTEST_FLAG = MODE_ARGV.some((a) => a === '--self-test' || a === '--selftest');
{
  const unknown = MODE_ARGV.find((a) => a.startsWith('--') && a !== '--self-test' && a !== '--selftest');
  if (unknown) {
    console.log(`REFUSED: this script does not take ${JSON.stringify(unknown)}. It accepts --self-test (or --selftest), and nothing else.`);
    process.exit(2);
  }
}

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WORKER = join(ROOT, 'lucid-web', '_worker.js');
const APP = join(ROOT, 'lucid-web', 'app.js');

function read(p) {
  try { return readFileSync(p, 'utf8'); } catch (e) { return null; }
}

/* The engine's list, straight out of the worker: the same array the request path reads. */
export function engineVoices(workerSrc) {
  const m = workerSrc.match(/const GEMINI_VOICES = \[([\s\S]*?)\];/);
  if (!m) return null;
  return [...m[1].matchAll(/'([A-Za-z]+)'/g)].map((x) => x[1]);
}

/* The picker's list, straight out of the app: id is the first field of each entry. */
export function pickerVoices(appSrc) {
  const start = appSrc.indexOf('const VOICES = [');
  if (start < 0) return null;
  const end = appSrc.indexOf('];', start);
  const body = appSrc.slice(start, end);
  return [...body.matchAll(/\{\s*id:\s*'([A-Za-z]+)'/g)].map((x) => x[1]);
}

export function check(engine, picker, appSrc) {
  const problems = [];
  if (!engine) { problems.push('the worker carries no GEMINI_VOICES list, so what the engine accepts cannot be read'); return problems; }
  if (!picker) { problems.push('app.js carries no VOICES list, so the picker offers nothing'); return problems; }
  if (picker.length !== 8) problems.push(`the picker offers ${picker.length} voice(s), and it was asked for eight`);
  const dupes = picker.filter((v, i) => picker.indexOf(v) !== i);
  if (dupes.length) problems.push(`the picker lists the same voice twice: ${[...new Set(dupes)].join(', ')}`);
  const unknown = picker.filter((v) => !engine.includes(v));
  if (unknown.length) {
    problems.push(`the picker offers ${unknown.join(', ')}, which the engine does not accept - a request for it falls through to the next model and the person hears no change`);
  }
  const lines = [...appSrc.matchAll(/const VOICE_LINE = '([^']*)'/g)].map((x) => x[1]);
  if (lines.length !== 1) problems.push(`there are ${lines.length} preview lines; every voice must preview the same sentence`);
  else if (!/[\u0600-\u06FF]/.test(lines[0])) problems.push('the preview line is not Arabic, and the voice he is judging is an Egyptian Arabic one');
  return problems;
}

function selfTest() {
  const engine = ['Kore', 'Achird'];
  const okApp = "const VOICES = [\n  { id: 'Kore', ar: 'x' },\n  { id: 'Achird', ar: 'y' }\n];\nconst VOICE_LINE = 'بص';\n";
  let fails = 0;
  const say = (good, msg) => { console.log((good ? 'PASS' : 'FAIL') + ': ' + msg); if (!good) fails++; };
  say(check(engine, pickerVoices(okApp), okApp).length === 1, 'a picker with two voices is refused for the count, not for the names');
  const badName = okApp.replace("id: 'Achird'", "id: 'Gacrux'");
  say(check(engine, pickerVoices(badName), badName).some((p) => p.includes('Gacrux')), 'a voice the engine does not accept is named');
  const dup = "const VOICES = [\n  { id: 'Kore', ar: 'x' },\n  { id: 'Kore', ar: 'y' }\n];\nconst VOICE_LINE = 'بص';\n";
  say(check(engine, pickerVoices(dup), dup).some((p) => p.includes('twice')), 'a repeated voice is caught');
  const twoLines = okApp + "const VOICE_LINE = 'second';\n";
  say(check(engine, pickerVoices(twoLines), twoLines).some((p) => p.includes('preview lines')), 'two preview lines are caught');
  const enLine = okApp.replace("'بص'", "'look'");
  say(check(engine, pickerVoices(enLine), enLine).some((p) => p.includes('not Arabic')), 'a non-Arabic preview line is caught');
  /* The engine's own names are letters only, so the fixture uses letters too: an id with a digit would
     not be found by the reader at all, and the case would pass for the wrong reason. */
  const names = ['Alfa', 'Bravo', 'Cairo', 'Delta', 'Echo', 'Fox', 'Golf', 'Hotel'];
  const eight = names.map((n) => `{ id: '${n}', ar: 'x' }`).join(',\n  ');
  const eightApp = `const VOICES = [\n  ${eight}\n];\nconst VOICE_LINE = 'بص';\n`;
  say(check(names, pickerVoices(eightApp), eightApp).length === 0, 'eight known voices with one Arabic line is quiet');
  console.log(`RESULT: ${fails ? 'FAIL' : 'PASS'} (${fails} failure(s))`);
  return fails ? 1 : 0;
}

if ((IS_PROGRAM && SELFTEST_FLAG)) process.exit(selfTest());

const worker = read(WORKER);
const app = read(APP);
if (worker == null || app == null) {
  console.log(`COULD-NOT-RUN: ${worker == null ? WORKER : APP} could not be read, so nothing was checked`);
  process.exit(3);
}
const problems = check(engineVoices(worker), pickerVoices(app), app);
if (problems.length) {
  console.log('FAIL: the voice picker offers something the engine will not do:');
  for (const p of problems) console.log('  ' + p);
  process.exit(1);
}
console.log(`PASS: all ${pickerVoices(app).length} voices the picker offers are voices the engine accepts, each once, on one Arabic preview line`);
process.exit(0);
