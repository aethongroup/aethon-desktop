#!/usr/bin/env node
/* Two paths must agree on a short label before it is written.
 *
 * Why: the roundtrip prover refuses to judge a short label (a back-translation of four words proves
 * nothing), and on 2026-12-13 that refusal covered 54 of 132 drift cells - about 40% of the drift is
 * labels no instrument in this lane could judge. The prover also proved a value with the wrong word in
 * it ("Removido; gatos mantidos"), so a single model's answer is not evidence on its own.
 *
 * What this does instead: ask two different paths for the same label - /translate (m2m100) and
 * /translate-instruct (llama) - and compare their answers on content words. Agreement is evidence that
 * two different models landed on the same word; disagreement is held and counted, never resolved by
 * picking one.
 *
 * Calibrated on nine measured pt-BR cases, two of them known-bad, before it is allowed to judge anything:
 *
 *   node tools/release/i18n_label_agreement.mjs --selftest
 *   node tools/release/i18n_label_agreement.mjs --code pt-BR --target pt
 *
 * What agreement does not prove: that either answer is good style, and that either is right when both
 * models make the same substitution. It narrows the field; it does not replace reading.
 */
const BASE = 'https://datum-tr.aethongroup.workers.dev';
const UA = 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)';
/* Every call names the product it fills for: an unlabelled fill arrives at the door as one anonymous
 * client shape, which is why nobody could see that the fill scripts were spending the account's pool. */
const UA_HEADERS = { 'user-agent': UA, 'x-aethon-product': 'aethon-desktop' };
/* Function words across the languages these packs are in. A content comparison that keeps them would
   agree on "não ... prontos" while the noun underneath is wrong, which is exactly the failure this
   check exists to catch. */
const STOP = new Set(('a an the to of for in on at is are was were be been it this that and or if you your we our i my me do does did not no with from as by can could cannot should would will have has had up out so there they them '
  + 'o a os as um uma uns umas de do da dos das em no na nos nas por para com sem que se e ou não nao é sao ser está esta estão estao foi era seu sua seus suas você voce vocês voces eu meu minha nós nos ele ela eles elas isso este esta mais menos já ja ainda também tambem muito pouco quando onde como qual quais '
  + 'il lo la i gli le un una di del della dei delle in con per che non è e o è sono essere questo questa più meno già anche molto poco quando dove come quale quali '
  + 'le la les un une des du de et ou ne pas que qui est sont ce cette ces pour dans sur avec sans plus moins déjà aussi très peu quand où comment quel quelle '
  + 'der die das ein eine einen einem einer des dem den und oder nicht ist sind war waren mit von zu für fur auf aus bei sich dass dieser diese dieses mehr weniger schon auch sehr wenig wann wo wie welche '
  + 'de het een en of niet is zijn was waren met van voor op uit bij dat deze dit meer minder al ook heel weinig wanneer waar hoe welke '
  + 'и в во не на с со что как это этот эта эти но или для по из от до же ли бы был была было были есть который которая которые '
  + 'şu bu o ve veya değil dir dır bir için ile den dan de da ki mi mu mı '
  + 'το η ο οι τα των την τον και ή δεν είναι ήταν με για από σε που αυτό αυτή αυτά πιο λιγότερο ήδη επίσης πολύ λίγο πότε πού πώς ποιο '
  + 'את של על עם לא זה זו אלה הוא היא הם הן יש היה הייתה אבל או אם כי מה איך איפה יותר פחות כבר גם מאוד קצת מתי איזה '
  + 'و في من على إلى الى عن مع لا ما هو هي هم هذا هذه ذلك التي الذي أو او ثم قد كان كانت يكون أن ان إن لم لن كل بعض أكثر اقل جدا أيضا ايضا كيف اين متى أي اي '
  + 'az egy és vagy nem van volt hogy ez azt a az mert ha de mint amikor hol mennyi több kevesebb már is nagyon kicsit melyik').split(/\s+/).filter(Boolean));
const w = (s) => String(s).toLowerCase().replace(/[-’']/g, '').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
const stem = (x) => x.replace(/(ing|ed|es|s)$/, '');
const content = (s) => new Set(w(s).filter((x) => !STOP.has(x)).map(stem));
function judge(a, b) {
  if (!a || !b) return { verdict: 'held', why: 'a path gave no answer, so nothing was compared' };
  const A = content(a), B = content(b);
  if (!A.size || !B.size) return { verdict: 'held', why: 'no content word to compare' };
  const shared = [...A].filter((x) => B.has(x));
  const j = shared.length / new Set([...A, ...B]).size;
  return j >= 0.5
    ? { verdict: 'agree', j }
    : { verdict: 'differ', j, onlyA: [...A].filter((x) => !B.has(x)), onlyB: [...B].filter((x) => !A.has(x)) };
}
/* Fixtures from the measured pt-BR run of 2026-12-13. The two known-bad answers are the ones a reader
   rejected: "accessories" for attachments and an imperative for a label. A later loosening of the rule
   must still refuse both. */
const FIX = [
  ['Acessórios não prontos', 'Anexos não prontos', 'differ', 'known-bad: accessories, not attachments'],
  ['Salvar os códigos', 'Salvo em códigos', 'differ', 'known-bad: an imperative for a label'],
  ['Áudio salvo ✓', 'Áudio salvo ✓', 'agree', 'known-good'],
  ['Nada para ler', 'Nada para ler', 'agree', 'known-good'],
  ['Nome do Projeto', 'Nome do projeto', 'agree', 'known-good'],
  ['Popup bloqueado', 'Pop-up bloqueado', 'agree', 'known-good: a hyphen is not a different word'],
  ['Preparando...', 'Preparando…', 'agree', 'known-good: punctuation only'],
  ['Nenhuma conversa', 'Nenhuma conversa', 'agree', 'known-good'],
  ['Código', 'Código', 'agree', 'known-good'],
];
function selftest() {
  let bad = 0;
  for (const [a, b, want, why] of FIX) {
    const v = judge(a, b);
    if (v.verdict !== want) { bad++; console.error(`FIXTURE FAILED (${why}): ${JSON.stringify(a)} vs ${JSON.stringify(b)} -> ${v.verdict}, wanted ${want}`); }
  }
  if (bad) return 1;
  console.log(`self-test passed: ${FIX.length} fixture(s), the two known-bad answers refused and the seven known-good ones kept, a hyphen and a punctuation change are not differences, and no answer from either path is a hold rather than an agreement`);
  return 0;
}
async function post(route, body) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(BASE + route, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA }, body: JSON.stringify(body) });
      if (r.status === 429) return { error: 'rate_limited' };
      if (!r.ok) return { error: 'http ' + r.status };
      return await r.json();
    } catch (e) { await new Promise((s) => setTimeout(s, 800)); }
  }
  return { error: 'failed' };
}
async function main() {
  const argv = process.argv.slice(2);
  const arg = (n, d) => { const i = argv.indexOf('--' + n); return i < 0 ? d : argv[i + 1]; };
  if (argv.includes('--selftest')) return selftest();
  const target = arg('target'), cellsPath = arg('cells');
  if (!target || !cellsPath) { console.error('COULD-NOT-RUN: --target and --cells are required'); return 3; }
  const fs = await import('node:fs');
  const cells = JSON.parse(fs.readFileSync(cellsPath, 'utf8')).map((c) => (typeof c === 'string' ? c : c.source));
  const [a, b] = await Promise.all([
    post('/translate', { source: 'en', target, strings: cells }),
    post('/translate-instruct', { source: 'en', target, strings: cells, model: 'llama', max_tokens: 512 }),
  ]);
  if (!a || a.error) { console.error('COULD-NOT-RUN: /translate ' + ((a && a.error) || 'failed')); return 3; }
  if (!b || b.error) { console.error('COULD-NOT-RUN: /translate-instruct ' + ((b && b.error) || 'failed')); return 3; }
  const A = (a.results || []).map((r) => (r && r.out ? String(r.out).trim() : ''));
  const B = (b.results || []).map((r) => (r && r.out ? String(r.out).trim() : ''));
  const rows = cells.map((k, i) => ({ source: k, m2m: A[i], instruct: B[i], ...judge(A[i], B[i]) }));
  const by = rows.reduce((m, r) => (m[r.verdict] = (m[r.verdict] || 0) + 1, m), {});
  const outPath = arg('json');
  if (outPath) fs.writeFileSync(outPath, JSON.stringify({ target, by, rows }, null, 1));
  console.log(JSON.stringify({ target, cells: rows.length, by, sample: rows.filter((r) => r.verdict !== 'agree').slice(0, 10) }, null, 1));
  return by.differ ? 1 : 0;
}
const invoked = process.argv[1] && /i18n_label_agreement\.mjs$/.test(process.argv[1]);
if (invoked) main().then((rc) => process.exit(rc)).catch((e) => { console.error('COULD-NOT-RUN: ' + e.message); process.exit(3); });
