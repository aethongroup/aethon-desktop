// Before filling a locale, sample it. Twenty of the locale's English-identical strings go through the
// route; if more than a third come back with a back-translation that shares no sense with the source,
// the locale is recorded unreliable on this route and skipped entirely - no partial fill.
//
// Why a pre-check rather than a revert afterwards: the route invents plausible words for a language it
// does not know. Plausible wrong text is worse than English in a shipped product, because English is
// visibly untranslated and an invention is not - it makes the app look broken to the only people who
// can tell. Shona, Kurdish and Kyrgyz failed this way at a hundred percent; a sample of twenty costs
// twenty calls instead of three hundred writes and a revert.
//
// The threshold, set by the owner: fifteen answered of twenty. Under fifteen the verdict is
// CANNOT TELL - the locale is skipped and the state is printed as loudly as fill or skip, with the
// answer count that produced it, because a verdict nobody can see becomes a pass in the next summary.
//
// What this is not: a proof. Latin looked clean on the sample and then invented 45 of 45 across its
// full set. The pre-check saves work; the full-run revert is the real gate. If a locale passes here and
// the full run reverts it, the full run wins and the locale is recorded unreliable.
//
// The skip list is a deliverable: it is the honest answer to "which of the 98 are translated and which
// are English because we could not do them properly".
//
// Usage: node tools/release/i18n_route_precheck.mjs <dir> <json|js> <locale...>
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const STOP = new Set(["the","a","an","to","of","in","on","and","or","is","are","your","you","it","this","that","for","with","as","at","by","be","from","not","has","have"]);
const words = (s) => (String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !STOP.has(w));
const near = (a, b) => { if (a === b) return true; const n = Math.min(a.length, b.length); if (n < 3) return false; const k = Math.min(4, n); return a.slice(0, k) === b.slice(0, k) || a.startsWith(b) || b.startsWith(a); };
const sharesSense = (src, back) => { const S = words(src), B = words(back); return S.some((w) => B.some((b) => near(w, b))); };

const [,, dir, kind, ...locales] = process.argv;
const load = (p) => {
  if (!fs.existsSync(p)) return null;
  if (kind === 'json') { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; } }
  const ctx = { window: {} }; vm.createContext(ctx);
  try { vm.runInContext(fs.readFileSync(p, 'utf8'), ctx); } catch (e) { return null; }
  const T = ctx.window.LUCIDTR || ctx.window.EONTR; const k = Object.keys(T || {})[0];
  return k ? T[k] : null;
};
const report = [];
for (const code of locales) {
  const pack = load(path.join(dir, `${code}.${kind}`));
  if (!pack) { report.push({ locale: code, state: 'no pack' }); continue; }
  const keys = Object.entries(pack).filter(([k, v]) => typeof v === 'string' && v === k).map(([k]) => k);
  if (!keys.length) { report.push({ locale: code, state: 'nothing English to fill' }); continue; }
  const step = Math.max(1, Math.floor(keys.length / 20));
  const sample = keys.filter((_, i) => i % step === 0).slice(0, 20);
  const r = await fetch('https://datum-tr.aethongroup.workers.dev/translate-instruct', {
    method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)', 'x-aethon-product': 'aethon-desktop' },
    body: JSON.stringify({ strings: sample, source: 'en', target: code, model: 'llama', max_tokens: 320, concurrency: 4 }),
  });
  const j = await r.json().catch(() => ({}));
  const res = j.results || [];
  const answered = res.filter((x) => x.out);
  const invented = (j.short_label_path || []).filter((e) => !sharesSense(e.in, e.back));
  const drift = answered.length ? invented.length / answered.length : 0;
  const MIN_ANSWERED = 15;
  const state = answered.length < MIN_ANSWERED ? 'CANNOT TELL - too few answers to judge' : (drift > 1 / 3 ? 'SKIP - unreliable on this route' : 'fill');
  report.push({ locale: code, sampled: sample.length, answered: answered.length, invented: invented.length, drift: Number(drift.toFixed(2)), state, examples: invented.slice(0, 3).map((e) => `${e.in} -> ${e.out} (back: ${e.back})`) });
}
for (const r of report) {
  if (r.sampled) console.log(`${r.locale.padEnd(4)} ${String(r.answered).padStart(2)}/${r.sampled} answered, ${r.invented} invented (${Math.round(r.drift * 100)}%) -> ${r.state}`);
  else console.log(`${r.locale.padEnd(4)} ${r.state}`);
  for (const e of r.examples || []) console.log(`     ${e}`);
}
fs.writeFileSync('/tmp/precheck.json', JSON.stringify(report, null, 1));
console.log(`\nfill: ${report.filter((r) => r.state === 'fill').map((r) => r.locale).join(' ') || 'none'}`);
console.log(`skip: ${report.filter((r) => r.state.startsWith('SKIP')).map((r) => r.locale).join(' ') || 'none'}`);
console.log(`cannot tell: ${report.filter((r) => r.state.startsWith('CANNOT')).map((r) => `${r.locale} (${r.answered}/${r.sampled} answered)`).join(' ') || 'none'}`);
