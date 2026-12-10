// The script and IPA rules, tested against the shipped guard.
// Two defects these cover: a target with no SCRIPTS entry had its own script read as foreign
// (ky, tg, ug, as were refused as mixed_script), and the IPA range started at U+0250 but ran to
// U+02FF, so the Hawaiian and Samoan okina (U+02BB) made every answer look like a transcription.
import { guard } from './worker.js';

const cases = [
  ['Cancel', 'haw', 'Hoʻopau', null],
  ['Cancel', 'sm', 'Faʻaleaogaina', null],
  ['Settings', 'ky', 'Жөндөөлөр', null],
  ['Settings', 'tg', 'Танзимот', null],
  ['Cancel', 'ug', 'بىكار قىلىش', null],
  ['Cancel', 'as', 'বাতিল কৰক', null],
  ['Cancel', 'dv', 'ކެންސެލް', null],
  ['Settings', 'mn', 'Тохиргоо', null],
  ['Cancel', 'haw', 'kəˈnɛl', 'ipa'],
];

let bad = 0;
for (const [input, target, out, want] of cases) {
  const got = guard(input, 'en', target, out);
  const ok = got === want;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${target} ${JSON.stringify(out)} -> ${got === null ? 'accepted' : got}${ok ? '' : ` (expected ${want === null ? 'accepted' : want})`}`);
}
console.log(bad ? `VERDICT FAIL [script/ipa]: ${bad}` : 'VERDICT PASS [script/ipa]: own scripts accepted, okina accepted, IPA still refused');
process.exit(bad ? 1 : 0);
