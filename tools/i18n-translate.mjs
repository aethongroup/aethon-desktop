#!/usr/bin/env node
/* Fill one interface language pack, then gate it. Nothing enters LUCID_HAVE until the gate passes.
 *
 * The translations come from the free worker chain, in batches, and every batch is re-read as JSON:
 * a reply that is prose instead of JSON is thrown away rather than parsed into nonsense. A run is
 * resumable - keys already translated are skipped, so a throttle costs one batch, not the language.
 *
 * Usage: node tools/i18n-translate.mjs --code fr-FR [--web lucid-web] [--base https://lucid-aethon.pages.dev]
 *        node tools/i18n-translate.mjs --next 5        (the next five languages from LUCID_LANGS)
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const WEB = opt('web', 'lucid-web');
const BASE = opt('base', 'https://lucid-aethon.pages.dev');
const BATCH = Number(opt('batch', 30));
const code = opt('code');
if (!code) { console.log('need --code <xx-YY>'); process.exit(2); }

const src = JSON.parse(readFileSync(join(WEB, 'i18n-src.json'), 'utf8')).keys;
const path = join(WEB, 'i18n', code + '.js');
let have = {};
if (existsSync(path)) {
  const m = readFileSync(path, 'utf8').match(/window\.LUCIDTR\[['"][^'"]+['"]\]\s*=\s*(\{[\s\S]*\})\s*;?\s*$/);
  if (m) { try { have = JSON.parse(m[1].replace(/,\s*}/g, '}')); } catch (e) { have = {}; } }
}
const todo = src.filter(k => !have[k]);
if (!todo.length) { console.log('nothing to do for ' + code); }

const SYS = 'You translate interface strings. Reply with one JSON object and nothing else: keys are ' +
  'exactly the input strings, values are the same strings in the target language. Keep {placeholders} ' +
  'and product names (LUCID, DATUM) unchanged. No commentary, no code fences.';

async function ask(keys) {
  const body = { messages: [{ role: 'system', content: SYS }, { role: 'user', content: 'Target language: ' + code + '\n' + JSON.stringify(keys) }] };
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(BASE + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (r.status === 429) { await new Promise(s => setTimeout(s, 4000 * (attempt + 1))); continue; }
    if (!r.ok) throw new Error('http ' + r.status);
    const text = await r.text();
    /* the worker answers either a JSON envelope or an SSE stream; take whichever arrives */
    let out = '';
    if (text.trim().startsWith('data:')) {
      for (const line of text.split('\n')) {
        const t = line.trim(); if (!t.startsWith('data:')) continue;
        const d = t.slice(5).trim(); if (d === '[DONE]') break;
        try { const j = JSON.parse(d); out += (j.response ?? j.choices?.[0]?.delta?.content ?? ''); } catch (e) {}
      }
    } else {
      try { const j = JSON.parse(text); out = j.choices?.[0]?.message?.content ?? j.response ?? ''; } catch (e) { out = text; }
    }
    const m = out.match(/\{[\s\S]*\}/);
    if (!m) { await new Promise(s => setTimeout(s, 2000)); continue; }
    try { return JSON.parse(m[0]); } catch (e) { await new Promise(s => setTimeout(s, 2000)); }
  }
  return null;
}

for (let i = 0; i < todo.length; i += BATCH) {
  const keys = todo.slice(i, i + BATCH);
  const got = await ask(keys);
  if (!got) { console.log('batch at ' + i + ' did not come back as JSON; leaving it for the next run'); break; }
  let n = 0;
  for (const k of keys) { const v = got[k]; if (typeof v === 'string' && v.trim()) { have[k] = v.trim(); n++; } }
  writeFileSync(path, "/* " + code + " - LUCID interface strings, translated in batches and gated. */\nwindow.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR['" + code + "'] = " + JSON.stringify(have, null, 1) + ";\n");
  console.log(code + ': ' + Object.keys(have).length + '/' + src.length + ' keys (' + n + ' this batch)');
  await new Promise(s => setTimeout(s, 1200));
}
try {
  const out = execFileSync('node', [join('tools', 'i18n-pack-gate.mjs'), '--web', WEB, '--code', code], { encoding: 'utf8' });
  console.log(out.trim());
} catch (e) { console.log(String(e.stdout || e.message).trim()); }
