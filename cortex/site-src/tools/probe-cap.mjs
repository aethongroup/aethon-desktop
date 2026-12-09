// Timed call at the worker's cap. Proves the cap finishes inside the Worker wall clock against the real model.
// usage: node tools/probe-cap.mjs <endpoint> <keyfile> [target_lang]
import { readFileSync } from 'node:fs';
const [ep, keyfile, lang = 'de'] = process.argv.slice(2);
const key = readFileSync(keyfile, 'utf8').trim();
const strings = Array.from({ length: 40 }, (_, i) => `Settings item number ${i + 1}: notifications, storage and privacy.`);
const t0 = Date.now();
const r = await fetch(ep, { method: 'POST', headers: { 'content-type': 'application/json', 'x-aethon-key': key }, body: JSON.stringify({ target_lang: lang, strings }) });
const ms = Date.now() - t0;
const j = await r.json().catch(() => null);
console.log(JSON.stringify({ status: r.status, roundtrip_ms: ms, worker_ms: j?.ms, count: j?.count, translated: j?.translated, echoed: j?.echoed, sample: j?.results?.[0] }, null, 2));
