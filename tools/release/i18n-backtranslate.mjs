#!/usr/bin/env node
/* Back-translate the values a person wrote by hand, and record what came back beside them.
 *
 * Why: a hand-written translation is the one kind of value in these packs that no route recorded, and the
 * failure that matters most is not clumsy grammar - it is a sentence that says something different from what
 * the English meant. Running it back through the same worker to English catches that class. It proves nothing
 * about quality; it shows whether the meaning survived, and it is recorded next to the value rather than
 * replacing the evidence.
 *
 * Run from the repo root: node tools/release/i18n-backtranslate.mjs
 * Exit: 0 every cell answered or was recorded as unanswered, 3 the worker did not answer at all.
 */
import fs from 'node:fs';
/* The host is required, never defaulted: a default here was a name I mistyped once (datum-tr-aethongroup, no
   dot), and the run then reported "fetch failed" as if the worker were down when the request never left for a
   host that exists. A caller has to say which host it means. */
const RAW = process.env.PRISM_TRANSLATE_URL;
/* Accepts a base host or a full endpoint, the same normalisation prism-fill-keys.mjs does: one variable name must
   not mean two things depending on which file reads it. */
const WORKER = RAW ? (String(RAW).replace(/\/+$/, '').endsWith('/translate') ? String(RAW).replace(/\/+$/, '') : String(RAW).replace(/\/+$/, '') + '/translate') : RAW;
if (!WORKER) { console.error('FAIL: PRISM_TRANSLATE_URL is not set - name the translation worker host, this tool will not guess one'); process.exit(3); }
const dir = 'prism/desk-src/app/i18n';
const cells = {
  my: ["Account / Sign in","PRISM asks when a feature needs access, and your browser remembers your answer.","PRISM asks when a feature needs access. Status below is what the device reports right now."],
  kn: ["Open your browser or device settings, allow it for PRISM, then come back here.","Follow the phone"],
  ky: ["Title intro"],
};
const provPath = 'tools/release/prism-i18n-provenance.json';
const prov = JSON.parse(fs.readFileSync(provPath, 'utf8'));
for (const [code, keys] of Object.entries(cells)) {
  const pack = JSON.parse(fs.readFileSync(`${dir}/${code}.json`, 'utf8'));
  const strings = keys.map(k => pack[k]);
  let out = {}, model = null, err = null;
  try {
    /* This tool reads one tree and that tree is PRISM's, so it can name the product it spends on without asking. */
    const r = await fetch(WORKER, { method:'POST', headers:{'content-type':'application/json',accept:'application/json','user-agent':'aethon-translate-client/1.0 (+https://aethongroup.com)','x-aethon-product':'aethon-desktop/prism'},
      body: JSON.stringify({ source: code, target: 'en', strings }), signal: AbortSignal.timeout(30000) });
    if (!r.ok) err = 'http ' + r.status;
    else { const j = await r.json(); model = j.model || null;
      const quota = (j.results || []).find((res) => res && res.rejected === 'account_quota');
      if (quota) err = 'account_quota: ' + (quota.message || 'the Workers AI allocation is spent');
      (j.results || []).forEach((res, i) => { const v = res && typeof res.out === 'string' ? res.out.trim() : ''; if (v) out[strings[i]] = v; else if (!quota) err = (res && res.rejected) || 'empty'; }); }
  } catch (e) { err = String(e.message || e); }
  for (const k of keys) {
    const rec = prov[code][k];
    if (!rec) continue;
    /* A retry that fails must not erase a value an earlier run got: the record would lose the only evidence it
       had because the route was busy the second time. The value stays and the note says the retry answered
       nothing; null is written only when there has never been a value. */
    const answered = out[pack[k]] || null;
    if (answered) rec.back_translation = answered;
    else if (!rec.back_translation) rec.back_translation = null;
    /* A note from an earlier attempt is cleared the moment a value arrives: a record that says both "here is
       the back-translation" and "this could not be measured" is read as whichever line the reader wants. */
    if (answered) delete rec.back_translation_note;
    rec.back_translation_model = model;
    rec.back_translation_at = new Date().toISOString().slice(0,10);
    if (!rec.back_translation) rec.back_translation_note = 'back-translation attempted ' + new Date().toISOString().slice(0,10) + ' and not made: the translation worker did not answer (' + (err || 'empty') + ')';
    console.log(`${code} ${JSON.stringify(k)} -> ${JSON.stringify(rec.back_translation)}${rec.back_translation ? '' : '  [' + (err||'empty') + ']'}`);
  }
}
fs.writeFileSync(provPath, JSON.stringify(prov, null, 1) + '\n');

/* The run's own verdict: a cell with no answer is a fact worth an exit code, because the next run should know
   whether it is looking at a measurement or at a worker that was down. */
const unanswered = Object.entries(prov).flatMap(([code, keys]) => Object.entries(keys).filter(([, r]) => r && r.source === 'hand' && !r.back_translation));
if (unanswered.length) { console.error(`COULD NOT MEASURE: ${unanswered.length} hand-written cell(s) got no back-translation`); process.exit(3); }
