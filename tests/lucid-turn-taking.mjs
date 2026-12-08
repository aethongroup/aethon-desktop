#!/usr/bin/env node
/* Measure the call's end-of-turn rule and its first audio cut against the real source.
 *
 * The rule lives in app.js as endTurnMs() and nextCut(), both pure functions of a noise floor and a
 * string, so they can be run here exactly as shipped instead of restated. A copy of the rule in a
 * test proves only that the copy works, which is the failure this project keeps repeating.
 *
 *   node tests/lucid-turn-taking.mjs          # table of the shipped rule
 *   node tests/lucid-turn-taking.mjs --fault  # change the source's threshold and prove the table moves
 */
import fs from 'node:fs';

const FILE = 'lucid-web/app.js';
const read = () => fs.readFileSync(FILE, 'utf8');

function extract(src, name) {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) throw new Error('could not find ' + name + ' in ' + FILE);
  let depth = 0, j = src.indexOf('{', i);
  for (let k = j; k < src.length; k++) {
    if (src[k] === '{') depth++;
    else if (src[k] === '}') { depth--; if (!depth) return src.slice(i, k + 1); }
  }
  throw new Error('unbalanced braces reading ' + name);
}

const run = (src, noise = 0) => {
  const out = {};
  const body = extract(src, 'endTurnMs') + '\n' + extract(src, 'nextCut') + '\n' +
    'out.endTurn = endTurnMs; out.nextCut = nextCut;';
  /* `noise` is the calibrated background level the shipped rule closes over, so it is bound here the
     same way app.js binds it: as a module-level value the function reads. */
  // eslint-disable-next-line no-new-func
  new Function('noise', 'out', body)(noise, out);
  return out;
};

const fault = process.argv.includes('--fault');
if (fault) {
  const keep = read();
  const patched = keep.replace('return noise < 0.02 ? 450 : noise < 0.05 ? 800 : 1200;', 'return noise < 0.02 ? 999 : 999;');
  if (patched === keep) { console.log('fault could not be planted: the rule text has moved'); process.exit(1); }
  fs.writeFileSync(FILE, patched);
  let moved = false;
  try {
    const v = run(read(), 0.001).endTurn();
    moved = v === 999;
    console.log('with the fault planted, a quiet room closes the turn at ' + v + ' ms');
  } finally { fs.writeFileSync(FILE, keep); }
  console.log(moved ? 'fault detected: the harness reads the shipped source, not a copy' : 'NO FAULT DETECTED');
  process.exit(moved ? 0 : 1);
}

const fns = run(read(), 0.001);
const rows = [['quiet room', 0.008], ['normal room', 0.03], ['noisy room', 0.09]];
console.log('end of turn, shipped rule vs the flat rule it replaced:');
for (const [label, n] of rows) {
  const ms = run(read(), n).endTurn();
  console.log('  ' + label.padEnd(12) + ' noise ' + String(n).padEnd(6) + ' closes at ' + String(ms).padStart(4) + ' ms   (was 1100 ms, ' + (ms < 1100 ? 'saved ' + (1100 - ms) + ' ms' : 'no change') + ')');
}

const samples = [
  'وعليكم السلام. القهوة المظبوطة بتعدل المزاج، وخصوصًا الصبح بدري قبل ما الدنيا تزحم.',
  'Sure. Here is the short version, and the longer one is below if you want it.',
  'مفيش فاصلة في الجملة دي خالص لحد آخرها عشان نشوف إيه اللي هيحصل في الحالة دي'
];
console.log('\nfirst audio cut (clause allowed only before anything has been spoken):');
for (const s of samples) {
  const first = fns.nextCut(s, 0, true);
  const later = fns.nextCut(s, first, false);
  const head = s.slice(0, first).trim();
  const endCh = first ? s[first - 1] : '';
  console.log('  first cut ' + String(first).padStart(3) + ' chars ending "' + endCh + '" -> ' + JSON.stringify(head.slice(0, 46) + (head.length > 46 ? '…' : '')));
  console.log('  next  cut ' + String(later).padStart(3) + ' chars ending "' + (later ? s[later - 1] : '') + '" (sentence ends only after the first)');
}
const full = samples[0].length;
const cut0 = fns.nextCut(samples[0], 0, true);
console.log('\nArabic sample: first audio at ' + cut0 + ' of ' + full + ' characters, ' + Math.round(cut0 / full * 100) + '% of the sentence');
