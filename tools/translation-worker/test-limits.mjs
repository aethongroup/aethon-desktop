/* What a stranger may take from a public route.
 *
 * The route has no key by design, so the limits are the only thing between the account's 10,000
 * daily neurons and anyone who finds the URL. These cases plant the shapes that matter: a full-size
 * request priced before it spends anything, one address hammering the request cap, one address
 * spending its hourly share in a few large requests, and the day's ceiling refusing with its own
 * code - plus the quota error that used to read like a content problem.
 */
import worker, { __test_reset } from './worker.js';

const ENV = (quota) => ({
  AI: { run: async (model, input) => {
    if (quota) throw new Error('4006: you have used up your daily free allocation of 10,000 neurons, please upgrade');
    return model.includes('m2m100')
      ? { translated_text: "Projet d'archivage" }
      : { response: "Projet d'archivage" };
  } },
});

const post = (path, body, ip) => new Request('https://datum-tr.test' + path, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
  body: JSON.stringify(body),
});

let bad = 0;
const ok = (name, cond, detail) => {
  console.log((cond ? 'ok: ' : 'FAIL: ') + name + (cond ? '' : '  -> ' + detail));
  if (!cond) bad++;
};

// 1. health says alive and nothing else
__test_reset();
{
  const r = await worker.fetch(new Request('https://datum-tr.test/health'), ENV(false));
  const b = await r.json();
  ok('health returns ok:true and nothing about how to use the route',
    r.status === 200 && JSON.stringify(b) === '{"ok":true}', JSON.stringify(b));
}

// 2. a quota refusal reads as the account's quota, not as a bad string
__test_reset();
{
  const r = await worker.fetch(post('/translate', { source: 'en', target: 'fr', strings: ['Archive project'] }, '10.0.0.1'), ENV(true));
  const b = await r.json();
  const one = b.results && b.results[0];
  ok('4006 comes back as account_quota with a message about the allocation',
    one && one.rejected === 'account_quota' && /daily Workers AI allocation/.test(one.message || ''), JSON.stringify(b).slice(0, 200));
}

// 3. the 5,000-cell amplifier is priced before any model call
__test_reset();
{
  let calls = 0;
  const env = { AI: { run: async () => { calls++; return { translated_text: 'x' }; } } };
  const strings = Array.from({ length: 200 }, (_, i) => 'String ' + i);
  const targets = Array.from({ length: 25 }, (_, i) => 'l' + i);
  const r = await worker.fetch(post('/translate', { source: 'en', targets, strings }, '10.0.0.2'), env);
  const b = await r.json();
  ok('a 200x25 request is refused 429 rate_limited and makes no model call',
    r.status === 429 && b.error === 'rate_limited' && b.limit_neurons === 2000 && calls === 0,
    'status=' + r.status + ' error=' + b.error + ' calls=' + calls);
}

// 4. one address cannot exceed its request count
__test_reset();
{
  let last;
  for (let i = 0; i < 401; i++) {
    last = await worker.fetch(post('/translate', { source: 'en', target: 'fr', strings: ['Archive project'] }, '10.0.0.3'), ENV(false));
  }
  const b = await last.json();
  ok('the 401st request from one address is 429 rate_limited on requests',
    last.status === 429 && b.error === 'rate_limited' && b.limit_requests === 400, 'status=' + last.status + ' body=' + JSON.stringify(b));
}

// 5. the day's ceiling refuses with its own code, and before the IP cap is what stops it
__test_reset();
{
  const strings = Array.from({ length: 25 }, (_, i) => 'Label ' + i);
  let last, statuses = [];
  for (let i = 0; i < 9; i++) {
    last = await worker.fetch(post('/translate-instruct', { source: 'en', target: 'fr', strings }, '10.0.1.' + i), ENV(false));
    statuses.push(last.status);
  }
  const b = await last.json();
  ok('the day cap trips on the 9th 500-neuron request and says so with its own code',
    last.status === 429 && b.error === 'daily_cap_reached' && b.cap_neurons === 4000,
    'statuses=' + statuses.join(',') + ' body=' + JSON.stringify(b));
}

// 6. an ordinary request still goes through
__test_reset();
{
  const r = await worker.fetch(post('/translate', { source: 'en', target: 'fr', strings: ['Archive project'] }, '10.0.0.9'), ENV(false));
  const b = await r.json();
  ok('an ordinary request still translates',
    r.status === 200 && b.translated === 1 && b.results[0].out === "Projet d'archivage", JSON.stringify(b).slice(0, 200));
}

console.log(bad ? 'FAIL: ' + bad + ' case(s)' : 'PASS: the route is bounded, the refusals say which ceiling they hit, and an ordinary request still works');
process.exit(bad ? 1 : 0);
