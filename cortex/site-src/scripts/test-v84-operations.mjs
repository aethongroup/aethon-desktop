// v5.84 — the operations centre composes the four panels and invents nothing.
//
// The rule this test exists for: if the centre shows a number, it is a number one of the four panels already
// shows, in that panel's own words, with that panel's own limits. So almost every assertion here is an
// equality between a row and the panel that owns it, computed from the same fixture. A new aggregate, a
// weighted score or a colour that implies a verdict has nothing to be equal to, and fails.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

import { operationsView, queueSummary } from '../public/operations-surface.js';
import { operationsCentre, OPERATIONS_ENGINE_VERSION } from '../public/operations-engine.js';
import { decisionSurface } from '../public/decision-surface.js';
import { riskSurface } from '../public/risk-surface.js';
import { planView, currentPlan, buildPlanFrom, planRecord } from '../public/plan-surface.js';
import { performanceView } from '../public/performance-surface.js';

const NOW = Date.parse('2026-12-28T12:00:00Z');
const DAY = 86400000;
const uid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');

const busyApprovals = [
  { id: uid(1), organizationName: 'Nur Health', reportLabel: 'Q4 access review', approvedCount: 0, requiredApprovals: 2, status: 'todo', createdAt: NOW - 18 * DAY, expiresAt: NOW + 1 * DAY, lastVoteAt: null },
  { id: uid(2), organizationName: 'DATUM', reportLabel: 'Payroll change', approvedCount: 1, requiredApprovals: 3, status: 'in_progress', createdAt: NOW - 12 * DAY, expiresAt: NOW + 4 * DAY, lastVoteAt: NOW - 2 * DAY },
  { id: uid(3), organizationName: 'Nur Health', reportLabel: 'Incident review', approvedCount: 0, requiredApprovals: 3, status: 'todo', createdAt: NOW - 6 * DAY, expiresAt: NOW + 2 * DAY, lastVoteAt: null },
];
const busyDecisions = [2, 3, 5, 6, 9, 11, 13, 16, 19, 22, 25, 27, 30, 33, 36, 40, 44, 47, 50, 54].map((d, i) => ({
  id: uid(100 + i), recordedAt: NOW - d * DAY, state: 'recorded',
  subject: { kind: 'approval', id: uid((i % 3) + 1), title: 'Report ' + (i + 1) },
  outcome: 'pending_manual_action', executed: false,
}));
const built = buildPlanFrom({ title: 'Clear the backlog', objective: 'Decide every open report before its expiry', horizonDays: 28, targetTasks: 12, phases: 3 }, busyApprovals, busyDecisions, NOW);
const busyPlans = built.ok ? [planRecord({ ...built.plan, planId: uid(900), revision: 1 }, 'active')] : [];

const quietApprovals = [{ id: uid(7), organizationName: 'Cedar Labs', reportLabel: 'Vendor onboarding', approvedCount: 1, requiredApprovals: 2, status: 'in_progress', createdAt: NOW - 2 * DAY, expiresAt: NOW + 30 * DAY, lastVoteAt: NOW - 1 * DAY }];
const quietDecisions = [];
const quietPlans = [];

let checks = 0;
const ok = (label, fn) => { fn(); checks++; console.log('  ok  ' + label); };
const row = (view, id) => view.rows.find((r) => r.id === id);

console.log('the centre quotes the panels, it does not summarise them');
const busy = operationsView(busyApprovals, busyDecisions, busyPlans, NOW);

ok('the risk row is the risk panel headline, character for character', () => {
  const own = riskSurface(busyApprovals, busyDecisions, NOW);
  assert.equal(row(busy, 'risk').text, own.headline);
  assert.equal(row(busy, 'risk').value, own.counts.requests);
});
ok('the plan row is the plan panel headline, character for character', () => {
  const own = planView(currentPlan(busyPlans), busyApprovals, busyDecisions, NOW);
  assert.equal(row(busy, 'plan').text, own.headline);
  assert.equal(row(busy, 'plan').value, own.report.actual);
});
ok('the trends row is the trends panel headline, character for character', () => {
  const own = performanceView(busyApprovals, busyDecisions, NOW);
  assert.equal(row(busy, 'trends').text, own.headline);
  assert.equal(row(busy, 'trends').value, own.current.count);
});
ok('the decisions row is the decision panel top recommendation and its own score', () => {
  const own = decisionSurface(busyApprovals, NOW);
  assert.ok(own.decisions.length, 'the fixture should produce a recommendation');
  assert.equal(row(busy, 'decisions').value, own.decisions[0].priority.score);
  assert.ok(row(busy, 'decisions').text.includes(own.decisions[0].title), 'the top recommendation is not named');
});
ok('the queue row is the queue panel own line, from the one function both use', () => {
  assert.equal(row(busy, 'queue').text, queueSummary(busyApprovals));
  assert.equal(row(busy, 'queue').value, busyApprovals.length);
});

console.log('a refusal is quoted, never replaced by a zero');
const quiet = operationsView(quietApprovals, quietDecisions, quietPlans, NOW);
ok('an unwritten plan is quoted as the plan panel says it', () => {
  assert.equal(row(quiet, 'plan').text, planView(currentPlan(quietPlans), quietApprovals, quietDecisions, NOW).headline);
  assert.equal(row(quiet, 'plan').text, 'No plan has been written yet.');
  assert.equal(row(quiet, 'plan').value, null);
});
ok('a period with too few decisions is quoted as the trends panel refuses it', () => {
  assert.equal(row(quiet, 'trends').text, performanceView(quietApprovals, quietDecisions, NOW).headline);
  assert.equal(row(quiet, 'trends').text, 'Not enough recorded decisions to compare.');
  assert.equal(row(quiet, 'trends').value, null);
});
ok('a queue with no recommendation says what the decision panel says', () => {
  const own = decisionSurface(quietApprovals, NOW);
  if (!own.decisions.length) {
    assert.ok(/^No recommendation right now|^No pending request is visible/.test(row(quiet, 'decisions').text), row(quiet, 'decisions').text);
    assert.equal(row(quiet, 'decisions').value, null);
  }
});

console.log('nothing here is computed');
ok('every number in the centre is a number one of the four panels already had', () => {
  const own = {
    risk: riskSurface(busyApprovals, busyDecisions, NOW),
    plan: planView(currentPlan(busyPlans), busyApprovals, busyDecisions, NOW),
    trends: performanceView(busyApprovals, busyDecisions, NOW),
    decisions: decisionSurface(busyApprovals, NOW),
  };
  const allowed = new Set([own.risk.counts.requests, own.plan.report.actual, own.trends.current.count, own.decisions.decisions[0].priority.score, busyApprovals.length]);
  for (const r of busy.rows) if (r.value !== null) assert.ok(allowed.has(r.value), 'the ' + r.id + ' row carries ' + r.value + ', which no panel prints');
});
ok('there is one row per panel, and each row opens that panel', () => {
  assert.deepEqual(busy.rows.map((r) => r.id), ['queue', 'decisions', 'risk', 'plan', 'trends']);
  assert.deepEqual(busy.rows.map((r) => r.target), ['approvalPanel', 'decisionPanel', 'riskPanel', 'planPanel', 'perfPanel']);
  for (const r of busy.rows) assert.ok(r.panel && r.panel.length < 12, 'a row needs a short label: ' + r.panel);
});
ok('the engine and the surface reach nothing outside the page', () => {
  for (const f of ['operations-engine.js', 'operations-surface.js']) {
    const src = fs.readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
    for (const re of [/\bfetch\s*\(/, /XMLHttpRequest/, /localStorage/, /document\./, /WebSocket/]) assert.ok(!re.test(src), f + ' must stay inert');
  }
  const engine = fs.readFileSync(new URL('../public/operations-engine.js', import.meta.url), 'utf8');
  const imports = [...engine.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(imports, ['./decision-surface.js', './performance-surface.js', './plan-surface.js', './plural.js', './risk-surface.js'].sort(), 'the engine imports the four panels and the plural rule, nothing else');
  assert.equal(OPERATIONS_ENGINE_VERSION, '1.0.0');
});
ok('the same feeds give the same centre twice', () => {
  const a = JSON.stringify(operationsCentre(busyApprovals, busyDecisions, busyPlans, NOW));
  const b = JSON.stringify(operationsCentre(busyApprovals, busyDecisions, busyPlans, NOW));
  assert.equal(a, b);
});

console.log('the page: the overview is the first tab, and it opens the panels');
const root = new URL('../public/', import.meta.url).pathname.replace(/\/$/, '');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/auditor-portal' || p === '/') p = '/auditor-portal.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(8795, r));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let seen;
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844 });
  await page.evaluateOnNewDocument(({ approvals, decisions, plans }) => {
    window.fetch = async (url) => {
      const u = String(url);
      const json = (b) => ({ ok: true, status: 200, json: async () => b });
      if (u.includes('/auth/session')) return json({ accessToken: 'tok', auditor: { email: 'a@b.test' }, expiresAt: Date.now() + 3600000 });
      if (u.includes('/auditor/approvals')) return json({ approvals });
      if (u.includes('/auditor/decisions')) return json({ decisions });
      if (u.includes('/auditor/plans')) return json({ plans });
      if (u.includes('/auditor/notifications')) return json({ notifications: [] });
      return json({});
    };
    window.WebSocket = class { constructor() {} addEventListener() {} close() {} };
  }, { approvals: busyApprovals, decisions: busyDecisions, plans: busyPlans });
  await page.goto('http://127.0.0.1:8795/auditor-portal', { waitUntil: 'networkidle0' });
  await page.evaluate(() => { document.getElementById('api').value = 'https://api.example.test'; document.getElementById('email').value = 'a@b.test'; document.getElementById('password').value = 'x'; });
  await page.click('#login');
  await page.waitForFunction(() => document.querySelectorAll('#opsList button.oprow').length > 0, { timeout: 20000 });
  seen = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#opsList button.oprow')];
    return {
      tabs: [...document.querySelectorAll('#panelTabs button')].map((b) => [b.textContent, b.dataset.panel, b.getAttribute('aria-selected')]),
      names: rows.map((r) => r.querySelector('.opname').textContent),
      texts: rows.map((r) => r.querySelector('.optext').textContent),
      queueLine: document.getElementById('queueSummary').textContent,
      opsVisible: getComputedStyle(document.getElementById('opsPanel')).display !== 'none',
      opsTop: Math.round(document.getElementById('opsPanel').getBoundingClientRect().top + window.scrollY),
    };
  });
  await page.click('#opsList button.oprow:nth-child(3)');
  await new Promise((r) => setTimeout(r, 120));
  seen.afterRiskClick = await page.evaluate(() => ({
    selected: document.querySelector('#panelTabs button[aria-selected="true"]')?.dataset.panel || null,
    riskTop: Math.round(document.getElementById('riskPanel').getBoundingClientRect().top + window.scrollY),
  }));
  await page.close();
} finally {
  await browser.close();
  server.close();
}

ok('the overview is the first tab and the first panel, and it is open on sign-in', () => {
  assert.deepEqual(seen.tabs.map((t) => t[1]), ['opsPanel', 'approvalPanel', 'decisionPanel', 'riskPanel', 'planPanel', 'perfPanel']);
  assert.equal(seen.tabs[0][0], 'Overview');
  assert.equal(seen.tabs[0][2], 'true');
  assert.equal(seen.opsVisible, true);
  assert.ok(seen.opsTop < 844, 'the overview starts at ' + seen.opsTop);
});
ok('it draws one row per panel, in the panels own order and words', () => {
  assert.deepEqual(seen.names, ['Queue', 'Decide', 'Risk', 'Plan', 'Trends']);
  assert.equal(seen.texts[2], riskSurface(busyApprovals, busyDecisions, NOW).headline);
  assert.equal(seen.texts[4], performanceView(busyApprovals, busyDecisions, NOW).headline);
});
ok('the queue panel and the overview print the same queue line', () => {
  assert.equal(seen.queueLine, seen.texts[0]);
  assert.equal(seen.queueLine, queueSummary(busyApprovals));
});
ok('a row opens its panel', () => {
  assert.equal(seen.afterRiskClick.selected, 'riskPanel');
  assert.ok(seen.afterRiskClick.riskTop < 844, 'the risk panel starts at ' + seen.afterRiskClick.riskTop);
});

console.log(`v5.84 operations centre tests: ${checks} groups passed`);
