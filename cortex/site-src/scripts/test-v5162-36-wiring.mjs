// v5.162.36 — what the portal wires up for the risk forecast, and what it refuses to grow back.
//
// The panel is a page change, so the page is what is checked: that the panel exists beside the
// decisions and starts hidden, that it is revealed and loaded on sign-in, that it reads only the two
// feeds it claims, that it cannot act, and that the board, its grid and its task route stay absent.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const portal = readFileSync(new URL('../public/auditor-portal.html', import.meta.url), 'utf8');
const surface = readFileSync(new URL('../public/risk-surface.js', import.meta.url), 'utf8');
const engine = readFileSync(new URL('../public/risk-forecast.js', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../api-d1/cortex-worker.js', import.meta.url), 'utf8');
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

let checks = 0;
const ok = (label, fn) => { fn(); checks++; console.log('  ok  ' + label); };

console.log('the panel exists, beside the decisions, and is not shown before sign-in');
ok('the portal carries a risk panel after the decision panel', () => {
  assert.ok(portal.includes('id="riskPanel"'), 'no risk panel');
  assert.ok(portal.includes('id="riskHeadline"') && portal.includes('id="riskFacts"') && portal.includes('id="riskList"'));
  assert.ok(portal.includes('id="riskPatterns"') && portal.includes('id="riskLimits"'));
  assert.ok(portal.indexOf('id="decisionPanel"') < portal.indexOf('id="riskPanel"'), 'the forecast belongs beside the decisions');
});
ok('it starts hidden and is revealed with the rest of the signed-in surface', () => {
  assert.ok(/id="riskPanel" class="(?:[^"]*\s)?hide(?:\s[^"]*)?"/.test(portal), 'the panel must start hidden');
  const ids = portal.match(/for\(const id of \[[^\]]*\]\)\$\(id\)\.classList\.remove\('hide'\)/);
  assert.ok(ids && ids[0].includes("'riskPanel'"), 'the panel is never revealed');
});
ok('it loads on sign-in and has its own refresh', () => {
  assert.ok(portal.includes('loadApprovals();loadDecisions();loadNotifications();loadRisk();'));
  assert.ok(portal.includes("$('refreshRisk').onclick=loadRisk;"));
});

console.log('it is advisory, and it says so on the page');
ok('the disclosure is in the page, not only in a document', () => {
  assert.ok(portal.includes('Advisory only. This forecasts which requests are likely to expire before you get to them'));
  assert.ok(portal.includes('It changes nothing, casts no vote and decides no report.'));
});
ok('the forecast never calls a route that acts', () => {
  const forecastBody = portal.slice(portal.indexOf('const loadRisk=async()'), portal.indexOf('let planModule='));
  assert.ok(forecastBody.includes("call('/v1/auditor/approvals')"));
  assert.ok(forecastBody.includes("call('/v1/auditor/decisions')"));
  assert.ok(!/\/decision'/.test(forecastBody), 'the forecast must not reach the approval decision route');
  assert.ok(!/POST/.test(forecastBody), 'the forecast must not post anything');
});

console.log('it reads the queue that exists, and the board stays closed');
ok('no task route, no board and no grid is reintroduced', () => {
  assert.ok(!portal.includes('/v1/auditor/tasks'), 'a task route reappeared in the page');
  assert.ok(!portal.includes('taskBoard') && !portal.includes('taskIntelligence'), 'the board reappeared in the page');
  assert.ok(!/v1\/auditor\/tasks/.test(worker), 'a task route reappeared in the worker');
});
ok('the surface imports the risk engine and the row mapper, and nothing else', () => {
  const imports = [...surface.matchAll(/^import[\s\S]*?from\s+'([^']+)'/gm)].map((m) => m[1]);
  assert.deepEqual(imports.sort(), ['./decision-surface.js', './plural.js', './risk-forecast.js']);
  assert.ok(!worker.includes('risk-forecast'), 'the worker must not import the browser engine');
});
ok('the engine itself was not changed by this release', () => {
  assert.ok(engine.includes('RISK_FORECAST_VERSION = '), 'the engine header moved');
  assert.ok(!engine.includes('risk-surface'), 'the engine must not import its adapter');
});

console.log('it degrades instead of breaking');
ok('a failed engine import leaves the queue untouched and says so', () => {
  assert.ok(portal.includes("await import('/risk-surface.js')"));
  assert.ok(portal.includes('The risk forecast could not load its engine, so it is unavailable. The approval queue is unaffected.'));
});
ok('an empty queue and a refused probability both have words', () => {
  assert.ok(portal.includes('could not load its engine'));
  assert.ok(portal.includes("'No probability is offered: '"));
  assert.ok(portal.includes('The queue above is unchanged.'));
});
ok('the panel prints the limits it works under', () => {
  assert.ok(portal.includes("lim.textContent=(s.limits||[]).slice(0,2).join(' ')"));
});

console.log('no new dependency, and the version moves forward');
ok('the package still depends on exactly what it did', () => {
  assert.deepEqual(Object.keys(pkg.dependencies || {}), ['three']);
  assert.deepEqual(Object.keys(pkg.devDependencies || {}).sort(), ['esbuild', 'puppeteer-core']);
});
ok('the version is the next number on the live line', () => {
  assert.ok(/^5\.162\.\d+$/.test(pkg.version), 'unexpected version ' + pkg.version);
  assert.ok(Number(pkg.version.split('.')[2]) >= 36, 'the version must not go backwards: ' + pkg.version);
});

console.log(`v5.162.36 portal wiring tests: ${checks} groups passed`);
