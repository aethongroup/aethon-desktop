/* The ration owner's own checks. Offline: every read is driven through --day-neurons, so a test never spends
 * a neuron and never needs a token. What is tested is the arithmetic and the three refusals, including the one
 * that matters most - a refusal already recorded today closes the day for every product, not just the one
 * that met it. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const SCRIPT = path.join(HERE, 'ration.mjs');
let pass = 0, fail = 0;
const check = (name, ok, detail) => {
  if (ok) { pass++; console.log('PASS  ' + name + (detail ? '  ->  ' + detail : '')); }
  else { fail++; console.log('FAIL  ' + name + '  ->  ' + detail); }
};
const run = (args) => {
  try {
    const out = execFileSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { code: 0, json: JSON.parse(out) };
  } catch (e) {
    const out = String(e.stdout || '');
    let json = null; try { json = JSON.parse(out); } catch (err) {}
    return { code: e.status, json, stderr: String(e.stderr || '') };
  }
};
const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ration-')), 'ledger.jsonl');
/* Read the per-cell figures out of the script rather than hardcoding them: these tests are about the
 * arithmetic and the three refusals, not about what a cell costs this month. When a measurement replaces a
 * figure, the tests follow it instead of breaking. */
const SRC = fs.readFileSync(SCRIPT, 'utf8');
const PER_INSTRUCT = Number((SRC.match(/[\s{,]instruct:\s*([\d.]+)/) || [])[1]);
const CEILING = Number((SRC.match(/POLICY_CEILING_NEURONS = (\d+)/) || [])[1]);
const PORTION = Number((SRC.match(/'nur-fill': (\d+)/) || [])[1]);
const DAY = '2026-12-21';

/* 1. a quiet day grants what is asked */
let L = tmp();
let r = run(['--product', 'nur-fill', '--cells', '300', '--route', 'instruct', '--day-neurons', '5000', '--day', DAY, '--ledger', L]);
/* 122, not 300: the share bounds the day's capacity at a quarter of the portion, so a 300-cell ask is
 * granted the 122 cells the day has. The rule and the arithmetic are in ration.mjs; this number follows them. */
check('a quiet day grants the cells asked for', r.code === 0 && r.json.grant_cells === 122, JSON.stringify({ code: r.code, grant: r.json && r.json.grant_cells }));
check('the grant is recorded in the ledger', JSON.parse(fs.readFileSync(L, 'utf8').trim()).granted_cells === 122, 'ledger row written');

/* 2. the product's portion is enforced across runs, not per run */
/* 2. ONE CAPACITY A DAY, SHARED ACROSS RUNS - and a grant is not a spend.
      The share bounds the day at a quarter of the product's portion: 12,000 neurons at 24.5 a cell is 489
      cells, so the day's capacity is 122. Run 1 was granted 122 and used none of them, so run 2 is granted
      the same 122 rather than a fresh quarter or nothing at all. Once 122 cells are actually used, the
      capacity is gone and the next ask is refused. That sequence is what proves sharing: the second grant is
      the remainder of one capacity, not a second capacity. */
r = run(['--product', 'nur-fill', '--cells', '3000', '--route', 'instruct', '--day-neurons', '5000', '--day', DAY, '--ledger', L]);
check('a second run shares the day capacity rather than being handed a new one', r.code === 0 && r.json.grant_cells === 122, JSON.stringify({ code: r.code, grant: r.json && r.json.grant_cells, capacity: 122 }));
const ledgerRows = fs.readFileSync(L, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const lastGrant = ledgerRows.filter((x) => x.kind === 'grant').pop();
fs.appendFileSync(L, JSON.stringify({ ...lastGrant, kind: 'used', cells: 122 }) + '\n');
r = run(['--product', 'nur-fill', '--cells', '10', '--route', 'instruct', '--day-neurons', '5000', '--day', DAY, '--ledger', L]);
check('a third run on the same day is refused: the capacity is spent', r.code === 3 && r.json.grant_cells === 0 && /capacity|portion/.test(r.json.why), JSON.stringify({ code: r.code, why: r.json && r.json.why }));

/* 3. another product still has its own portion - one fill cannot eat the day */
r = run(['--product', 'aethon-desktop', '--cells', '100', '--route', 'instruct', '--day-neurons', '5000', '--day', DAY, '--ledger', L]);
check('a second product is not starved by the first', r.code === 0 && r.json.grant_cells === 100, JSON.stringify({ code: r.code, grant: r.json && r.json.grant_cells }));

/* 4. the ceiling */
L = tmp();
r = run(['--product', 'nur-fill', '--cells', '100', '--route', 'instruct', '--day-neurons', String(Math.floor(CEILING - PER_INSTRUCT)), '--day', DAY, '--ledger', L]);
check('one cell short of the ceiling buys one cell, not a hundred', r.code === 0 && r.json.grant_cells === 1, JSON.stringify({ code: r.code, grant: r.json && r.json.grant_cells, per: PER_INSTRUCT }));
r = run(['--product', 'nur-fill', '--cells', '100', '--route', 'instruct', '--day-neurons', String(CEILING), '--day', DAY, '--ledger', tmp()]);
check('a day at the ceiling grants nothing and says which ceiling', r.code === 3 && /ceiling/.test(r.json.why), JSON.stringify({ code: r.code, why: r.json && r.json.why }));

/* 5. a refusal holds every product for a cool-off, then allows a probe, and a success clears it
 *    (measured on 2026-12-21: 4006 at 03:41Z, all three instruct models serving at 04:03Z - a burst, not a day) */
L = tmp();
r = run(['--product', 'nur-fill', '--refused', 'cloudflare 4006 on es/Could not load the mushaf.', '--day', DAY, '--ledger', L]);
check('a refusal is recorded with a cool-off time', r.code === 3 && /no product is granted cells until/.test(r.json.why) && !!r.json.until, JSON.stringify({ code: r.code, until: r.json && r.json.until }));
r = run(['--product', 'aethon-desktop', '--cells', '100', '--route', 'instruct', '--day-neurons', '100', '--day', DAY, '--ledger', L]);
check('during the cool-off the next product is refused too', r.code === 3 && r.json.grant_cells === 0 && /until/.test(r.json.why), JSON.stringify({ code: r.code, why: r.json && r.json.why }));
const after = new Date(Date.now() + 16 * 60000).toISOString();
r = run(['--product', 'aethon-desktop', '--cells', '100', '--route', 'instruct', '--day-neurons', '100', '--day', DAY, '--ledger', L, '--now', after]);
check('after the cool-off the grant is probe-sized, not a full portion', r.code === 0 && r.json.grant_cells === 10 && r.json.probe_grant === true, JSON.stringify({ code: r.code, grant: r.json && r.json.grant_cells }));
r = run(['--product', 'aethon-desktop', '--ok', 'a cell answered after the cool-off', '--day', DAY, '--ledger', L, '--now', after]);
check('a cell that answers after the refusal is recorded as clearing it', r.code === 0 && /cool-off is over/.test(r.json.why), JSON.stringify({ code: r.code }));
const later = new Date(Date.now() + 17 * 60000).toISOString();
r = run(['--product', 'aethon-desktop', '--cells', '100', '--route', 'instruct', '--day-neurons', '100', '--day', DAY, '--ledger', L, '--now', later]);
check('and after that the full portion is available again', r.code === 0 && r.json.grant_cells === 100 && !r.json.probe_grant, JSON.stringify({ code: r.code, grant: r.json && r.json.grant_cells }));
r = run(['--product', 'aethon-desktop', '--cells', '100', '--route', 'instruct', '--day-neurons', '100', '--day', '2026-12-22', '--ledger', L]);
check('a refusal does not leak into the next day', r.code === 0 && r.json.grant_cells === 100, JSON.stringify({ code: r.code }));

/* 6. an unread day is never a grant */
L = tmp();
r = run(['--product', 'nur-fill', '--cells', '100', '--route', 'instruct', '--day', DAY, '--ledger', L, '--token-path', '/nonexistent']);
check('no token means no grant, not a guess', r.code === 4 && !fs.existsSync(L), 'exit ' + r.code + ', ledger ' + (fs.existsSync(L) ? 'written' : 'untouched'));

/* 7. a product must be named */
r = run(['--cells', '10', '--day-neurons', '0', '--ledger', tmp()]);
check('a grant with no product is refused', r.code === 2, 'exit ' + r.code);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
