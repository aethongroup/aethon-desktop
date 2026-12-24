/* The prover gate's own test. It exists because the gate is the thing that stops a model answer reaching a
   pack unexamined, and a gate nobody tests is a gate that quietly stops refusing. Every case here runs with a
   stubbed door, so the test costs nothing and can run in CI. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { proveCell, Refusals } from './i18n-prove-gate.mjs';

const KEY = 'The update service is answering with old information. Try again shortly.';
const GOOD = 'Der Update-Dienst antwortet mit alten Informationen. Versuchen Sie es bald wieder.';
const JUNK = '13) Cumann Uaimheadóireachta na hÉireann (cuid de Chumann Tarrtháil Uaimhe na hÉireann).';

let answer = { results: [{ out: 'The update service is responding with old information. Try again soon.' }] };
globalThis.fetch = async () => ({ json: async () => answer });

/* A faithful value is written. */
const ok = await proveCell({ source: KEY, lang: 'de-DE', value: GOOD });
assert.equal(ok.ok, true, 'a value the prover can read back is written');

/* A value about something else is refused, and the refusal carries the back-translation so a person can see
   what the route said rather than a count. */
answer = { results: [{ out: '13) Irish Speleological Union (part of Irish Cave Conservation Union)' }] };
const bad = await proveCell({ source: KEY, lang: 'ga-IE', value: JUNK });
assert.equal(bad.ok, false, 'a value about something else is refused');
assert.match(bad.why, /^prover:/, 'the refusal names the prover state it refused for');
assert.match(String(bad.back), /Speleological/, 'the refusal keeps the back-translation');

/* A door that never answers is a hold, not a pass: silence must not write a cell. */
globalThis.fetch = async () => { throw new Error('door down'); };
const silent = await proveCell({ source: KEY, lang: 'kk-KZ', value: 'anything at all' });
assert.equal(silent.ok, false, 'a door that does not answer never writes a cell');

/* Refusals are recorded, one row per cell, with the value and the reason. */
const tmp = path.join(os.tmpdir(), 'prove-gate-test.json');
try { fs.unlinkSync(tmp); } catch {}
const r = new Refusals(tmp);
r.add({ code: 'ga-IE', key: KEY, value: JUNK, why: bad.why, back: bad.back });
assert.equal(r.save({ why: 'test' }), 1, 'a refusal is written to the record');
const rec = JSON.parse(fs.readFileSync(tmp, 'utf8'));
assert.equal(rec.rows.length, 1);
assert.equal(rec.rows[0].code, 'ga-IE');
assert.match(rec.rows[0].why, /prover:/);
fs.unlinkSync(tmp);

console.log('prove-gate: 4 of 4 - a proven value is written, an unrelated one is refused with its back-translation, a silent door writes nothing, and a refusal is recorded');
