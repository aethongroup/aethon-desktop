// The fragment rule, tested against the real function the worker uses, not a copy of it.
// Two cases that must pass (a translation that keeps a platform token) and two that must still fail
// (English left inside a translated sentence), so the change loosens the rule for brand tokens only.
import { guard } from './worker.js';

const cases = [
  ['No iOS build yet - see all platforms', 'en', 'ru', 'Сборки для iOS пока нет - смотрите все платформы', null],
  ['Download for Android', 'en', 'ja', 'Android 版をダウンロード', null],
  ['No iOS build yet - see all platforms', 'en', 'de', 'Noch kein iOS-Build - alle Plattformen ansehen', null],
  ['No iOS build yet - see all platforms', 'en', 'fr', 'Pas encore de build iOS - voir toutes les plates-formes', null],
  // the rule used to run only for non-Latin targets, so half-English passed in Latin-script languages
  ['No iOS build yet - see all platforms', 'en', 'id', 'No iOS build yet - lihat semua platform', 'untranslated_fragment'],
  ['No iOS build yet - see all platforms', 'en', 'de', 'No iOS build yet - alle Plattformen ansehen', 'untranslated_fragment'],
  ['Save', 'en', 'ja', 'Save 変更', 'untranslated_fragment'],
  ['Sign out', 'en', 'ja', 'サイン out', 'untranslated_fragment'],
];

let bad = 0;
for (const [input, source, target, out, want] of cases) {
  const got = guard(input, source, target, out);
  const ok = (got === want);
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${target} ${JSON.stringify(out).slice(0, 42)} -> ${got === null ? 'accepted' : got}${ok ? '' : ` (expected ${want === null ? 'accepted' : want})`}`);
}
console.log(bad ? `VERDICT FAIL [fragment rule]: ${bad} case(s)` : 'VERDICT PASS [fragment rule]: brand tokens accepted, real English still refused');
process.exit(bad ? 1 : 0);
