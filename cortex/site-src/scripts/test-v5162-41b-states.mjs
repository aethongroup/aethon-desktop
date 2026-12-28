// The two states a stranger judges the portal by: signed out, and signed in with the settings sheet open.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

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
await new Promise((r) => server.listen(8793, r));

const NOW = Date.now();
const uid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const approvals = [{ id: uid(1), organizationName: 'Nur Health', reportLabel: 'Q4 access review', approvedCount: 0, requiredApprovals: 2, status: 'todo', createdAt: NOW - 18 * 86400000, expiresAt: NOW + 86400000, lastVoteAt: null }];

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });

async function open(width, height) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(({ approvals }) => {
    window.fetch = async (url) => {
      const u = String(url);
      const json = (b) => ({ ok: true, status: 200, json: async () => b });
      if (u.includes('/auth/session')) return json({ accessToken: 'tok', auditor: { email: 'auditor@nurhealth.test' }, expiresAt: Date.now() + 3600000 });
      if (u.includes('/auditor/approvals')) return json({ approvals });
      if (u.includes('/auditor/decisions')) return json({ decisions: [] });
      if (u.includes('/auditor/plans')) return json({ plans: [] });
      if (u.includes('/auditor/mfa/status')) return json({ enabled: true, remainingRecoveryCodes: 7 });
      if (u.includes('/auditor/notifications')) return json({ notifications: [] });
      return json({});
    };
    window.WebSocket = class { constructor() {} addEventListener() {} close() {} };
  }, { approvals });
  await page.goto('http://127.0.0.1:8793/auditor-portal', { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 200));
  return page;
}

let checks = 0;
const ok = (name, fn) => { fn(); checks += 1; console.log('  ok  ' + name); };

const out = await open(390, 844);
const outText = await out.evaluate(() => document.body.innerText);
const pillVisible = await out.evaluate(() => {
  const b = document.getElementById('settingsBtn');
  const r = b.getBoundingClientRect();
  return getComputedStyle(b).display !== 'none' && r.width > 0;
});
ok('the signed-out screen does not claim a session in the header', () => {
  assert.ok(!/\bSigned in\b/.test(outText), 'the page must not say "Signed in" with no session:\n' + outText.slice(0, 400));
  assert.equal(pillVisible, false, 'the profile pill must be absent when nobody is signed in');
});
ok('the signed-out screen says there is no session and offers the form', () => {
  assert.ok(/No active session\./.test(outText), 'the page must say there is no session');
  assert.ok(/Sign in/.test(outText), 'the sign-in form must be there');
});
await out.close();

const inn = await open(390, 844);
await inn.evaluate(() => { document.getElementById('api').value = 'https://api.example.test'; document.getElementById('email').value = 'auditor@nurhealth.test'; document.getElementById('password').value = 'x'; });
await inn.click('#login');
await inn.waitForFunction(() => document.querySelectorAll('#opsList button.oprow').length > 0, { timeout: 20000 });
await new Promise((r) => setTimeout(r, 300));
const inText = await inn.evaluate(() => document.body.innerText);
ok('the signed-in screen does not say there is no session', () => {
  assert.ok(!/No active session\./.test(inText), 'the page must not say "No active session" once signed in:\n' + inText.slice(0, 400));
});
ok('the signed-in screen names the account in the header pill', () => {
  assert.ok(/auditor@nurhealth\.test/.test(inText), 'the pill must carry the signed-in address');
});
await inn.close();

const desk = await open(1280, 900);
await desk.evaluate(() => { document.getElementById('api').value = 'https://api.example.test'; document.getElementById('email').value = 'auditor@nurhealth.test'; document.getElementById('password').value = 'x'; });
await desk.click('#login');
await desk.waitForFunction(() => document.querySelectorAll('#opsList button.oprow').length > 0, { timeout: 20000 });
await desk.evaluate(() => { window.scrollTo(0, 0); document.getElementById('settingsBtn').click(); });
await new Promise((r) => setTimeout(r, 200));
const sheet = await desk.evaluate(() => {
  const s = document.getElementById('settingsSheet');
  const panel = s.closest('main');
  return { sheet: s.getBoundingClientRect().width, panel: panel.getBoundingClientRect().width, display: getComputedStyle(s).display };
});
ok('the settings sheet is as wide as what it holds, not a band across the desktop', () => {
  assert.notEqual(sheet.display, 'none', 'the sheet must be open');
  assert.ok(sheet.sheet <= 600, 'the sheet must not span the page at 1280: ' + sheet.sheet + 'px');
  assert.ok(sheet.sheet < sheet.panel * 0.75, 'the sheet must not be most of the panel: ' + sheet.sheet + ' of ' + sheet.panel);
});
await desk.close();

await browser.close();
server.close();
console.log(`v5.162.41b state tests: ${checks} groups passed`);
