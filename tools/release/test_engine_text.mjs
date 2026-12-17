/* The phone's engine, asked the questions a user's workflow asks.

   The first case is a planted failure it must refuse: a node type the engine has no branch for still has to
   stop the run with "not supported on device", or "data.template runs here" would be a claim with nothing
   behind it. The rest are the translations the console's names need: data.template renders {{placeholders}},
   data.text runs the console's text tool with the console's params and returns the console's shapes.

   Why this exists: the app's own copy says "On-device steps: manual trigger, set values, text template,
   math, condition, delay, log and approval", and until now a graph authored in the console with a
   data.template node stopped on the phone at that step. A user reads that as the app lying. */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const LocalEngine = require('../../android/sentrix/assets/engine.js');

const store = { data: null, load() { return this.data; }, save() { this.data = this.data; } };
let bad = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' -> ' + detail}`);
  bad += ok ? 0 : 1;
};

function engineWith(nodes, edges) {
  const e = new LocalEngine({ load: () => null, save: () => {} });
  e.put({ id: 'wf', name: 'probe', graph: { nodes, edges } });
  return e;
}

async function run(nodes, edges, payload) {
  const e = engineWith(nodes, edges);
  const r = await e.run('wf', payload || {});
  return { e, r };
}

const t = (id) => ({ id, type: 'trigger.manual' });

// 1. A planted failure: no branch, so the run must fail with the device's own refusal.
{
  const { r } = await run([t('start'), { id: 'x', type: 'slack.webhook', params: { url: 'https://x' } }],
    [{ from: 'start', to: 'x' }]);
  check('a connector is refused', r.status === 'failed' && /not supported on device/.test(r.message || ''),
    `status=${r.status} message=${r.message}`);
}

// 2. The console's name for a text template reaches the template renderer.
{
  const { r } = await run([
    t('start'),
    { id: 'set', type: 'logic.set', params: { values: { message: 'on this device' } } },
    { id: 'say', type: 'data.template', params: { template: 'Offline text: {{message}}' } },
  ], [{ from: 'start', to: 'set' }, { from: 'set', to: 'say' }]);
  const step = (r.steps || []).find((s) => s.node === 'say');
  check('data.template renders {{message}}',
    r.status === 'success' && step && step.output === 'Offline text: on this device',
    `status=${r.status} message=${r.message} step=${JSON.stringify(step)}`);
}

// 3. The console's text tool, with its params and its shape.
{
  const { r } = await run([
    t('start'),
    { id: 'up', type: 'data.text', params: { op: 'upper', text: 'on device' } },
  ], [{ from: 'start', to: 'up' }]);
  const step = (r.steps || []).find((s) => s.node === 'up');
  check('data.text op=upper', r.status === 'success' && step && step.output && step.output.text === 'ON DEVICE',
    `status=${r.status} message=${r.message} step=${JSON.stringify(step)}`);
}

// 4. A second shape from the same tool: parts, not text.
{
  const { r } = await run([
    t('start'),
    { id: 'sp', type: 'data.text', params: { op: 'split', text: 'a,b,c', separator: ',' } },
  ], [{ from: 'start', to: 'sp' }]);
  const step = (r.steps || []).find((s) => s.node === 'sp');
  check('data.text op=split returns parts',
    r.status === 'success' && step && Array.isArray(step.output && step.output.parts) &&
      step.output.parts.join('|') === 'a|b|c',
    `status=${r.status} step=${JSON.stringify(step)}`);
}

// 5. An op the device does not implement must fail loudly rather than return empty text.
{
  const { r } = await run([
    t('start'),
    { id: 'nope', type: 'data.text', params: { op: 'reverse', text: 'abc' } },
  ], [{ from: 'start', to: 'nope' }]);
  check('an unknown text op is refused', r.status === 'failed' && /not supported on device/.test(r.message || ''),
    `status=${r.status} message=${r.message}`);
}

// 6. The claim the Templates screen makes is derived from this set, so it has to agree with the branch.
{
  const e = new LocalEngine({ load: () => null, save: () => {} });
  check('supports() agrees with the branch',
    e.supports('data.template') && e.supports('data.text') && !e.supports('logic.if'),
    `data.template=${e.supports('data.template')} data.text=${e.supports('data.text')} logic.if=${e.supports('logic.if')}`);
}

console.log(`engine text: ${6 - bad} of 6 cases correct`);
process.exit(bad === 0 ? 0 : 1);
