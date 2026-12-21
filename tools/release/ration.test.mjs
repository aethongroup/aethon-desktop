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
const DAY = '2026-12-21';

/* 1. a quiet day grants what is asked */
let L = tmp();
let r = run(['--product', 'nur-fill', '--cells', '300', '--route', 'instruct', '--day-neurons', '5000', '--day', DAY, '--ledger', L]);
check('a quiet day grants the cells asked for', r.code === 0 && r.json.grant_cells === 300, JSON.stringify({ code: r.code, grant: r.json && r.json.grant_cells }));
check('the grant is recorded in the ledger', JSON.parse(fs.readFileSync(L, 'utf8').trim()).granted_cells === 300, 'ledger row written');

/* 2. the product's portion is enforced across runs, not per run */
r = run(['--product', 'nur-fill', '--cells', '3000', '--route', 'instruct', '--day-neurons', '5000', '--day', DAY, '--ledger', L]);
// 12,000 / 5.4 = 2,222 cells for the product; 300 already granted, so 1,922 left
check('the product portion is spent across runs', r.code === 0 && r.json.grant_cells === 1922, JSON.stringify({ code: r.code, grant: r.json && r.json.grant_cells, left: r.json && r.json.account_left_neurons }));
r = run(['--product', 'nur-fill', '--cells', '10', '--route', 'instruct', '--day-neurons', '5000', '--day', DAY, '--ledger', L]);
check('a third run on the same day is refused: the portion is gone', r.code === 3 && r.json.grant_cells === 0 && /portion/.test(r.json.why), JSON.stringify({ code: r.code, why: r.json && r.json.why }));

/* 3. another product still has its own portion - one fill cannot eat the day */
r = run(['--product', 'aethon-desktop', '--cells', '100', '--route', 'instruct', '--day-neurons', '5000', '--day', DAY, '--ledger', L]);
check('a second product is not starved by the first', r.code === 0 && r.json.grant_cells === 100, JSON.stringify({ code: r.code, grant: r.json && r.json.grant_cells }));

/* 4. the ceiling */
L = tmp();
r = run(['--product', 'nur-fill', '--cells', '100', '--route', 'instruct', '--day-neurons', '39990', '--day', DAY, '--ledger', L]);
check('ten neurons under the ceiling buys one cell, not a hundred', r.code === 0 && r.json.grant_cells === 1, JSON.stringify({ code: r.code, grant: r.json && r.json.grant_cells }));
r = run(['--product', 'nur-fill', '--cells', '100', '--route', 'instruct', '--day-neurons', '40000', '--day', DAY, '--ledger', tmp()]);
check('a day at the ceiling grants nothing and says which ceiling', r.code === 3 && /ceiling/.test(r.json.why), JSON.stringify({ code: r.code, why: r.json && r.json.why }));

/* 5. a recorded refusal closes the day for every product */
L = tmp();
r = run(['--product', 'nur-fill', '--refused', 'cloudflare 4006 on es/Could not load the mushaf.', '--day', DAY, '--ledger', L]);
check('a refusal is recorded and closes the day', r.code === 3 && /closed for every product/.test(r.json.why), JSON.stringify({ code: r.code }));
r = run(['--product', 'aethon-desktop', '--cells', '100', '--route', 'instruct', '--day-neurons', '100', '--day', DAY, '--ledger', L]);
check('and the next product is refused even with the whole ceiling free', r.code === 3 && r.json.grant_cells === 0 && /refused this account earlier today/.test(r.json.why), JSON.stringify({ code: r.code, why: r.json && r.json.why }));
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
