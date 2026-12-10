/* The spend ledger has to be right in the three places it can quietly be wrong:
 *   1. the arithmetic - a published rate misapplied understates or overstates every call of that model
 *   2. a refused call - booking it at the rate invents a spend that never happened
 *   3. an unknown model - counting it as zero makes the total look complete when it is not
 * It also has to write one row per call, tagged with the product, because the whole point is saying
 * which product spent the shared allowance.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = path.join(os.tmpdir(), 'prism-ai-spend-' + process.pid + '.jsonl');
process.env.AI_SPEND_LEDGER = tmp;
try { fs.unlinkSync(tmp); } catch (e) {}

const { spend, neuronsFor, tokensFromText, RATES_READ_ON, DAILY_FREE_NEURONS } = await import('../tools/release/ai-spend.mjs');

let fails = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  ' + detail : ''}`);
  if (!ok) fails++;
};

/* 1. arithmetic, against the published m2m100 rate of 31,050 neurons per M tokens each way */
const m = neuronsFor('@cf/meta/m2m100-1.2b', { inTokens: 1000, outTokens: 1000 });
check('m2m100 1000+1000 tokens costs 62.1 neurons', Math.abs(m.neurons - 62.1) < 0.001, `${m.neurons}`);
const big = neuronsFor('@cf/meta/llama-3.3-70b-instruct-fp8-fast', { inTokens: 490, outTokens: 3300 });
check('a 70b build costs about 689 neurons', Math.abs(big.neurons - 689) < 6, `${big.neurons.toFixed(1)}`);
const whisper = neuronsFor('@cf/openai/whisper-large-v3-turbo', { units: 10 });
check('10 audio minutes on whisper-large-v3-turbo costs 466.3 neurons', Math.abs(whisper.neurons - 466.3) < 0.01, `${whisper.neurons}`);

/* 2. a refused call is zero, and it is still a row */
const refused = spend({ product: 'prism', route: 'i18n-fill', model: '@cf/meta/m2m100-1.2b', inTokens: 900, outTokens: 0, refused: true, ok: false, note: '4006' });
check('a refused call books zero neurons', refused.neurons === 0, `${refused.neurons}`);
check('a refused call keeps its row', refused.refused === true && refused.ok === false);

/* 3. an unknown model is null, never zero */
const unknown = neuronsFor('@cf/meta/does-not-exist', { inTokens: 5, outTokens: 5 });
check('an unknown model has no rate', unknown.neurons === null && unknown.known === false);
const urow = spend({ product: 'prism', route: 'x', model: '@cf/meta/does-not-exist', inTokens: 5, outTokens: 5 });
check('an unknown model books null, not zero', urow.neurons === null, String(urow.neurons));

/* 4. a real call is booked with its product and its numbers */
const row = spend({ product: 'prism', route: 'i18n-fill', model: '@cf/meta/m2m100-1.2b', inTokens: tokensFromText('Show the whole timeline'), outTokens: tokensFromText('اعرض الخط الزمني كله'), estimated: true, ms: 210 });
check('the row carries the product', row.product === 'prism');
check('the row carries both token counts', row.inTokens > 0 && row.outTokens > 0, `${row.inTokens}/${row.outTokens}`);
check('the row carries the neurons it cost', row.neurons > 0 && row.neurons < 1, `${row.neurons}`);
check('the rate read date is carried', RATES_READ_ON === '2026-12-11');
check('the free allowance is the published 10,000', DAILY_FREE_NEURONS === 10000);

/* 5. the sink form: a Worker has no filesystem, so the same row has to be writable somewhere else */
const sunk = [];
const srow = spend({ product: 'lucid', route: 'build', model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', inTokens: 490, outTokens: 3300 }, (r) => sunk.push(r));
check('a custom sink receives the row instead of the file', sunk.length === 1 && sunk[0].product === 'lucid');
check('the sink form computes the same neurons', Math.abs(srow.neurons - 688.9) < 1, `${srow.neurons.toFixed(1)}`);

const lines = fs.readFileSync(tmp, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
check('one line per call booked', lines.length === 3, `${lines.length} lines for 3 file calls`);
check('every line is parseable JSON with a product tag', lines.every((l) => typeof l.product === 'string' && l.product.length));

try { fs.unlinkSync(tmp); } catch (e) {}
console.log(fails ? `\n${fails} check(s) failed` : '\nall checks passed');
process.exit(fails ? 1 : 0);
