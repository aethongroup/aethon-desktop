// Render the operations centre: a phone frame with data, a phone frame where the panels refuse, and the desktop.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import * as plan from '../public/plan-surface.js';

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
await new Promise((r) => server.listen(8791, r));

const NOW = Date.parse('2026-12-28T12:00:00Z');
const DAY = 86400000;
const uid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const approvals = [
  { id: uid(1), organizationName: 'Nur Health', reportLabel: 'Q4 access review', approvedCount: 0, requiredApprovals: 2, status: 'todo', createdAt: NOW - 18 * DAY, expiresAt: NOW + 1 * DAY, lastVoteAt: null },
  { id: uid(2), organizationName: 'DATUM', reportLabel: 'Payroll change', approvedCount: 1, requiredApprovals: 3, status: 'in_progress', createdAt: NOW - 12 * DAY, expiresAt: NOW + 4 * DAY, lastVoteAt: NOW - 2 * DAY },
  { id: uid(3), organizationName: 'Nur Health', reportLabel: 'Incident review', approvedCount: 0, requiredApprovals: 3, status: 'todo', createdAt: NOW - 6 * DAY, expiresAt: NOW + 2 * DAY, lastVoteAt: null },
  { id: uid(4), organizationName: 'Cedar Labs', reportLabel: 'Vendor onboarding', approvedCount: 2, requiredApprovals: 2, status: 'in_progress', createdAt: NOW - 4 * DAY, expiresAt: NOW + 12 * DAY, lastVoteAt: NOW - 1 * DAY },
];
const decisions = [2, 3, 5, 6, 9, 11, 13, 16, 19, 22, 25, 27, 30, 33, 36, 40, 44, 47, 50, 54].map((d, i) => ({
  id: uid(100 + i), recordedAt: NOW - d * DAY, state: 'recorded',
  subject: { kind: 'approval', id: uid((i % 4) + 1), title: 'Report ' + (i + 1) },
  outcome: 'pending_manual_action', executed: false,
}));
const built = plan.buildPlanFrom({ title: 'Clear the approval backlog', objective: 'Decide every open report before its expiry', horizonDays: 28, targetTasks: 12, phases: 3 }, approvals, decisions, NOW);
const plans = built.ok ? [plan.planRecord({ ...built.plan, planId: uid(900), revision: 1 }, 'active')] : [];

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const out = '/downloads/cortex-5162-41';
fs.mkdirSync(out, { recursive: true });

async function open(width, height, feed) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 2 });
  await page.evaluateOnNewDocument(({ feed }) => {
    window.fetch = async (url) => {
      const u = String(url);
      const json = (b) => ({ ok: true, status: 200, json: async () => b });
      if (u.includes('/auth/session')) return json({ accessToken: 'tok', auditor: { email: 'auditor@nurhealth.test' }, expiresAt: Date.now() + 3600000 });
      if (u.includes('/auditor/approvals')) return json({ approvals: feed.approvals });
      if (u.includes('/auditor/decisions')) return json({ decisions: feed.decisions });
      if (u.includes('/auditor/plans')) return json({ plans: feed.plans });
      if (u.includes('/auditor/notifications')) return json({ notifications: [] });
      return json({});
    };
    window.WebSocket = class { constructor() {} addEventListener() {} close() {} };
  }, { feed });
  await page.goto('http://127.0.0.1:8791/auditor-portal', { waitUntil: 'networkidle0' });
  await page.evaluate(() => { document.getElementById('api').value = 'https://api.example.test'; document.getElementById('email').value = 'auditor@nurhealth.test'; document.getElementById('password').value = 'x'; });
  await page.click('#login');
  await page.waitForFunction(() => document.querySelectorAll('#opsList button.oprow').length > 0, { timeout: 20000 });
  await new Promise((r) => setTimeout(r, 350));
  return page;
}

const busy = { approvals, decisions, plans };
const quiet = { approvals: [approvals[3]], decisions: [], plans: [] };

const phone = await open(390, 844, busy);
await phone.screenshot({ path: `${out}/phone-390-overview.png` });
for (const [tab, name] of [['riskPanel', 'risk'], ['perfPanel', 'trends']]) {
  await phone.click(`#panelTabs button[data-panel="${tab}"]`);
  await new Promise((r) => setTimeout(r, 250));
  await phone.screenshot({ path: `${out}/phone-390-${name}.png` });
}
await phone.close();

/* the 360 frame shows what a person sees on a first visit: the stored tab cleared, so the bar is at rest */
const narrowPage = await browser.newPage();
await narrowPage.goto('http://127.0.0.1:8791/auditor-portal', { waitUntil: 'domcontentloaded' });
await narrowPage.evaluate(() => { try { localStorage.removeItem('cortex.auditor.pane'); } catch (e) {} });
await narrowPage.close();
const narrow = await open(360, 844, busy);
await narrow.screenshot({ path: `${out}/phone-360-overview.png` });
await narrow.close();

const phoneQuiet = await open(390, 844, quiet);
await phoneQuiet.screenshot({ path: `${out}/phone-390-overview-refusals.png` });
await phoneQuiet.close();

const desk = await open(1280, 900, busy);
await desk.screenshot({ path: `${out}/desktop-1280-overview.png` });
await desk.close();

async function page_rows(page) {
  return page.evaluate(() => ({
    rows: [...document.querySelectorAll('#opsList button.oprow')].map((b) => [b.querySelector('.opname').textContent, b.querySelector('.optext').textContent]),
    top: Math.round(document.getElementById('opsPanel').getBoundingClientRect().top + window.scrollY),
  }));
}

await browser.close();
server.close();
console.log(JSON.stringify(frames, null, 1));
