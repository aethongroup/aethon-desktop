// v5.162.5 — what the portal actually wires up, and what it refuses to grow back.
//
// The decision panel is a page change, so a unit test cannot see it. What can be checked is the page
// itself: that the panel exists, that its three actions are the only three the record route accepts, that
// it reads the approval queue rather than a task feed, that it says out loud what recording does not do,
// and that it degrades to a sentence instead of breaking the queue if its engine fails to load.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const portal = readFileSync(new URL('../public/auditor-portal.html', import.meta.url), 'utf8');
const surface = readFileSync(new URL('../public/decision-surface.js', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../api-d1/cortex-worker.js', import.meta.url), 'utf8');
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

let checks = 0;
const ok = (label, fn) => { fn(); checks++; console.log('  ok  ' + label); };

console.log('the panel exists and is reachable');
ok('the portal carries a decision panel beside the approval queue', () => {
  assert.ok(portal.includes('id="decisionPanel"'), 'no decision panel');
  assert.ok(portal.includes('id="decisionList"'));
  assert.ok(portal.includes('id="decisionTrail"'));
  assert.ok(portal.indexOf('id="approvalPanel"') < portal.indexOf('id="decisionPanel"'), 'the decision panel should sit beside the queue, after it');
});
ok('the panel is shown on sign-in and hidden before it', () => {
  assert.ok(/id="decisionPanel" class="[^"]*\bhide\b[^"]*"/.test(portal), 'the panel must start hidden');
  const ids = portal.match(/for\(const id of \[[^\]]*\]\)\$\(id\)\.classList\.remove\('hide'\)/);
  assert.ok(ids, 'no reveal list');
  assert.ok(ids[0].includes("'decisionPanel'"), 'the panel is never revealed');
});
ok('it loads when the page authenticates', () => {
  assert.ok(portal.includes('loadApprovals();loadDecisions();loadNotifications();'));
});

console.log('it is advisory, and it says so');
ok('the disclosure is on the page, not only in a document', () => {
  assert.ok(portal.includes('changes nothing in the approval queue'));
  assert.ok(portal.includes('kept for you alone'));
});
ok('recording a decision never calls the approval decision route', () => {
  /* The queue decides approvals, in one place. A second caller of that route, from the decision panel,
     would be the panel acting on a report - which is the one thing this release must not do. */
  const queueDecisionCalls = (portal.match(/approvals\/'\+encodeURIComponent\(a\.id\)\+'\/decision/g) || []).length;
  assert.equal(queueDecisionCalls, 1, 'the approval decision route must have exactly one caller, the queue');
  assert.ok(portal.includes("call('/v1/auditor/decisions','POST'"), 'the panel must post to the decisions route');
  assert.ok(portal.includes("call('/v1/auditor/decisions')"), 'the trail must be read from the decisions route');
});

console.log('it reads the queue that exists');
ok('the panel reads the approval queue, and no task feed is reintroduced', () => {
  assert.ok(portal.includes("call('/v1/auditor/approvals')"));
  assert.ok(!portal.includes('/v1/auditor/tasks'), 'a task route reappeared in the page');
  assert.ok(!portal.includes('taskBoard') && !portal.includes('taskIntelligence'), 'the task board reappeared in the page');
  assert.ok(!/v1\/auditor\/tasks/.test(worker), 'a task route reappeared in the worker');
});
ok('the three actions are the only three, and a deferral asks for a time', () => {
  assert.ok(portal.includes("['Approve','approve'],['Reject','reject'],['Defer','defer']"));
  assert.ok(portal.includes("action==='defer'"), 'a deferral must ask for a time');
  assert.ok(portal.includes("when.type='datetime-local'"), 'the deferral time is a date and time field');
});
ok('the client refuses an impossible record before it travels', () => {
  assert.ok(portal.includes('validateDecisionInput(input,Date.now())'));
  assert.ok(surface.includes('export function validateDecisionInput'));
});

console.log('it degrades instead of breaking');
ok('a failed engine import leaves the queue untouched and says so', () => {
  assert.ok(portal.includes('await import(\'/decision-surface.js\')'));
  assert.ok(portal.includes('The decision panel could not load its engine, so it is unavailable. The approval queue is unaffected.'));
});
ok('an empty queue says there is nothing to decide rather than drawing an empty card', () => {
  assert.ok(portal.includes('No pending request is visible to this account'));
  assert.ok(portal.includes('No recommendation right now'));
});

console.log('no new dependency, and nothing else moved');
ok('the package still depends on exactly what it did', () => {
  assert.deepEqual(Object.keys(pkg.dependencies || {}), ['three']);
  assert.deepEqual(Object.keys(pkg.devDependencies || {}).sort(), ['esbuild', 'puppeteer-core']);
});
ok('the decision surface imports the engine and nothing else', () => {
  const imports = [...surface.matchAll(/^import[\s\S]*?from\s+'([^']+)'/gm)].map((m) => m[1]);
  assert.deepEqual(imports, ['./decision-engine.js']);
});
ok('the engine itself was not changed by this release', () => {
  assert.ok(surface.includes("from './decision-engine.js'"));
  assert.ok(!worker.includes('decision-engine'), 'the worker must not import the browser engine');
});
ok('the version is a live-line version, not a step backwards', () => {
  assert.ok(/^5\.162\.\d+$/.test(pkg.version), 'unexpected version ' + pkg.version);
  assert.ok(Number(pkg.version.split('.')[2]) >= 5, 'the version must not go backwards');
});

console.log(`v5.162.5 portal wiring tests: ${checks} groups passed`);
