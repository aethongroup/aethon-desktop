// Machine-translate i18n-src.json into public/i18n/<code>.json via the public
// Google translate batch endpoint. Incremental: existing keys are kept, so it
// can run in several invocations. Saves after every language.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { LANGS } from './langs.mjs';

const SRC = JSON.parse(readFileSync('i18n-src.json', 'utf8'));
mkdirSync('public/i18n', { recursive: true });

const args = process.argv.slice(2);
const budgetSec = +(args[0] || 90);
const start = Date.now();

async function translateBatch(tl, texts) {
  const params = new URLSearchParams();
  for (const t of texts) params.append('q', t);
  const url = 'https://translate.googleapis.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=' + encodeURIComponent(tl);
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await fetch(url, { method: 'POST', body: params });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const data = await r.json();
      // client=dict-chrome-ex: plain array of translated strings, one per q
      if (Array.isArray(data) && data.length === texts.length) {
        return data.map(x => (typeof x === 'string' && x) || null);
      }
      throw new Error('shape mismatch');
    } catch (e) {
      if (attempt === 3) throw e;
      await new Promise(r => setTimeout(r, 800 * (attempt + 1)));
    }
  }
}

async function single(tl, text) {
  const u = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=' + encodeURIComponent(tl) + '&dt=t&q=' + encodeURIComponent(text);
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await fetch(u);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const data = await r.json();
      return (data[0] || []).map(s => s[0] || '').join('');
    } catch (e) {
      if (attempt === 3) return null;
      await new Promise(r => setTimeout(r, 700 * (attempt + 1)));
    }
  }
}

async function doLang(tl) {
  const path = `public/i18n/${tl}.json`;
  const cur = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  const missing = SRC.filter(s => !(s in cur));
  if (!missing.length) return { tl, done: true, added: 0 };
  let added = 0;
  const B = 20;
  for (let i = 0; i < missing.length; i += B) {
    if (Date.now() - start > budgetSec * 1000) break;
    const chunk = missing.slice(i, i + B);
    try {
      const out = await translateBatch(tl, chunk);
      chunk.forEach((s, j) => { cur[s] = out[j] || ''; });
      // entries that came back empty are retried one by one
      for (const s of chunk) {
        if (!cur[s]) {
          const v = await single(tl, s);
          cur[s] = v || s;
        }
      }
      added += chunk.length;
    } catch {
      // batch failed: fall back to single requests
      for (const s of chunk) {
        const v = await single(tl, s);
        cur[s] = v || s;
        added++;
        if (Date.now() - start > budgetSec * 1000) break;
      }
    }
  }
  writeFileSync(path, JSON.stringify(cur));
  return { tl, done: added >= missing.length, added, remaining: missing.length - added };
}

const todo = LANGS.filter(l => l !== 'en');
const results = [];
for (const tl of todo) {
  if (Date.now() - start > budgetSec * 1000) { results.push({ tl, skipped: true }); continue; }
  results.push(await doLang(tl));
}
const remaining = results.filter(r => !r.done && !r.skipped).length + results.filter(r => r.skipped).length;
console.log(JSON.stringify({ remaining, done: results.filter(r => r.done).length, sample: results.slice(0, 6) }));
