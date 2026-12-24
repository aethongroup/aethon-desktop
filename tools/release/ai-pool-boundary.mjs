#!/usr/bin/env node
/* ai-pool-boundary.mjs - one call to the door, one row in a log, so the account's Workers AI boundary can be
 * measured instead of assumed.
 *
 * Why: on 2026-12-21 and again on 2026-12-22 the account answered 4006 "daily free allocation" at 00:10Z and
 * 00:45Z - minutes after the reset everyone assumed. Two readings fit that and they predict different things:
 * something spends ten thousand neurons in the first minutes of the day, or there is no 00:00Z reset at all and
 * the allowance turns over on some other hour (a rolling window, or a boundary Cloudflare sets). A sample every
 * half hour through one day settles it: the first row that answers instead of refusing is the boundary, whatever
 * hour it turns out to be, and the number of rows before it is how much of a day is actually available.
 *
 * What a row costs: the cheapest route (/translate with a one-word string, m2m100), and nothing at all when the
 * pool is empty - the door refuses locally. A probe that gets a 4006 re-arms the door's own fifteen-minute
 * breaker, which costs no other lane anything it would not have spent: a spent pool refuses them either way, and
 * the breaker only saves them the round trip. A probe that gets an answer closes nothing.
 *
 * The codes are kept apart, because they mean different things (gate-lessons, 2026-12-22): 5007 is a name error
 * in our tree, 4006/account_quota is the allocation, pool_cooling is the door's breaker. Folding them into
 * "refused" is what sent a reader to the wrong fix twice tonight.
 *
 * A ROW INSIDE THE BREAKER IS NOT A SAMPLE OF THE POOL. Measured 2026-12-22: the 01:24Z probe was refused
 * locally with pool_cooling until 01:38:11Z and Cloudflare was never asked; the 01:45Z probe, outside it,
 * reached Cloudflare and got 4006 on a model and a cell unrelated to the first. So fifteen minutes after any
 * refusal is the earliest a probe can say anything at all, and a series that counts only 4006-versus-200 will
 * read the cooling rows as neither. Mark them, do not count them, and do not read a cooling row as evidence
 * about the pool or about a model id.
 *
 * Standing fact from that night: the pool was still empty 105 minutes into the UTC day, on the replacement
 * model id (@cf/meta/llama-3.1-8b-instruct-fp8-fast) and on a cell that had nothing to do with the deprecated
 * one - so the deprecation question stays open and a 4006 from any model says nothing about that model.
 *
 *   node tools/release/ai-pool-boundary.mjs                      # one probe, appended to the default log
 *   node tools/release/ai-pool-boundary.mjs --log /tmp/p.jsonl   # somewhere else
 *   node tools/release/ai-pool-boundary.mjs --report             # print the series and the boundary so far
 */
import fs from 'node:fs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const LOG = opt('log', '/workspace/ai-pool-probe.jsonl');
const URL_ = opt('url', 'https://datum-tr.aethongroup.workers.dev/translate');
const MODEL = opt('model', 'm2m100');   // the cheapest thing the door offers; this is a boundary probe, not a fill
const UA = 'datum-ai-pool-boundary/1.0';

function rows() {
  try { return fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; }
}

function report() {
  const r = rows();
  if (!r.length) { console.log('no rows yet'); return; }
  console.log(`${r.length} probe(s), ${r[0].ts} .. ${r[r.length - 1].ts}`);
  let last = null;
  for (const x of r) {
    if (x.code !== last) { console.log(`  ${x.ts}  ${x.code}${x.until ? ' until ' + x.until : ''}${x.http ? ' (http ' + x.http + ')' : ''}`); last = x.code; }
  }
  /* FOUR CODES, NOT TWO. A probe that lands inside the door's fifteen-minute cooling window records pool_cooling,
     not 4006, so on a thirty-minute cadence roughly half the points would be neither "refused by Cloudflare" nor
     "answered" and the series would read as though the pool were sometimes fine. pool_cooling is still evidence: it
     proves a real refusal happened within the previous fifteen minutes, which is why the row keeps its until time
     and why the counts below are printed rather than folded together. */
  const count = (c) => r.filter((x) => x.code === c).length;
  /* EVERY CODE THE PROBE RECORDS IS NAMED IN THE REPORT. Measured 2026-12-23: twenty of forty-nine rows carried
     http_429 and the report folded them into "other 20", so the whole outage window read as an unexplained
     remainder that the next reader had to go and interpret. A code called "other" is a code nobody fixes. The
     detail field stays exactly as it was recorded - an empty detail is a fact about the answer, not a gap. */
  const NAMED = ['ok', 'account_quota', 'pool_cooling', 'http_429', 'no_such_model', 'empty_answer', 'unreachable', 'no-response'];
  const named = NAMED.map((c) => [c, count(c)]).filter(([, n]) => n > 0);
  const unnamed = [...new Set(r.map((x) => x.code).filter((c) => !NAMED.includes(c)))];
  console.log('codes: ' + named.map(([c, n]) => `${c} ${n}`).join(', ')
    + (unnamed.length ? ', NOT NAMED ABOVE: ' + unnamed.map((c) => `${c} ${count(c)}`).join(', ') : ''));
  if (count('http_429')) {
    const first = r.find((x) => x.code === 'http_429');
    const last = [...r].reverse().find((x) => x.code === 'http_429');
    console.log(`  http_429 is Cloudflare's own refusal, not the door's breaker and not the allocation message: `
      + `${count('http_429')} row(s), ${first.ts} .. ${last.ts}. A run that lands here was refused before anything in this fleet decided.`);
  }
  const ok = r.find((x) => x.code === 'ok');
  if (ok) {
    console.log(`BOUNDARY: the first answering probe in this series was ${ok.ts} (previous probe ${r[Math.max(0, r.indexOf(ok) - 1)].ts})`);
  } else {
    const quota = r.filter((x) => x.code === 'account_quota');
    const cooling = r.filter((x) => x.code === 'pool_cooling');
    console.log('BOUNDARY: not yet seen - no probe in this series has answered');
    if (quota.length) console.log(`  Cloudflare itself refused at ${quota[0].ts} .. ${quota[quota.length - 1].ts} (${quota.length} of ${r.length} probes), so the pool was empty at those times`);
    if (cooling.length) console.log(`  ${cooling.length} probe(s) hit the door's breaker instead, which is evidence of a real refusal within the fifteen minutes before each - it is not a quiet pool`);
  }
}

async function probe() {
  /* A REAL WORD THAT IS NOT THE ONE THE LAST RUN SENT. Two facts measured on 2026-12-24 shape this: a
     gibberish nonce is refused by the door ("translated":0, out null), so the string has to be language the
     door will translate; and the door caches, so the same word twice in a row never reaches the model. A word
     chosen by the hour gives a different real word to each scheduled probe, and it is recorded in the row so a
     refusal is diagnosable instead of mysterious. */
  const WORDS = ['Storm', 'Thunderstorm', 'Drizzle', 'Hailstorm', 'Blizzard', 'Sleet', 'Downpour', 'Gust',
    'Overcast', 'Sunbeam', 'Rainbow', 'Frost', 'Thaw', 'Breeze', 'Gale', 'Monsoon', 'Tempest', 'Squall',
    'Mist', 'Dew', 'Puddle', 'Riverbank', 'Harbour', 'Lighthouse', 'Compass', 'Lantern', 'Meadow', 'Orchard',
    'Cellar', 'Anvil', 'Kettle', 'Pebble', 'Marble', 'Velvet', 'Copper', 'Amber', 'Cedar', 'Willow'];
  /* A NUMBER AFTER THE WORD, because the word alone is not enough. Measured 18:10Z: "Rainbow" came back
     rejected:"identical" - m2m100 echoed the single word, and the door refuses a translation whose output is
     the input, so a lone noun is a coin toss between a real call and an empty_answer that measures nothing.
     With a number after it the model always produces a different string ("Storm 48151" -> "عاصفة 48151",
     "Thunderstorm 2" -> "طوفان 2"), and the number is what makes the payload one the door has never cached. */
  const probeWord = WORDS[Math.floor(Date.now() / 3600000) % WORDS.length] + ' ' + (Math.floor(Date.now() / 1000) % 1000000);
  const body = JSON.stringify({ strings: [probeWord], source: 'en', target: 'ar', model: MODEL, max_tokens: 32 });
  let http = null, code = 'no-response', until = null, detail = '';
  try {
    const r = await fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': UA, 'x-aethon-product': 'aethon-desktop' }, body });
    http = r.status;
    const j = await r.json().catch(() => ({}));
    if (r.status === 429 && (j.code === 'pool_cooling' || /pool_cooling/.test(String(j.error)))) {
      code = 'pool_cooling'; until = j.until || null;
    } else if (/4006|account_quota|free allocation|neurons/i.test(JSON.stringify(j))) {
      code = 'account_quota'; detail = String(j.message || (j.results && j.results[0] && j.results[0].message) || '').slice(0, 160);
    } else if (/5007|No such model/i.test(JSON.stringify(j))) {
      code = 'no_such_model'; detail = String(j.message || (j.results && j.results[0] && j.results[0].message) || '').slice(0, 160);
    } else if (r.ok && Array.isArray(j.results) && j.results[0] && j.results[0].out) {
      code = 'ok'; detail = String(j.results[0].out).slice(0, 40);
    } else if (r.ok) {
      code = 'empty_answer'; detail = JSON.stringify(j).slice(0, 160);
    } else {
      code = 'http_' + r.status; detail = JSON.stringify(j).slice(0, 160);
    }
  } catch (e) {
    code = 'unreachable'; detail = e.message;
  }
  const row = { ts: new Date().toISOString(), code, http, until, model: MODEL, word: probeWord, detail };
  fs.mkdirSync(LOG.replace(/\/[^/]+$/, ''), { recursive: true });
  fs.appendFileSync(LOG, JSON.stringify(row) + '\n');
  console.log(`${row.ts} ${code}${until ? ' until ' + until : ''}${detail ? ' - ' + detail : ''}`);
}

if (argv.includes('--report')) report();
else await probe();
