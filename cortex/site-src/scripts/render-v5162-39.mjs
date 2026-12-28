// Render the five phone tabs and the desktop, from the real page and a stubbed API.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import * as plan from '../public/plan-surface.js';

const root = new URL('../public/', import.meta.url).pathname.replace(/\/$/, '');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/auditor-portal' || p === '/') p = '/auditor-portal.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(8797, r));

const NOW = Date.parse('2026-12-28T12:00:00Z');
const DAY = 86400000;
const uid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const approvals = [
  { id: uid(1), organizationName: 'Nur Health', reportLabel: 'Q4 access review', approvedCount: 0, requiredApprovals: 2, status: 'todo', createdAt: NOW - 18 * DAY, expiresAt: NOW + 1 * DAY, lastVoteAt: null },
  { id: uid(2), organizationName: 'DATUM', reportLabel: 'Payroll change', approvedCount: 1, requiredApprovals: 3, status: 'in_progress', createdAt: NOW - 12 * DAY, expiresAt: NOW + 4 * DAY, lastVoteAt: NOW - 2 * DAY },
  { id: uid(3), organizationName: 'Cedar Labs', reportLabel: 'Vendor onboarding', approvedCount: 2, requiredApprovals: 2, status: 'in_progress', createdAt: NOW - 9 * DAY, expiresAt: NOW + 9 * DAY, lastVoteAt: NOW - 3 * DAY },
  { id: uid(4), organizationName: 'Nur Health', reportLabel: 'Incident review', approvedCount: 0, requiredApprovals: 3, status: 'todo', createdAt: NOW - 6 * DAY, expiresAt: NOW + 2 * DAY, lastVoteAt: null },
  { id: uid(5), organizationName: 'DATUM', reportLabel: 'Budget reforecast', approvedCount: 1, requiredApprovals: 2, status: 'in_progress', createdAt: NOW - 4 * DAY, expiresAt: NOW + 16 * DAY, lastVoteAt: NOW - 1 * DAY },
];
const decisionDays = [2, 3, 5, 6, 9, 11, 13, 16, 19, 22, 25, 27, 30, 33, 36, 40, 44, 47, 50, 54];
const decisions = decisionDays.map((d, i) => ({
  id: uid(100 + i),
  recordedAt: NOW - d * DAY,
  state: 'recorded',
  subject: { kind: 'approval', id: uid((i % 5) + 1), title: 'Report ' + (i + 1) },
  outcome: 'pending_manual_action',
  executed: false,
}));
const built = plan.buildPlanFrom({ title: 'Clear the approval backlog', objective: 'Decide every open report before its expiry', horizonDays: 28, targetTasks: 12, phases: 3 }, approvals, decisions, NOW);
const plans = built.ok ? [plan.planRecord({ ...built.plan, planId: uid(900), revision: 1 }, 'active')] : [];

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const out = '/downloads/cortex-5162-39';
fs.mkdirSync(out, { recursive: true });

async function open(width, height) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 2 });
  await page.evaluateOnNewDocument(({ approvals, decisions, plans }) => {
    window.fetch = async (url) => {
      const u = String(url);
      const json = (b) => ({ ok: true, status: 200, json: async () => b });
      if (u.includes('/auth/session')) return json({ accessToken: 'tok', auditor: { email: 'auditor@nurhealth.test' }, expiresAt: Date.now() + 3600000 });
      if (u.includes('/auditor/approvals')) return json({ approvals });
      if (u.includes('/auditor/decisions')) return json({ decisions });
      if (u.includes('/auditor/plans')) return json({ plans });
      if (u.includes('/auditor/notifications')) return json({ notifications: [] });
      return json({});
    };
    window.WebSocket = class { constructor() {} addEventListener() {} close() {} };
  }, { approvals, decisions, plans });
  await page.goto('http://127.0.0.1:8797/auditor-portal', { waitUntil: 'networkidle0' });
  await page.evaluate(() => { document.getElementById('api').value = 'https://api.example.test'; document.getElementById('email').value = 'auditor@nurhealth.test'; document.getElementById('password').value = 'x'; });
  await page.click('#login');
  await page.waitForFunction(() => {
    const bar = document.getElementById('panelTabs');
    const desktop = window.matchMedia('(min-width:901px)').matches;
    return bar.classList.contains('hide') === desktop && document.querySelectorAll('#approvalQueue article').length > 0;
  }, { timeout: 20000 });
  await new Promise((r) => setTimeout(r, 350));
  return page;
}

const PANES = [['approvalPanel', 'queue'], ['decisionPanel', 'decisions'], ['riskPanel', 'risk'], ['planPanel', 'plan'], ['perfPanel', 'performance']];
const page = await open(390, 844);
const frames = {};
for (const [id, name] of PANES) {
  await page.click(`#panelTabs button[data-panel="${id}"]`);
  await new Promise((r) => setTimeout(r, 200));
  frames[name] = await page.evaluate(() => ({
    paneTop: Math.round(document.getElementById(document.querySelector('#panelTabs button[aria-selected="true"]').dataset.panel).getBoundingClientRect().top + window.scrollY),
    docHeight: document.documentElement.scrollHeight,
  }));
  await page.screenshot({ path: `${out}/phone-390-${name}.png` });
}
await page.close();
const desk = await open(1280, 900);
await desk.screenshot({ path: `${out}/desktop-1280.png`, fullPage: false });
await desk.close();
await browser.close();
server.close();
console.log(JSON.stringify(frames, null, 1));
