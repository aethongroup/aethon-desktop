#!/usr/bin/env node
/* What a spoken answer says after its reason has been computed.
 *
 * The call prompt has the model write each calculation inside [[brackets]] and never write the result, and
 * computePass replaces every bracket with its bare value. A reason written inside a bracket therefore arrives
 * with its reasoning removed: measured on the live worker on 1 Jan 2027, three runs of one question produced
 * "91 equals 91", "which equals 7" and "91 equals ninety-one" - a right answer explained by a tautology.
 *
 * This drives the bytes that ship, the same way lucid-calc.test.mjs does: it reads lucid-web/_worker.js,
 * appends one export line and imports the result, so a case that passes here is a case the worker runs.
 *
 * Two halves, because a stripper that only ever strips is a mutilation: the planted tautologies must go, and a
 * real explanation - one step or five - must come out exactly as it went in.
 */
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../../lucid-web/_worker.js', import.meta.url), 'utf8');
const mod = await import('data:text/javascript;base64,' +
  Buffer.from(src + '\nexport { stripTautologies, spokenNum, registerMarkers };\n', 'utf8').toString('base64'));
const { stripTautologies, spokenNum, registerMarkers } = mod;

let bad = 0;
const ok = (c, name, got) => { console.log((c ? 'ok    ' : 'FAIL  ') + name + (c ? '' : ' -> ' + JSON.stringify(got))); if (!c) bad++; };
/* True when no clause says a value equals itself, in digits or in words. Every match is read, not just the
   first: "91 is not prime ... 91 equals 91" has a harmless "91 is not" in front of the tautology. */
const NUMRE = /\b(\d[\d,]*(?:\.\d+)?|[a-z]+(?:-[a-z]+)?)\s+(?:equals|is equal to|is|makes)\s+(\d[\d,]*(?:\.\d+)?|[a-z]+(?:-[a-z]+)?)\b/gi;
const noTaut = (s) => {
  NUMRE.lastIndex = 0;
  let m;
  while ((m = NUMRE.exec(s))) {
    const a = spokenNum(m[1]), b = spokenNum(m[2]);
    if (a !== null && b !== null && a === b) return false;
  }
  return true;
};

/* THE PLANTED FAULTS: the three strings the live worker actually said, plus the word-form one from the same day. */
const fault1 = 'The number 91 is not a prime number. It is divisible by 7 and 13, and 91 equals 91, while 97, 101, and 103 have no positive divisors other than one and themselves.';
const out1 = stripTautologies(fault1, ['7*13=91']);
ok(!/91 equals 91/.test(out1), 'a reason that became "91 equals 91" is gone', out1);
ok(/91/.test(out1) && /divisible by 7 and 13/.test(out1), 'and the answer keeps its number and its real factor', out1);

const fault2 = '91 is not a prime number because it can be divided by 91, which equals 91, and also by 7, which equals 7.';
const out2 = stripTautologies(fault2, ['13*7=91']);
ok(noTaut(out2), 'a sentence carrying two tautologies loses both', out2);
ok(/91/.test(out2) && /not a prime/i.test(out2), 'and still says 91 is not prime', out2);

const fault3 = 'The number 91 is not prime because 91 equals 91, while 97, 101, and 103 cannot be divided evenly by any integers other than one and themselves.';
const out3 = stripTautologies(fault3, ['13*7=91']);
ok(noTaut(out3), 'a tautology inside a "because" clause goes with the clause', out3);
ok(/91/.test(out3) && /not prime/i.test(out3), 'and the claim survives it', out3);

const fault4 = 'Ninety-one is not a prime number because 91 equals ninety-one.';
const out4 = stripTautologies(fault4, ['13*7=91']);
ok(noTaut(out4), 'a tautology written in words is caught too', out4);
ok(/91|Ninety-one/i.test(out4), 'and the number stays in the answer', out4);

/* Arabic, because that is the language the call path is actually used in: the same defect in Arabic-Indic digits. */
const faultAr = '٩١ مش عدد أولي لأن ٩١ يساوي ٩١.';
const outAr = stripTautologies(faultAr, ['13*7=91']);
ok(!/٩١\s*يساوي\s*٩١/.test(outAr), 'an Arabic tautology is caught too', outAr);
ok(/٩١/.test(outAr) && /مش عدد أولي|عدد أولي/.test(outAr), 'and the Arabic claim keeps its number', outAr);

/* When the tautology was the whole answer, the bare computed value is said - not a truncated sentence. */
const out5 = stripTautologies('91 equals 91.', ['13*7=91']);
ok(out5 === '91', 'an answer that was only a tautology becomes the computed value', out5);

/* THE CONTROLS. These must come out exactly as they went in, or the guard is eating real explanations. */
const good1 = '91 is not a prime number because it is divisible by 7 and 13 (7 x 13 = 91).';
ok(stripTautologies(good1, ['7*13=91']) === good1, 'a correct one-step reason is untouched', stripTautologies(good1, ['7*13=91']));

const good2 = 'A 385 km trip at 7.4 litres per 100 km uses 28.49 litres, which at 13.2 EGP per litre costs 376 EGP. Multiply 385 by 7.4, divide by 100, then multiply by 13.2.';
ok(stripTautologies(good2, ['round(385 * 7.4 / 100 * 13.2)=376']) === good2, 'a genuine multi-step reason is untouched', stripTautologies(good2, ['round(385 * 7.4 / 100 * 13.2)=376']));

const good3 = 'You have 7 coins of 5 EGP and 5 coins of 10 EGP, which is 85 EGP in total.';
ok(stripTautologies(good3, ['85=85']) === good3, 'a sentence that restates a total without a tautology is untouched', stripTautologies(good3, ['85=85']));

/* THE WIRING. A guard that exists but is never called is the failure this repository keeps meeting, so the
   shipping branch is read out of the same bytes: the voice+hard answer must go through the stripper. */
ok(/const spoken = stripTautologies\(cp\.text, cp\.log\);/.test(src), 'the voice+hard branch calls the stripper', 'not wired');
ok(/return sseTextOf\(spoken, label \+ tag/.test(src), 'and ships what the stripper returned, not the raw text', 'not shipped');

/* THE GATE. The compute-and-strip branch was `voice && hard`, and that gate is why a plain call answer
   reached the TTS as "30 - 250 - 40" with its remainder never said. Every voice answer must go through it,
   so the branch is read out of the same bytes: `if (voice) {` before the collect, and no `voice && hard`
   left on it. */
ok(/if \(voice\) \{\n\s+const raw = await readSseText\(r\);/.test(src), 'every voice answer is collected for the compute pass', 'gate still on voice && hard');
ok(!/if \(voice && hard\) \{\n\s+const raw = await readSseText\(r\);/.test(src), 'and the old hard-only gate is gone', 'old gate still present');

/* THE REGISTER. Two sentences the live worker actually said on 1 Jan 2027, planted as faults so a later
   answer that drifts back is a failing case rather than a matter of taste. */
const levantine = 'أنت نازل القاهرة بكرة الصبح وبدك تتفادى الزحمة.';
const msaWritten = 'الطرق السريعة المؤدية للمدخل بتشهد تكدس بعد الساعة ستة ونص.';
const egyptianGood = 'قوله بصراحة إنك مقدرش تستغنى عنه، وروح له البيت واتكلموا في حتة هادية.';
ok(registerMarkers(levantine).includes('بدك'), 'Levantine بدك is caught', registerMarkers(levantine));
ok(registerMarkers(msaWritten).includes('المؤدية'), 'the written-MSA phrase is caught', registerMarkers(msaWritten));
ok(registerMarkers(egyptianGood).length === 0, 'and a plainly Egyptian answer raises nothing', registerMarkers(egyptianGood));
ok(/REGISTER=/.test(src), 'the register check rides on the same header as the compute log', 'not wired');

console.log(bad ? '\n' + bad + ' case(s) failed' : '\nall cases pass');
process.exit(bad ? 1 : 0);
