#!/usr/bin/env node
/* THE ONE OWNER OF THE ACCOUNT'S RATION.

 * Why this exists: on 21 Dec 2026 two fills were spending one Workers AI account and neither could see the
 * other. The NUR chrome-key fill was refused with Cloudflare's error 4006 at 03:24Z while the account's day
 * stood at 5,691 neurons, and the desktop i18n fill had spent 20,204 neurons the day before. Each fill knew
 * only its own calls, so the fill that happened to run second looked like the one that broke the account.
 *
 * So there is one place that answers "may this product spend N more cells today", and both fills ask it
 * before a chunk. It answers from the account's own record - aiInferenceAdaptiveGroups, which sees every
 * caller, not only the door - and from a ledger of what it has already handed out today.
 *
 * WHAT IT IS NOT: a measurement of the account's allowance. That is unknown. The record shows 76,392 neurons
 * on 10 Dec, 21,015 on 20 Dec, and a 4006 on 21 Dec at 5,691, which no single daily allowance explains. So
 * the ceiling below is a POLICY number with its basis written down, and the ledger records every refusal so
 * that the policy can be corrected by evidence instead of by argument.
 *
 * WHAT A REFUSAL MEANS HERE, measured on 2026-12-21 rather than assumed: Cloudflare's 4006 arrives in bursts
 * and clears. Refused at 00:27Z, serving again at 02:00Z; refused at 03:41Z, and at 04:03Z all three instruct
 * models (8b, 70b, scout) answered a cell normally. The account's day stood at 5,691 neurons through both
 * refusals, on an account that has spent 76,392 in a day. So 4006 is not a day's ration on this account.
 *
 * WHAT THE ACCOUNT'S OWN RECORD SAYS ABOUT THE 10,000 FIGURE, measured on 2026-12-23 from
 * aiInferenceAdaptiveGroups, per model, because the account total hides which caller spent it:
 *   21 Dec  account 21,529   llama-3.3-70b 14,081 (556 calls) - llama-3.1-8b 3,343 (2,991) - scout 3,123 (583) - qwen 980 (82)
 *   22 Dec  account 12,940   llama-3.3-70b 12,918 (164 calls) - llama-3.1-8b 19 (5) - every other model 0
 *   23 Dec  account      0   every model 0: 42 calls between 00:00Z and 01:25Z, every one refused
 * The figure "14,083 on 21 Dec" that has been quoted around is the 70b's share of that day, not the account's
 * total, which was 21,529. And the 10,000 in the 4006 text is not a per-UTC-day neuron budget: this account has
 * served 76,392 in a day (10 Dec) and 12,918 the day before, and served 0 on 23 Dec while refusing every call.
 * Whatever the counter counts, it is not our UTC day - so a fill scheduled "just after the reset" is guessing
 * at a boundary nobody has observed, and the 02:10 EET schedule built on it filled nothing and cost a night.
 * THE BOUNDARY IS FOUND BY ASKING, NOT BY INFERRING: tools/release/nur-probe.mjs sends ONE cell and records
 * the time, the model and the answer. A refused call is a measurement of the refusal, never of the pool; the
 * first 200 is the boundary, and only that is written down as one.
 *
 * THE BOUNDARY, MEASURED ON 23 DEC, WRITTEN HERE SO THE NEXT PERSON DOES NOT REBUILD THE ASSUMPTION:
 *   refused 01:26:26Z  account_quota/4006, the account's own served total reading 0 neurons
 *   refused 01:59:24Z  account_quota/4006, same reading
 *   served  05:00:11.393Z  one cell, 8b, "دروازه باز است.", the account's served total 11,754.804 neurons
 *                           and 4,587 calls for the day
 * So the door was shut at 01:59Z and open at 05:00Z: the boundary is somewhere inside that window and nowhere
 * finer was observed. It is not 00:00Z, which is what the old schedule assumed, and a fill placed "just after
 * the reset" is still guessing. Ask the door before spending.
 *
 * The first version of this file treated a refusal as closing the day for every product. That was the right
 * rule for a spent day and the wrong rule here: it would have idled both fills for the rest of 21 Dec after a
 * refusal that cleared in twenty minutes. So a refusal now records a cool-off (COOL_MINUTES, the same window
 * the door's own breaker uses), grants are refused while it lasts, the first grant after it is probe-sized,
 * and a cell that succeeds after the refusal clears it for the day. Nothing here is a theory about which
 * Cloudflare limit produces 4006 - it is what three observations support.
 *
 * Usage:
 *   node tools/release/ration.mjs --product nur-fill --cells 300 --route instruct
 *   node tools/release/ration.mjs --product nur-fill --refused 'cloudflare 4006 on es/"Could not load the mushaf."'
 *   node tools/release/ration.mjs --product nur-fill --ok 'a cell answered after the cool-off'
 *   node tools/release/ration.mjs --product nur-fill --cells 300 --route instruct --day-neurons 5691   # test seam
 *
 * Exit 0 grant, 3 refuse, 4 could not read the account (never a grant on an unread day).
 * The token is read from CF_API_TOKEN or --token-path, never from a flag value: a token on a command line
 * ends up in a process list and a log line.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const ACCOUNT = '958e5017e0e74e6858938ea978382ae9';

/* The policy ceiling for a day of background translation work, over every product together. Its basis: the
 * largest day this account has spent is 76,392 neurons (2026-12-10, aiInferenceAdaptiveGroups), so 40,000 is
 * about half of the busiest day on record, which leaves the other half of a busy day for live traffic. It is
 * chosen, not measured. Change it when the record says it is wrong - not when a fill runs out. */
const POLICY_CEILING_NEURONS = 40000;
/* Each product's portion of the ceiling, so one fill cannot take the day before another asks. */
const PORTIONS = { 'nur-fill': 12000, 'aethon-desktop': 20000 };
const DEFAULT_PORTION_NEURONS = 5000;
/* WHAT A CELL COSTS, per cell and not per call - a distinction this file got wrong once and the projection
 * was wrong by five times because of it. A cell is one key in one language; the gate asks a back-translation
 * for every cell and a sense question for some, so a cell is several calls. Measured on this account:
 *   translate (m2m100): 0.93 a call and one call a cell, 962 calls costing 811 neurons on 20 Dec.
 *   instruct (scout):   4.9-5.1 a call and about 4.8 calls a cell, so ~24.5 a cell - 1,459.6 neurons over 270
 *                       calls on 21 Dec. An earlier figure of 5.4 was per call and was read as per cell.
 *   instruct-8b:        1.14 a call (439 calls, 499.2 neurons, 21 Dec) at about 3.2 calls a cell, plus the
 *                       short-cell second opinion at ~12 a call (qwen: 28 calls, 335 neurons) on 62% of cells.
 *                       Measured end to end on Spanish: 834 neurons for 136 cells = 6.1 a cell.
 */
const PER_CELL = { translate: 0.93, instruct: 24.5, 'instruct-8b': 6.1 };
/* How long a refusal holds grants, and how large the first grant after it may be. The window matches the door's
 * own breaker so the two cannot disagree about whether the route is open. */
const COOL_MINUTES = 15;
const PROBE_CELLS = 10;

/* THE ARITHMETIC, IN ONE PLACE, BECAUSE --share-check USED TO COMPUTE ITS OWN.
 *
 * The diagnostic printed floor(asked * SHARE) - its own version of the rule - and answered 0 for a two-cell
 * ask while the real path granted 2. That is the format-string lesson in a calculator: a check that recomputes
 * the rule describes it instead of running it, and it agrees with itself for ever. Both callers call this now,
 * and --share-check prints rawCapacity, capacity, spent and grant separately so the arithmetic is visible
 * rather than asserted.
 *
 *   capacity is the share of the whole portion (and of the whole ceiling), never of what is left of them;
 *   a positive capacity under one cell is rounded up to one, so the last cell can still be bought;
 *   the day's spend comes off once; and byCeiling - what the account has left - stays a hard bound. */
function grantFor({ byCeiling, portion, perCell, ceilingNeurons, spentCells, asked }) {
  const portionCells = Math.floor(portion / perCell);
  const ceilingCells = Math.floor(ceilingNeurons / perCell);
  const rawCapacity = Math.max(0, Math.min(ceilingCells, portionCells)) * SHARE;
  const capacity = rawCapacity > 0 ? Math.max(1, Math.floor(rawCapacity)) : 0;
  const remaining = Math.max(0, capacity - spentCells);
  const grant = Math.max(0, Math.min(asked || Infinity, remaining, Math.max(0, byCeiling)));
  return { rawCapacity, capacity, spent: spentCells, remaining, grant };
}

/* A GRANT IS NOT A LICENCE TO SPEND THE DAY AT ONCE. Measured 2026-12-23: the midnight fill was granted its
 * whole 20,000-neuron portion and took it before 00:23Z, and every measurement that needed the first minutes
 * after the reset found the door already cooling until 00:40:04Z. The pool is shared with the products, and a
 * fill is not more important than the day's real work. So a grant is a share of the portion: by default a
 * quarter, and the rest of the day is left for everything that is not a fill. AI_RATION_SHARE=1 restores the
 * old behaviour deliberately, and says so in the row it books rather than doing it silently.
 * This bounds the fill. It does not settle the account's real daily allowance, which is still unknown: the
 * ceiling above is a policy number, and the rows in the ledger are what will name the real one. */
const SHARE = (() => {
  const raw = process.env.AI_RATION_SHARE;
  if (raw === undefined || raw === '') return 0.25;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0 || n > 1) {
    console.error(JSON.stringify({ verdict: 'refuse', why: 'AI_RATION_SHARE must be a number above 0 and at most 1; refusing rather than guessing what was meant', share: raw }));
    process.exit(4);
  }
  return n;
})();

/* --share-check runs the SAME function the real path runs, with --spent defaulting to 0, and prints
 * rawCapacity, capacity, spent and grant as separate numbers. It reads no account: --day-neurons stubs the
 * day's total the way the tests do, and defaults to 0, so this proves the arithmetic and nothing else. */
if (process.argv.includes('--share-check')) {
  const argv2 = process.argv.slice(2);
  const argAt2 = (name) => { const i = argv2.indexOf('--' + name); return i === -1 ? null : argv2[i + 1]; };
  const asked = Number(argv2[argv2.indexOf('--share-check') + 1] || 100);
  const product = argAt2('product') || 'nur-fill';
  const route = argAt2('route') || 'instruct';
  const perCell = PER_CELL[route];
  if (!perCell) { console.error(JSON.stringify({ verdict: 'refuse', why: 'no per-cell figure for route ' + route })); process.exit(2); }
  const portion = PORTIONS[product] !== undefined ? PORTIONS[product] : DEFAULT_PORTION_NEURONS;
  const dayNeurons = Number(argAt2('day-neurons') || 0);
  const spent = Number(argAt2('spent') || 0);
  const byCeiling = Math.floor(Math.max(0, POLICY_CEILING_NEURONS - dayNeurons) / perCell);
  const d = grantFor({ byCeiling, portion, perCell, ceilingNeurons: POLICY_CEILING_NEURONS, spentCells: spent, asked });
  console.log(JSON.stringify({ asked, share: SHARE, rawCapacity: d.rawCapacity, capacity: d.capacity, spent: d.spent, grant: d.grant }));
  process.exit(0);
}


const argv = process.argv.slice(2);
const argAt = (name) => { const i = argv.indexOf('--' + name); return i === -1 ? null : argv[i + 1]; };
const LEDGER = argAt('ledger') ? path.resolve(String(argAt('ledger'))) : path.join(ROOT, 'tools/ci/ai-ration.jsonl');
const opt = (name, dflt = null) => {
  const i = argv.indexOf('--' + name);
  return i === -1 ? dflt : (argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[i + 1]);
};
const product = String(opt('product', '') || '').trim();
const cellsAsked = Number(opt('cells', 0)) || 0;
const route = String(opt('route', 'instruct'));
const refused = opt('refused', null);
const succeeded = opt('ok', null);
/* A fill reports what it ACTUALLY used when a chunk ends early. Without this, a grant of 200 cells that produced
 * 30 spends the portion for work nobody did - measured on 21 Dec, when the NUR fill's portion ran out with
 * 2,239 cells granted and about 465 used. */
const used = opt('used', null);
/* A harness may move the clock, so the cool-off can be tested without waiting fifteen minutes for it. */
const nowArg = opt('now', null);
const nowMs = nowArg && nowArg !== true ? Date.parse(String(nowArg)) : Date.now();
const nowIso = new Date(nowMs).toISOString();
/* A harness may stub the day's total instead of reading the account: --day-neurons, or RATION_DAY_NEURONS in the
 * environment so a test can run the real fill against the real owner without a token. A stubbed day is a
 * stubbed read and the ledger row still says what was granted. */
let seam = opt('day-neurons', null);
if (seam === null && process.env.RATION_DAY_NEURONS) seam = process.env.RATION_DAY_NEURONS;
if (seam === true) seam = '0';
const day = String(opt('day', '') || new Date().toISOString().slice(0, 10));
const perCell = PER_CELL[route] || PER_CELL.instruct;

if (!product) { console.error('ration: --product is required, because a grant nobody owns is not a grant'); process.exit(2); }
if (!(route in PER_CELL)) { console.error('ration: --route must be translate or instruct'); process.exit(2); }

const rows = () => {
  try {
    return fs.readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
  } catch (e) { return []; }
};
const append = (row) => {
  fs.mkdirSync(path.dirname(LEDGER), { recursive: true });
  fs.appendFileSync(LEDGER, JSON.stringify(row) + '\n');
};

const today = rows().filter((r) => r.day === day);

/* A refusal holds grants for a cool-off; a cell that succeeds after it clears the day. Both are recorded here
 * so that every fill reads the same state instead of each remembering its own. */
if (refused) {
  const until = new Date(nowMs + COOL_MINUTES * 60000).toISOString();
  append({ kind: 'refused', ts: nowIso, day, product, route, until, why: String(refused).slice(0, 400) });
  console.log(JSON.stringify({ verdict: 'refuse', why: 'refusal recorded: no product is granted cells until ' + until + ', then a probe-sized grant until a cell answers', day, product, until, recorded: String(refused).slice(0, 400) }));
  process.exit(3);
}
if (used !== null && used !== true) {
  append({ kind: 'used', ts: nowIso, day, product, route, cells: Number(used) || 0 });
  console.log(JSON.stringify({ verdict: 'recorded', day, product, used_cells: Number(used) || 0 }));
  process.exit(0);
}
if (succeeded) {
  append({ kind: 'ok', ts: nowIso, day, product, route, note: String(succeeded).slice(0, 400) });
  console.log(JSON.stringify({ verdict: 'recorded', why: 'a cell answered after the refusal, so the cool-off is over for the rest of the day', day, product }));
  process.exit(0);
}

const refusals = today.filter((r) => r.kind === 'refused').sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
const lastRefusal = refusals.length ? refusals[refusals.length - 1] : null;
const clearedAfter = lastRefusal
  ? today.some((r) => r.kind === 'ok' && String(r.ts) > String(lastRefusal.ts))
  : true;
const coolUntil = lastRefusal && !clearedAfter
  ? Date.parse(lastRefusal.until || new Date(Date.parse(lastRefusal.ts) + COOL_MINUTES * 60000).toISOString())
  : 0;

let dayNeurons = null;
if (seam !== null) {
  dayNeurons = Number(seam);
  if (!Number.isFinite(dayNeurons)) { console.error('ration: --day-neurons must be a number'); process.exit(2); }
} else {
  let token = process.env.CF_API_TOKEN || '';
  const tp = opt('token-path', null);
  if (!token && tp) { try { token = fs.readFileSync(String(tp), 'utf8').trim(); } catch (e) { token = ''; } }
  if (!token) { console.error(JSON.stringify({ verdict: 'refuse', why: 'could not read the account: no token', day })); process.exit(4); }
  const q = { query: '{ viewer { accounts(filter: {accountTag: "' + ACCOUNT + '"}) { aiInferenceAdaptiveGroups(filter: {date_geq: "' + day + '", date_leq: "' + day + '"}, limit: 1000) { count sum { totalNeurons } } } } }' };
  try {
    const r = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(q) });
    const j = await r.json();
    if (!r.ok || j.errors) throw new Error('graphql: ' + JSON.stringify(j.errors || r.status).slice(0, 200));
    const groups = (((j.data || {}).viewer || {}).accounts || [{}])[0].aiInferenceAdaptiveGroups || [];
    dayNeurons = groups.reduce((n, g) => n + ((g.sum && g.sum.totalNeurons) || 0), 0);
  } catch (e) {
    console.error(JSON.stringify({ verdict: 'refuse', why: 'could not read the account, so nothing is granted: ' + String(e.message).slice(0, 200), day }));
    process.exit(4);
  }
}

const portion = PORTIONS[product] !== undefined ? PORTIONS[product] : DEFAULT_PORTION_NEURONS;
/* What the product has spent is what it USED where it said so, and what it was granted where it did not. */
const usedCells = today.filter((r) => r.kind === 'used' && r.product === product).reduce((n, r) => n + (r.cells || 0), 0);
const grantedCells = today.filter((r) => r.kind === 'grant' && r.product === product).reduce((n, r) => n + (r.granted_cells || 0), 0);
/* A GRANT IS NOT A SPEND. capacity is about neurons, and a grant nobody used spends none: charging the day
   for a grant charges it for a decision rather than an expense, and that is what made the queue look exhausted
   while nothing had been filled. remaining is recomputed from actual spend before every grant, so a run that
   granted 122 and used 0 leaves 122 for the next one, and the run that uses them leaves 0.
   THE BOUND DEPENDS ON THIS BEING READ AT GRANT TIME: two fills reading spent=0 at the same moment could each
   be granted the full capacity, which is a race and not a rule. The answer to it is the dispatch shape - one
   fill at a time - and if concurrent fills ever happen, this check has to move to spend time. */
const spentCells = usedCells;
const productSpent = spentCells * perCell;
const accountLeft = POLICY_CEILING_NEURONS - dayNeurons;
const productLeft = portion - productSpent;
const byCeiling = Math.floor(Math.max(0, accountLeft) / perCell);
const byPortion = Math.floor(Math.max(0, productLeft) / perCell);
/* THE SHARE BOUNDS THE DAY, NOT THE ASK. Measured 2026-12-23: this line multiplied the ask by the share, so a
   fill asking for one, two or three cells was granted floor(ask * 0.25) = 0 and refused with "this product has
   taken its portion of the day" - a false reason, and a zero that reads as "nothing to do". The capacity is what
   the share applies to; the ask is then capped by it, and by what is left of the capacity today. */
/* CAPACITY COMES FROM THE WHOLE PORTION, NOT FROM WHAT IS LEFT OF IT. byPortion is the portion minus today's
   spend, and subtracting the spend again would charge it twice: a day that had used 60 of its 122 cells would
   be granted 47 rather than 62. The rule itself lives in grantFor(), above, so this path and --share-check
   cannot drift apart. */
const decision = grantFor({ byCeiling, portion, perCell, ceilingNeurons: POLICY_CEILING_NEURONS, spentCells, asked: cellsAsked });
const { rawCapacity, capacity: capacityCells, remaining: remainingCells, grant } = decision;

const base = {
  day, product, route,
  account_day_neurons: Number(dayNeurons.toFixed(1)),
  ceiling_neurons: POLICY_CEILING_NEURONS,
  account_left_neurons: Number(accountLeft.toFixed(1)),
  product_portion_neurons: portion,
  product_granted_cells_today: grantedCells,
  product_spent_cells_today: spentCells,
  share_of_portion: undefined,
  per_cell_neurons: perCell,
  cells_asked: cellsAsked,
  ceiling_basis: 'half of the largest day this account has spent (76,392 neurons, 2026-12-10); a policy number, not the account allowance, which is unknown'
};

if (coolUntil && nowMs < coolUntil) {
  console.log(JSON.stringify({ ...base, grant_cells: 0, verdict: 'refuse', why: 'Cloudflare refused this account at ' + lastRefusal.ts + ' (' + (lastRefusal.why || 'no reason recorded') + '). Nothing is granted until ' + new Date(coolUntil).toISOString() + ', and then only a probe-sized grant until a cell answers.' }));
  process.exit(3);
}
/* After a refusal's cool-off, the first grant is probe-sized: the refusal may be over, and the cheapest way to
 * find out is to let one fill try a handful of cells rather than hand out a full portion on a guess. */
const probeCapped = coolUntil > 0;
const effectiveGrant = probeCapped ? Math.min(grant, PROBE_CELLS) : grant;
if (effectiveGrant <= 0) {
  const why = byCeiling <= 0
    ? 'the account has spent ' + Math.round(dayNeurons) + ' neurons today, at or past the ' + POLICY_CEILING_NEURONS + ' policy ceiling'
    : 'this product has taken its ' + portion + ' neuron portion of the day (' + spentCells + ' cells spent of ' + grantedCells + ' granted)';
  console.log(JSON.stringify({ ...base, grant_cells: 0, verdict: 'refuse', why }));
  process.exit(3);
}
append({ kind: 'grant', ts: nowIso, day, product, route, cells_asked: cellsAsked, granted_cells: effectiveGrant, share: SHARE, probe: probeCapped, account_day_neurons: Number(dayNeurons.toFixed(1)), ceiling_neurons: POLICY_CEILING_NEURONS });
console.log(JSON.stringify({ ...base, grant_cells: effectiveGrant, verdict: 'grant', share: SHARE, probe_grant: probeCapped || undefined }));
