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
 * THE REFUSAL IS THE EXACT BOUNDARY. Once Cloudflare answers 4006 on a day, this owner grants nothing more
 * that day - for any product - because a call after a refusal is charged and cannot succeed. A fill that
 * meets a refusal calls this script with --refused and the day is closed for everyone.
 *
 * Usage:
 *   node tools/release/ration.mjs --product nur-fill --cells 300 --route instruct
 *   node tools/release/ration.mjs --product nur-fill --refused 'cloudflare 4006 on es/"Could not load the mushaf."'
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
/* What a cell costs, measured on this account and stated with its source:
 *   translate (m2m100): 0.93 neurons per string, 962 calls costing 811 neurons on 20 Dec.
 *   instruct (scout):   5.4 neurons per call, 1,459.6 over 270 calls on 21 Dec, and flat in string length.
 * The instruct figure is the one that replaced an earlier small-sample estimate of 8.9, which was 65% high. */
const PER_CELL = { translate: 0.93, instruct: 5.4 };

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

/* A refusal closes the day for every product. This is the rule the fills used to apply one at a time, and
 * applying it once, here, is the whole point of a single owner. */
const refusalToday = today.find((r) => r.kind === 'refused');

if (refused) {
  append({ kind: 'refused', ts: new Date().toISOString(), day, product, route, why: String(refused).slice(0, 400) });
  const out = { verdict: 'refuse', why: 'refusal recorded: the day is closed for every product, because a call after a refusal is charged and cannot succeed', day, product, recorded: String(refused).slice(0, 400) };
  console.log(JSON.stringify(out));
  process.exit(3);
}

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
const grantedCells = today.filter((r) => r.kind === 'grant' && r.product === product).reduce((n, r) => n + (r.granted_cells || 0), 0);
const productSpent = grantedCells * perCell;
const accountLeft = POLICY_CEILING_NEURONS - dayNeurons;
const productLeft = portion - productSpent;
const byCeiling = Math.floor(Math.max(0, accountLeft) / perCell);
const byPortion = Math.floor(Math.max(0, productLeft) / perCell);
const grant = Math.max(0, Math.min(byCeiling, byPortion, cellsAsked || Infinity));

const base = {
  day, product, route,
  account_day_neurons: Number(dayNeurons.toFixed(1)),
  ceiling_neurons: POLICY_CEILING_NEURONS,
  account_left_neurons: Number(accountLeft.toFixed(1)),
  product_portion_neurons: portion,
  product_granted_cells_today: grantedCells,
  per_cell_neurons: perCell,
  cells_asked: cellsAsked,
  ceiling_basis: 'half of the largest day this account has spent (76,392 neurons, 2026-12-10); a policy number, not the account allowance, which is unknown'
};

if (refusalToday) {
  console.log(JSON.stringify({ ...base, grant_cells: 0, verdict: 'refuse', why: 'Cloudflare refused this account earlier today (' + (refusalToday.why || 'no reason recorded') + '). The day is closed for every product: a call after a refusal is charged and cannot succeed.' }));
  process.exit(3);
}
if (grant <= 0) {
  const why = byCeiling <= 0
    ? 'the account has spent ' + Math.round(dayNeurons) + ' neurons today, at or past the ' + POLICY_CEILING_NEURONS + ' policy ceiling'
    : 'this product has taken its ' + portion + ' neuron portion of the day (' + grantedCells + ' cells already granted)';
  console.log(JSON.stringify({ ...base, grant_cells: 0, verdict: 'refuse', why }));
  process.exit(3);
}
append({ kind: 'grant', ts: new Date().toISOString(), day, product, route, cells_asked: cellsAsked, granted_cells: grant, account_day_neurons: Number(dayNeurons.toFixed(1)), ceiling_neurons: POLICY_CEILING_NEURONS });
console.log(JSON.stringify({ ...base, grant_cells: grant, verdict: 'grant' }));
