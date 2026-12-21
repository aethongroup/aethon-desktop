#!/usr/bin/env node
/* A second read, by something that did not write the pin.
 *
 * One reviewer is how a wrong word ships: the PRISM packs called a discount badge Salz, Salé, Salón and
 * "of lard" in four languages, and the same hand that wrote the pins would have agreed with itself. So a
 * pin may be promoted from this desk's word to a second reviewer's word only if the second reviewer is a
 * different reader that never saw the first verdict. This file builds the questions and applies the
 * answers; it never asks a model itself, because the thing that answers has to be chosen deliberately and
 * paid for deliberately.
 *
 * What goes in a question: the key, the sense it has to carry, the language, and the string being judged.
 * What never goes in: which provenance the cell has now, who wrote it, and what anyone else answered. A
 * reviewer that can see the first answer is not a second read.
 *
 *   --emit <file>      write the questions, one JSON object per cell
 *   --answers <file>   apply answers: {"answers":[{"id":"de::SALE","verdict":"agree"|"differ","word":"...","note":"..."}]}
 *   --identical <csv>  also ask about English-identical cells from a worklist (locale,key,...)
 *   --report-out <file> write the disagreement list somewhere other than stdout
 *
 * Agreement means the same word. An answer that says agree and proposes a different word is a
 * disagreement wearing the wrong verdict, and is treated as one.
 *
 * Exit: 0 when the answers were applied, 3 when it read nothing or was asked to do neither thing.
 */
import fs from 'node:fs';
const norm = (x) => String(x == null ? '' : x).normalize('NFC').replace(/\s+/g, ' ').trim();
import path from 'node:path';

const argv = process.argv.slice(2);
const flag = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
const SPEC = 'tools/release/i18n-sense-critical.json';
const emitTo = flag('--emit');
const answersFrom = flag('--answers');
const identicalCsv = flag('--identical');
const reportOut = flag('--report-out');
const packsDir = flag('--packs') || 'prism/desk-src/app/i18n';

if (!fs.existsSync(SPEC)) { console.error(`COULD-NOT-RUN: ${SPEC} was not read, so there is nothing to ask about`); process.exit(3); }
const spec = JSON.parse(fs.readFileSync(SPEC, 'utf8'));
const keys = Object.keys(spec.keys || {});
if (!keys.length) { console.error('COULD-NOT-RUN: the list pins no key'); process.exit(3); }

const questions = [];
for (const key of keys) {
  const k = spec.keys[key];
  for (const [code, word] of Object.entries(k.pinned || {})) {
    questions.push({ id: `${code}::${key}`, kind: 'pin', language: code, key, sense: k.sense, string: word,
      ask: `In ${code}, is "${word}" the right rendering of the control "${key}", where the sense is: ${k.sense} Answer agree, or differ with the word you would use and one sentence why.` });
  }

}
/* A pair key has to use the words the pack uses for the keys it is built from. Only the places where it
 * does not are asked about: asking about the ones that agree would waste a reviewer's answer. */
for (const [composite, parts] of Object.entries(spec.composites || {})) {
  const ck = spec.keys[composite];
  if (!ck) continue;
  for (const code of Object.keys(ck.pinned || {})) {
    const packFile = path.join(packsDir, `${code}.json`);
    if (!fs.existsSync(packFile)) continue;
    let pack; try { pack = JSON.parse(fs.readFileSync(packFile, 'utf8')); } catch { continue; }
    if (!(composite in pack)) continue;
    const pieces = String(pack[composite]).split('/').map((x) => x.trim());
    const alone = parts.map((part, i) => [part, (pack[part] !== undefined ? pack[part] : (spec.keys[part] && spec.keys[part].pinned || {})[code]), pieces[i]]);
    const differing = alone.filter(([, a, b]) => a !== undefined && a !== b);
    if (!differing.length) continue;
    questions.push({ id: `${code}::${composite}#pair`, kind: 'pair', language: code, key: composite, sense: ck.sense,
      string: pack[composite],
      ask: `In ${code}, the pair "${composite}" is written ${JSON.stringify(pack[composite])}, while on its own ${differing.map(([part, a, b]) => `"${part}" is ${JSON.stringify(a)} but appears here as ${JSON.stringify(b)}`).join('; ')}. Are these the same concept written twice, or two different words for one thing? Answer agree if the pair and the single key should share one word, or differ with the wording you would use and one sentence why.` });
  }
}

if (identicalCsv) {
  if (!fs.existsSync(identicalCsv)) { console.error(`COULD-NOT-RUN: the identical worklist ${identicalCsv} was not read`); process.exit(3); }
  const lines = fs.readFileSync(identicalCsv, 'utf8').split('\n').filter((l) => l.trim());
  for (const line of lines.slice(1)) {
    const m = line.match(/^("([^"]|"")*"|[^,]*),("([^"]|"")*"|[^,]*)/);
    if (!m) continue;
    const code = m[1].replace(/^"|"$/g, '');
    const key = m[3].replace(/^"|"$/g, '').replace(/""/g, '"');
    if (!code || !key) continue;
    questions.push({ id: `${code}::${key}`, kind: 'identical', language: code, key, sense: null, string: key,
      ask: `In ${code}, this interface string is still the English "${key}". Is that right in this language, or should it be translated? Answer agree to keep it, or differ with the word you would use and one sentence why.` });
  }
}
if (!questions.length) { console.error('COULD-NOT-RUN: no question was built, so nothing would be asked'); process.exit(3); }

if (emitTo) {
  fs.writeFileSync(emitTo, JSON.stringify({ note: 'Send each question to a reviewer that has not seen any earlier verdict. Answer per id: agree, or differ with a word and a sentence.', questions }, null, 1) + '\n');
  console.log(`wrote ${questions.length} question(s) to ${emitTo} - ${questions.filter((q) => q.kind === 'pin').length} pin(s), ${questions.filter((q) => q.kind === 'identical').length} identical cell(s)`);
}

if (answersFrom) {
  if (!fs.existsSync(answersFrom)) { console.error(`COULD-NOT-RUN: the answers file ${answersFrom} was not read, so no verdict was applied`); process.exit(3); }
  const got = JSON.parse(fs.readFileSync(answersFrom, 'utf8'));
  const answers = Array.isArray(got.answers) ? got.answers : [];
  if (!answers.length) { console.error('COULD-NOT-RUN: the answers file carries no answers'); process.exit(3); }
  const byId = new Map(answers.map((a) => [a.id, a]));
  const agreed = [], disagreed = [], unknown = [], unanswered = [], contradictions = [];
  for (const q of questions) {
    const a = byId.get(q.id);
    if (!a) { unanswered.push(q.id); continue; }
    if (!['agree', 'differ'].includes(a.verdict)) { contradictions.push([q.id, `verdict "${a.verdict}" is neither agree nor differ`]); continue; }
    /* "The same word" means the same word, not the same bytes: a reviewer that answers "Oferta" where the
     * pin is "OFERTA" has agreed, and treating case as a disagreement would have made four agreements
     * look like contradictions on the first real run. */
    if (a.verdict === 'agree' && a.word && norm(a.word).toLowerCase() !== norm(q.string).toLowerCase()) { contradictions.push([q.id, `said agree and proposed ${JSON.stringify(a.word)} where the pin is ${JSON.stringify(q.string)}`]); disagreed.push([q.id, q.string, a.word, 'agree with a different word']); continue; }
    if (a.verdict === 'agree') agreed.push(q.id);
    else disagreed.push([q.id, q.string, a.word || '', a.note || '']);
  }
  for (const id of byId.keys()) if (!questions.some((q) => q.id === id)) unknown.push(id);

  /* Applying: agreement promotes a pin to verified_second_read; a disagreement demotes it to carried and
   * goes on the list. A pin already verified natively is left alone - a second machine cannot weaken or
   * strengthen a person. */
  for (const id of agreed) {
    const [code, ...rest] = id.split('::');
    const key = rest.join('::');
    const k = spec.keys[key];
    if (!k || !(code in (k.pinned || {}))) continue;
    if ((k.verified_native || []).includes(code)) continue;
    for (const list of ['verified_desk', 'carried']) k[list] = (k[list] || []).filter((c) => c !== code);
    k.verified_second_read = Array.from(new Set([...(k.verified_second_read || []), code]));
  }
  for (const [id, pin, proposed, note] of disagreed) {
    const [code, ...rest] = id.split('::');
    const key = rest.join('::');
    const k = spec.keys[key];
    if (!k || !(code in (k.pinned || {}))) continue;
    if ((k.verified_native || []).includes(code)) continue;
    for (const list of ['verified_desk', 'verified_second_read']) k[list] = (k[list] || []).filter((c) => c !== code);
    k.carried = Array.from(new Set([...(k.carried || []), code]));
    void pin; void proposed; void note;
  }
  fs.writeFileSync(SPEC, JSON.stringify(spec, null, 2) + '\n');

  const lines = [];
  lines.push(`second read: ${answers.length} answer(s) for ${questions.length} question(s) - ${agreed.length} agreed, ${disagreed.length} disagreed, ${unanswered.length} unanswered, ${unknown.length} answer(s) naming no question, ${contradictions.length} contradictory`);
  if (disagreed.length) {
    lines.push('disagreements, both readings and what it is about:');
    for (const [id, pin, proposed, note] of disagreed) lines.push(`  ${id}  pin ${JSON.stringify(pin)}  second read ${JSON.stringify(proposed)}  ${note}`);
  }
  if (contradictions.length) { lines.push('contradictory answers, counted as disagreements and not applied as agreement:'); for (const [id, why] of contradictions) lines.push(`  ${id}  ${why}`); }
  if (unanswered.length) lines.push(`unanswered: ${unanswered.slice(0, 12).join(', ')}${unanswered.length > 12 ? ` and ${unanswered.length - 12} more` : ''}`);
  if (unknown.length) lines.push(`answers naming no question: ${unknown.slice(0, 12).join(', ')}`);
  const text = lines.join('\n') + '\n';
  if (reportOut) { fs.writeFileSync(reportOut, text); console.log(`wrote the disagreement list to ${reportOut}`); }
  console.log(text);
}

if (!emitTo && !answersFrom) { console.error('usage: i18n-second-read.mjs --emit <file> [--identical <csv>] | --answers <file> [--report-out <file>]'); process.exit(3); }
