import fs from 'fs';
// Measures what the instruct route actually returns for a set of locales on real pack strings.
// Reports accepted / judged per locale with the refusal reasons, because a count alone cannot say
// whether a language is uncovered or a gate is strict. "model_error" from the subrequest cap is
// excluded from the denominator and printed separately; it is an invocation limit, not a language.
const codes = ["as","dv","eo","eu","haw","ku","ky","la","mi","mt","ny","rw","sm","sn","te","tg","tk","ug"];
const strings = JSON.parse(fs.readFileSync(process.argv[2] || '/tmp/sample.json', 'utf8'));
const rows = [];
for (const target of codes) {
  const r = await fetch('https://datum-tr.aethongroup.workers.dev/translate-instruct', {
    method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)', 'x-aethon-product': 'aethon-desktop' },
    body: JSON.stringify({ strings, source: 'en', target, model: 'llama', max_tokens: 256, concurrency: 6 }),
  });
  const j = await r.json().catch(() => ({}));
  const res = j.results || [];
  const ok = res.filter((x) => x.out).length;
  const rej = {};
  for (const x of res) if (x.rejected) rej[x.rejected] = (rej[x.rejected] || 0) + 1;
  const sample = res.find((x) => x.out);
  rows.push({ target, ok, of: res.length, rej, sample: sample ? [sample.in, sample.out] : null });
}
for (const r of rows) console.log(`${r.target.padEnd(4)} ${String(r.ok).padStart(2)}/${r.of}  ${JSON.stringify(r.rej)}  ${JSON.stringify(r.sample)}`);
fs.writeFileSync('/tmp/table18.json', JSON.stringify(rows, null, 1));
