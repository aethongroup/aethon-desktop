#!/usr/bin/env node
/* Where the shared Workers AI allowance went, recorded where the call is made.
 *
 * WHAT THE NUMBER IS AND IS NOT. Cloudflare publishes a free allocation of 10,000 neurons a day in its own unit.
 * Every row here is our own estimate of that unit, computed from the published token rates and the tokens we
 * counted at the call site. The two are not the same quantity and neither is a denominator for the other:
 * measured 21 Dec 2026, Cloudflare refused this account's allocation (4006) while our estimate for the day stood
 * at 5,691, and the account's own analytics recorded a day of 76,392 with no refusal at all. So a total printed
 * beside "of 10,000" was a comparison between two different things, and it is what made an apparent 2x overage
 * look like a policy question instead of a unit error. The only boundary evidence we can read is a call that
 * answers after one that refused. The allocation itself is not readable with this account's token.
 *
 * Why this exists: the account has 10,000 free neurons a day, shared by every DATUM product, and
 * nobody could say which product spent them. The account-wide count IS readable - Cloudflare's
 * `aiInferenceAdaptiveGroups` answers to the Workers+D1 token this repo already holds, and
 * ai-account-spend.mjs in this directory reads it; AI-SPEND.md carries the query. That dataset is the
 * authority when it and this ledger disagree. What it cannot do is name a caller: model calls carry no
 * user agent, no script and no IP. So the number is also written down at the call site, where the
 * caller is known: the product, its model, what it sent and what came back, priced with the rate
 * Cloudflare publishes per model. Two questions, two files - the account's own count, and the
 * caller's account of its share.
 *
 * A row is one model call. It carries the product, the route, the model, the token counts it was
 * computed from and the neurons those tokens cost. The rate table is transcribed from
 * https://developers.cloudflare.com/workers-ai/platform/pricing/ (read 2026-12-11) with the read date
 * kept beside it, because a rate is a fact about a page and the page can change.
 *
 *   import { spend } from './ai-spend.mjs';
 *   spend({ product: 'prism', route: 'i18n', model: '@cf/meta/m2m100-1.2b', inTokens: 5, outTokens: 6, ms: 120 });
 *
 *   node tools/release/ai-spend.mjs --report          # last 24 hours, by product
 *   node tools/release/ai-spend.mjs --report --days 7
 *
 * A model with no rate is booked as unknown rather than as zero: an unknown cost is a fact, and a zero
 * would be a lie that makes the total look complete.
 */
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

export const RATES_READ_ON = '2026-12-11';
export const DAILY_FREE_NEURONS = 10000;

/* neurons per million tokens, in and out, as published */
const TOKEN_RATES = {
  '@cf/meta/m2m100-1.2b': { in: 31050, out: 31050 },
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast': { in: 26668, out: 204805 },
  '@cf/qwen/qwen2.5-coder-32b-instruct': { in: 60000, out: 90909 },
  '@cf/mistralai/mistral-small-3.1-24b-instruct': { in: 31876, out: 50488 },
  '@cf/meta/llama-3.1-8b-instruct': { in: 25608, out: 75147 },
  '@cf/meta/llama-3.1-8b-instruct-fp8-fast': { in: 4119, out: 34868 },
  '@cf/meta/llama-4-scout-17b-16e-instruct': { in: 24545, out: 77273 },
};
/* neurons per unit, for the models billed by audio minute or by character */
const UNIT_RATES = {
  '@cf/openai/whisper': { per: 'audioMinute', neurons: 41.14 },
  '@cf/openai/whisper-large-v3-turbo': { per: 'audioMinute', neurons: 46.63 },
  '@cf/deepgram/aura-1': { per: 'kChar', neurons: 1363.64 },
  '@cf/deepgram/aura-2-en': { per: 'kChar', neurons: 2727.27 },
  '@cf/deepgram/aura-2-es': { per: 'kChar', neurons: 2727.27 },
  '@cf/deepgram/nova-3': { per: 'audioMinute', neurons: 472.73 },
  '@cf/black-forest-labs/flux-1-schnell': { per: 'tileStep', neurons: 4.8 },
};

/* A token count we do not have is estimated from characters at the usual 3.6 chars per token for
   English and Latin-script text. The estimate is marked as one: est is carried on the row, so a report
   can separate what was counted from what was inferred. */
export function tokensFromText(text) {
  const s = String(text == null ? '' : text);
  if (!s) return 0;
  return Math.max(1, Math.ceil(s.length / 3.6));
}

export function neuronsFor(model, usage = {}) {
  const id = String(model || '');
  const tok = TOKEN_RATES[id];
  if (tok) {
    const inTok = Number(usage.inTokens) || 0;
    const outTok = Number(usage.outTokens) || 0;
    return { neurons: (inTok * tok.in + outTok * tok.out) / 1e6, basis: `tokens ${inTok}/${outTok}`, known: true };
  }
  const unit = UNIT_RATES[id];
  if (unit) {
    const qty = Number(usage.units) || 0;
    return { neurons: qty * unit.neurons, basis: `${qty} ${unit.per}`, known: true };
  }
  return { neurons: null, basis: 'no published rate in this table', known: false };
}

/* The ledger is not a repo file: it grows with every call, it belongs to the machine that made the
   calls, and committing it would put a data file in the way of every lane. It lives beside the
   checkout instead, and AI_SPEND_LEDGER moves it. */
/* One ledger for the fleet, in its own private repo: aethongroup/ai-spend, ai-spend.jsonl at the root,
   booked through ledger/book.mjs there. The home-directory default below is a fallback for a machine with
   no checkout, and it is a fork of the ledger the moment one exists -- a lane that books to its own home
   has spent the account without saying so in the place anyone reads. So the default is only used when
   AI_SPEND_LEDGER is unset AND no checkout is found, and every tool that prints its ledger path prints
   this one. */
const CHECKOUT = process.env.AI_SPEND_REPO ? path.join(path.resolve(process.env.AI_SPEND_REPO), 'ai-spend.jsonl') : null;
export const LEDGER = process.env.AI_SPEND_LEDGER
  ? path.resolve(process.env.AI_SPEND_LEDGER)
  : (CHECKOUT && fs.existsSync(path.dirname(CHECKOUT)) ? CHECKOUT : path.join(os.homedir(), '.aethon', 'ai-spend.jsonl'));
export const LEDGER_IS_FLEET = !!(process.env.AI_SPEND_LEDGER || CHECKOUT);

/* Compute the row for one call, without writing it anywhere. A Worker cannot touch a file, so the row
   is built by the same code everywhere and only the sink differs: a file here, a D1 insert there. */
export function book(row = {}) {
  /* A call the provider refused before running the model cost nothing, and booking it at the rate would
     invent a spend that did not happen. It is still a row, because a refusal is worth seeing. */
  const { neurons, basis, known } = row.refused ? { neurons: 0, basis: 'refused before the model ran', known: true } : neuronsFor(row.model, row);
  const out = {
    ts: row.ts || new Date().toISOString(),
    product: String(row.product || 'unknown'),
    route: String(row.route || 'unknown'),
    model: String(row.model || ''),
    inTokens: row.inTokens == null ? null : Number(row.inTokens),
    outTokens: row.outTokens == null ? null : Number(row.outTokens),
    units: row.units == null ? null : Number(row.units),
    estimated: !!row.estimated,
    neurons: neurons == null ? null : Number(neurons.toFixed(4)),
    rateBasis: basis,
    rateKnown: known,
    ok: row.ok === false ? false : true,
    ms: row.ms == null ? null : Math.round(Number(row.ms)),
    refused: !!row.refused,
    /* A total with no denominator is a number nobody can act on: 21,528 neurons over 4,240 calls says nothing
       about how many of those calls came back with something. So every row names what happened to it, and the
       upstream code when there was one - "cloudflare 4006" is the shape a spent allocation arrives in, and a
       report that cannot show it is a report of what we hoped happened. */
    status: row.status ? String(row.status) : (row.refused ? 'refused' : (row.ok === false ? 'empty' : 'answered')),
    code: row.code ? String(row.code).slice(0, 40) : undefined,
    note: row.note ? String(row.note).slice(0, 200) : undefined,
  };
  return out;
}

/* Book one call and write it. Never throws: a product must not fail because its accounting did.
   `sink` takes the row and returns anything; the default appends one JSON line to the ledger file. */
/* book.mjs in aethongroup/ai-spend is the only writer. A lane calls it; no lane appends to
   ai-spend.jsonl itself, because two appenders to one file is the same defect as two ledgers, one layer
   in. This machine has no checkout and no credentials, so the contract below is written from the rule and
   not from the file: the row goes in as one JSON line on stdin, and the caller reads it back. If book.mjs
   does not take a row that way, the spend guard in the fill exits 3 instead of falling back to an append,
   so a wrong guess fails loudly rather than forking the ledger. Verify it once the checkout exists. */
function bookViaFleet(row) {
  const script = path.join(path.resolve(process.env.AI_SPEND_REPO), 'ledger', 'book.mjs');
  if (!fs.existsSync(script)) return { ok: false, why: 'no ' + script };
  const r = spawnSync(process.execPath, [script], { input: JSON.stringify(row) + '\n', encoding: 'utf8' });
  if (r.status !== 0) return { ok: false, why: 'book.mjs exited ' + r.status + ': ' + String(r.stderr || '').slice(0, 200) };
  return { ok: true, why: 'booked through book.mjs' };
}

export function spend(row = {}, sink) {
  const out = book(row);
  /* One writer: with a checkout of the fleet ledger, book.mjs writes and this never touches the file. */
  if (!sink && process.env.AI_SPEND_REPO && fs.existsSync(path.join(path.resolve(process.env.AI_SPEND_REPO), 'ledger', 'book.mjs'))) {
    const r = bookViaFleet(out);
    out.bookedVia = r.ok ? 'book.mjs' : 'FAILED: ' + r.why;
    if (!r.ok) return out;
    return out;
  }
  const write = typeof sink === 'function'
    ? sink
    : (r) => {
        try {
          fs.mkdirSync(path.dirname(LEDGER), { recursive: true });
          fs.appendFileSync(LEDGER, JSON.stringify(r) + '\n');
        } catch (e) { /* accounting never breaks the work it measures */ }
      };
  try { write(out); } catch (e) { /* same */ }
  return out;
}

/* The daily line the total never stood alone in: calls, what answered, what refused, what came back empty, the
   neurons, and the codes that were seen. Reads the same append-only ledger; no second file, no second writer. */
function dayReport(day) {
  if (!fs.existsSync(LEDGER)) {
    console.error('COULD-NOT-RUN: no ledger at ' + LEDGER + ', so this day has no rows to count');
    return 3;
  }
  const rows = fs.readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean)
    .map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean)
    .filter((r) => String(r.ts || '').slice(0, 10) === day);
  if (!rows.length) {
    console.error('COULD-NOT-RUN: no row in ' + LEDGER + ' carries the day ' + day + ', so nothing was counted');
    return 3;
  }
  const st = { answered: 0, refused: 0, empty: 0 };
  const codes = new Map();
  const byProduct = new Map();
  let neurons = 0;
  let unknown = 0;
  for (const r of rows) {
    const k = st[r.status] === undefined ? 'answered' : r.status;
    st[k]++;
    if (r.code) codes.set(r.code, (codes.get(r.code) || 0) + 1);
    if (r.neurons == null) unknown++; else neurons += r.neurons;
    const p = byProduct.get(r.product) || { answered: 0, refused: 0, empty: 0, neurons: 0 };
    p[k]++;
    if (r.neurons != null) p.neurons += r.neurons;
    byProduct.set(r.product, p);
  }
  console.log(day + ': ' + rows.length + ' call(s) - ' + st.answered + ' answered, ' + st.refused + ' refused, '
    + st.empty + ' empty; ' + neurons.toFixed(1) + ' neurons estimated' + (unknown ? ' plus ' + unknown + ' with no published rate' : ''));
  for (const [code, n] of [...codes.entries()].sort((a, b) => b[1] - a[1])) console.log('  refused/failed code ' + code + ': ' + n);
  for (const [p, a] of [...byProduct.entries()].sort((x, y) => y[1].neurons - x[1].neurons)) {
    console.log('  ' + p.padEnd(22) + a.answered + ' answered, ' + a.refused + ' refused, ' + a.empty + ' empty, ' + a.neurons.toFixed(1) + ' neurons');
  }
  return 0;
}

function report(days) {
  if (!fs.existsSync(LEDGER)) {
    console.log(`no ledger at ${LEDGER} yet: no call has booked its spend from this machine`);
    return 0;
  }
  const since = Date.now() - days * 86400000;
  const rows = fs.readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean)
    .filter((r) => Date.parse(r.ts) >= since);
  if (!rows.length) { console.log(`no calls booked in the last ${days} day(s) at ${LEDGER}`); return 0; }
  const by = new Map();
  let unknown = 0;
  for (const r of rows) {
    const k = r.product + ' / ' + r.route;
    const a = by.get(k) || { calls: 0, neurons: 0, errors: 0, models: new Set(), unknown: 0, est: 0 };
    a.calls++; a.errors += r.ok ? 0 : 1; a.models.add(r.model);
    a.est += r.estimated ? 1 : 0;
    if (r.neurons == null) { a.unknown++; unknown++; } else a.neurons += r.neurons;
    by.set(k, a);
  }
  const total = [...by.values()].reduce((x, a) => x + a.neurons, 0);
  console.log(`Workers AI spend, last ${days} day(s), from ${LEDGER}`);
  console.log(`rates read ${RATES_READ_ON} from developers.cloudflare.com/workers-ai/platform/pricing`);
  console.log('');
  console.log('product / route'.padEnd(34) + 'calls'.padStart(7) + 'est.neuron'.padStart(11) + 'share'.padStart(8) + 'errors'.padStart(8) + '  models');
  for (const [k, a] of [...by.entries()].sort((x, y) => y[1].neurons - x[1].neurons)) {
    const share = total ? Math.round((a.neurons / total) * 100) + '%' : '-';
    console.log(k.padEnd(34) + String(a.calls).padStart(7) + a.neurons.toFixed(1).padStart(11) + share.padStart(8) + String(a.errors).padStart(8) + '  ' + [...a.models].join(', '));
  }
  console.log('');
  /* NOT "of 10,000". The allowance is Cloudflare's, in Cloudflare's unit; this total is ours, from token counts.
     See the header: a refusal has arrived while this total read 5,691 and not arrived on a day it read 76,392. */
  console.log(`total booked: ${total.toFixed(1)} neurons estimated from published rates - not a share of Cloudflare's ${DAILY_FREE_NEURONS}-neuron free allocation, which is a different quantity and cannot be read with this token` + (unknown ? `, plus ${unknown} call(s) with no published rate (not counted as zero)` : ''));
  return 0;
}

/* THE PRECEDENCE ORDER, PROVED IN BOTH DIRECTIONS. status is derived when a caller does not pass one:
   refused first, then empty, then answered. An order like that is one wrong branch away from calling a
   refusal an answer, which would make every count fiction - so the cases where two signals are present at
   once are the ones that matter: a refusal that also carries a body, an empty that also carries a code, and
   a refusal that also looks empty. Each of those must land on the stronger signal, and an explicit status
   from the caller must win over all of them. */
function selftest() {
  const cases = [
    [{ refused: true, ok: true, code: 'cloudflare 4006' }, 'refused', 'a refusal that also carries a body is still a refusal'],
    [{ ok: false, code: 'http 200 with no body' }, 'empty', 'an empty answer that also carries a code is empty, not answered'],
    [{ refused: true, ok: false, code: 'account_quota' }, 'refused', 'a refusal that also looks empty is a refusal'],
    [{ ok: true }, 'answered', 'a plain success is answered'],
    [{}, 'answered', 'a row with nothing said about it is answered, which is what the old callers were'],
    [{ status: 'empty', refused: true }, 'empty', 'an explicit status from the caller wins over the derivation'],
  ];
  let bad = 0;
  for (const [row, want, why] of cases) {
    const got = book(row).status;
    const ok = got === want;
    if (!ok) bad++;
    console.log((ok ? 'PASS' : 'FAIL') + ' selftest: ' + why + ' (got ' + got + ', wanted ' + want + ')');
  }
  const code = book({ ok: false, code: 'cloudflare 4006 on fa' }).code;
  const okCode = code === 'cloudflare 4006 on fa';
  if (!okCode) bad++;
  console.log((okCode ? 'PASS' : 'FAIL') + ' selftest: the upstream code reaches the row intact (got ' + JSON.stringify(code) + ')');
  console.log('selftest ' + (bad ? 'FAILED: ' + bad + ' case(s)' : 'passed') + ', ' + (cases.length + 1) + ' case(s)');
  return bad ? 1 : 0;
}

const args = process.argv.slice(2);
const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (!invokedDirectly) {
  /* imported: no CLI, no output */
} else if (args.includes('--selftest')) {
  process.exit(selftest());
} else if (args.includes('--day')) {
  const i = args.indexOf('--day');
  process.exit(dayReport(args[i + 1] || new Date().toISOString().slice(0, 10)));
} else if (args.includes('--report')) {
  const i = args.indexOf('--days');
  process.exit(report(i >= 0 ? Number(args[i + 1]) || 1 : 1));
} else if (args.length === 0) {
  console.log('usage: node tools/release/ai-spend.mjs --report [--days N]');
  console.log('       import { spend } from this file and call it where the model is called');
  process.exit(2);
}
