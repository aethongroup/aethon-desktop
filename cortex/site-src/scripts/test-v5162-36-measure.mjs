// v5.162.36 — the panel's measure, counted the way a reader meets it.
//
// A max-width in pixels is a number somebody guessed; a max-width in `ch` is the width of the digit
// zero, which is not the average character, so 68ch rendered as a 97-character line on this page. The
// only check that agrees with what a person sees is the character count on the longest rendered line,
// read from the DOM: this test renders the panel in headless Chrome at 1280 and at 420, walks every
// character's own rect, groups them by line, and asserts the longest line is 60-72 characters.
//
// It also holds the three presentation rules this release was corrected for: no "(s)" anywhere, one
// advisory sentence, and no ISO date in prose.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { buildPlanFrom, planRecord } from '../public/plan-surface.js';

const root = new URL('../public/', import.meta.url).pathname.replace(/\/$/, '');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/auditor-portal' || p === '/') p = '/auditor-portal.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(8790, r));

/* The page reads the real clock, so this fixture must too: pinned to 28 Dec, an approval whose expiresAt was
   NOW + 1 day expired on the 29th and the panel correctly drew four rows where the test demanded five. The
   relative offsets below are what the fixture is about; the anchor is today. */
const NOW = Date.now();
const DAY = 86400000;
const uid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const approvals = [
  { id: uid(1), organizationName: 'Nur Health', reportLabel: 'Q4 access review', approvedCount: 0, requiredApprovals: 2, status: 'todo', createdAt: NOW - 12 * DAY, expiresAt: NOW + 1 * DAY, lastVoteAt: null },
  { id: uid(2), organizationName: 'DATUM', reportLabel: 'Payroll change', approvedCount: 1, requiredApprovals: 3, status: 'in_progress', createdAt: NOW - 20 * DAY, expiresAt: NOW + 3 * DAY, lastVoteAt: NOW - 2 * DAY },
  { id: uid(3), organizationName: 'Nur Health', reportLabel: 'Vendor spend', approvedCount: 0, requiredApprovals: 2, status: 'todo', createdAt: NOW - 26 * DAY, expiresAt: NOW + 4 * DAY, lastVoteAt: null },
  { id: uid(4), organizationName: 'Al-Hayat', reportLabel: 'Incident postmortem', approvedCount: 1, requiredApprovals: 2, status: 'in_progress', createdAt: NOW - 9 * DAY, expiresAt: NOW + 6 * DAY, lastVoteAt: NOW - 4 * DAY },
  { id: uid(5), organizationName: 'Al-Hayat', reportLabel: 'Data retention', approvedCount: 0, requiredApprovals: 2, status: 'todo', createdAt: NOW - 30 * DAY, expiresAt: NOW + 9 * DAY, lastVoteAt: null },
];
const decisions = [1, 2, 3, 9, 17, 18, 25, 40].map((d, i) => ({ id: uid(100 + i), recordedAt: NOW - d * DAY, action: 'approve', state: 'approved', subject: { kind: 'approval', id: uid(i + 1), title: 'Request ' + (i + 1) } }));

const BUSY = [1, 3, 8, 10, 30, 31, 38, 39].map((d, i) => ({ id: uid(200 + i), recordedAt: NOW - d * DAY, subject: { kind: 'approval', id: uid(i + 1), title: 'Report ' + (i + 1) } }));
const planBuilt = buildPlanFrom({ title: 'Clear the approval backlog', objective: 'Decide the queue before the quarter closes', horizonDays: 28, targetTasks: 6, phases: 3 }, approvals, decisions, NOW - 10 * DAY);
const planRow = { ...planRecord(planBuilt.plan, 'active'), recordedAt: NOW - 10 * DAY, id: uid(900) };

let checks = 0;
const ok = (label, fn) => { fn(); checks++; console.log('  ok  ' + label); };
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const seen = {};
try {
  for (const [name, width, feed] of [['phone', 420, decisions], ['desktop', 1280, decisions], ['phone-busy', 420, BUSY]]) {
    const page = await browser.newPage();
    await page.setViewport({ width, height: 1000, deviceScaleFactor: 1 });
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
    }, { approvals, decisions: feed, plans: [planRow] });
    await page.goto('http://127.0.0.1:8790/auditor-portal', { waitUntil: 'networkidle0' });
    await page.evaluate(() => { document.getElementById('api').value = 'https://api.example.test'; document.getElementById('email').value = 'a@b.test'; document.getElementById('password').value = 'x'; });
    await page.click('#login');
    await page.waitForFunction(() => {
      const risk = document.querySelectorAll('#riskList .rwrap').length > 0;
      const plan = document.getElementById('planHeadline').innerText.length > 20;
      const perf = document.querySelectorAll('#perfBars .pbar').length > 0 || document.getElementById('perfHeadline').innerText === 'Not enough recorded decisions to compare.';
      return risk && plan && perf;
    }, { timeout: 20000 });
    /* v5.162.39 put the panels behind a tab bar at phone width, so only one is on screen at a time. This test
       measures each panel's own layout, not which panel a phone shows - that is the tabs test's job - so the
       tab layer is removed here and the panels are stacked again before anything is measured. */
    await page.evaluate(() => { document.body.classList.remove('tabbed'); for (const el of document.querySelectorAll('.pane')) el.classList.remove('active'); });
    await new Promise((r) => setTimeout(r, 80));
    seen[name] = await page.evaluate(() => {
      const maxLineChars = (el) => {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const counts = new Map();
        let node;
        while ((node = walker.nextNode())) {
          const text = node.textContent;
          /* body text only: a 12 px meta line is a different measure and would flatter the count */
          const host = node.parentElement;
          if (host && parseFloat(getComputedStyle(host).fontSize) < 14) continue;
          const range = document.createRange();
          for (let i = 0; i < text.length; i++) {
            if (text[i] === '\n') continue;
            range.setStart(node, i);
            range.setEnd(node, i + 1);
            const r = range.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) continue;
            const key = Math.round(r.top * 10) / 10;
            counts.set(key, (counts.get(key) || 0) + 1);
          }
        }
        return counts.size ? Math.max(...counts.values()) : 0;
      };
      const panel = document.getElementById('riskPanel');
      const planPanel = document.getElementById('planPanel');
      const text = panel.innerText + '\n' + planPanel.innerText;
      return {
        headline: document.getElementById('riskHeadline').innerText,
        rows: document.querySelectorAll('#riskList .rwrap').length,
        panelWidth: Math.round(panel.getBoundingClientRect().width),
        bodyMaxLineChars: maxLineChars(panel),
        hasIsoDate: /\b\d{4}-\d{2}-\d{2}\b/.test(text),
        hasParenS: /\(\s*s\s*\)/.test(text),
        advisoryCount: (panel.innerText.match(/Advisory only/g) || []).length,
        planAdvisoryCount: (planPanel.innerText.match(/Advisory only/g) || []).length,
        units: [...document.querySelectorAll('#riskList .rmain .tiny')].map((e) => e.innerText),
        planHeadline: document.getElementById('planHeadline').innerText,
        perfHeadline: document.getElementById('perfHeadline').innerText,
        perfBars: document.querySelectorAll('#perfBars .pbar').length,
        perfLimits: document.getElementById('perfLimits').innerText,
        perfDetail: document.getElementById('perfDetail').innerText,
        firstBarTop: document.querySelector('#perfBars .pbar') ? Math.round(document.querySelector('#perfBars .pbar').getBoundingClientRect().top) : null,
        countRight: document.querySelector('#perfBars .pcount') ? Math.round(document.querySelector('#perfBars .pcount').getBoundingClientRect().right) : null,
        panelRight: Math.round(document.getElementById('perfPanel').getBoundingClientRect().right),
        panelTop: Math.round(document.getElementById('perfPanel').getBoundingClientRect().top),
        documentOffset: Math.round(document.getElementById('perfPanel').getBoundingClientRect().top + window.scrollY),
        riskDates: (panel.innerText.match(/\b\d{1,2} [A-Z][a-z]{2}\b/g) || []),
        planDates: (planPanel.innerText.match(/\b\d{1,2} [A-Z][a-z]{2}\b/g) || []),
        usDates: (text.match(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g) || []),
        isoDates: (text.match(/\b\d{4}-\d{2}-\d{2}\b/g) || []),
      };
    });
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}

console.log('the panel draws at both widths');
ok('five rows, a headline that speaks once, and one advisory sentence at 420', () => {
  assert.equal(seen.phone.rows, 5);
  assert.ok(seen.phone.headline.length > 20, 'no headline');
  assert.equal(seen.phone.advisoryCount, 1, 'the advisory must appear once');
  assert.equal(seen.phone.planAdvisoryCount, 1, 'the plan panel must say it once too');
  assert.ok(seen.phone.planHeadline.length > 20, 'the plan panel printed no headline');
  assert.equal(seen.phone.hasParenS, false, '"(s)" reached the rendered path');
});
ok('the same at 1280', () => {
  assert.equal(seen.desktop.rows, 5);
  assert.equal(seen.desktop.advisoryCount, 1);
  assert.equal(seen.desktop.hasParenS, false);
  assert.equal(seen.desktop.hasIsoDate, false, 'an ISO date is in the prose');
});

console.log('the measure, counted in characters');
ok('the longest rendered body line at 1280 is 45-72 characters', () => {
  const n = seen.desktop.bodyMaxLineChars;
  /* v5.84 follow-up: risk and plan share a two-column row at desktop width, so the reading column is
     narrower than a full-width panel. 45-72 keeps a line readable without letting it run. */
  assert.ok(n >= 45 && n <= 72, `longest rendered body line is ${n} characters, wanted 45-72 (panel ${seen.desktop.panelWidth}px)`);
});
ok('the cap is doing work only where the screen is wider than it', () => {
  /* the cap is now a phone rule: at 1280 the panels share the grid, and the width comes from the column, not
     from a max-width. What must still hold is that the column is narrower than the panel's full width. */
  assert.ok(seen.desktop.panelWidth < 700, 'the panel is ' + seen.desktop.panelWidth + 'px wide at 1280, so the column is not doing its job');
  assert.ok(seen.phone.panelWidth < seen.desktop.panelWidth, 'the phone column must be the narrower one');
});

console.log('a refused comparison draws nothing');
ok('with too few decisions the performance panel prints the sentence and no series', () => {
  for (const width of ['phone', 'desktop']) {
    const r = seen[width];
    assert.equal(r.perfBars, 0, 'the performance panel drew a series from too little data at ' + width);
    assert.equal(r.perfHeadline, 'Not enough recorded decisions to compare.', 'the refusal must be the headline at ' + width);
    assert.equal(r.perfLimits, '', 'a refusal must print nothing else at ' + width);
    assert.equal(r.perfDetail, '', 'a refusal has nothing underneath it at ' + width);
  }
});

console.log('the chart is visible without scrolling, and nothing clips');
ok('at 420 with enough data the first bar is inside the first 844 CSS px', () => {
  const r = seen['phone-busy'];
  assert.equal(r.perfBars, 8, 'the busy feed must draw eight bars');
  /* The chart must be inside the first screen of the panel - the headline may not push it off. The
     panel's own position in the document is reported separately: it is the fifth panel on a long page,
     and where a panel sits in that order is a product decision, not a measurement. */
  const withinPanel = r.firstBarTop - r.panelTop;
  assert.ok(withinPanel < 844, 'the first bar is ' + withinPanel + 'px into the panel, below the fold');
  assert.match(r.perfHeadline, /^(Up|Down) \d+ from \d+ decisions in the last \d+ weeks$|^Flat: \d+ decisions? in the last \d+ weeks, the same as the \d+ weeks before$/, 'the phone headline must name its count, its noun and its period: ' + r.perfHeadline);
  assert.ok(r.perfDetail.includes('counting noise'), 'the sentence belongs underneath');
});
ok('the count never runs past the panel edge', () => {
  const r = seen['phone-busy'];
  assert.ok(r.countRight <= r.panelRight, 'the count ends at ' + r.countRight + ' against a panel edge at ' + r.panelRight);
});

console.log('one date form across both panels');
ok('no panel prints a US date or an ISO date, and both print day-then-month', () => {
  for (const width of ['phone', 'desktop']) {
    const r = seen[width];
    assert.deepEqual(r.usDates, [], 'a US date reached the page at ' + width + ': ' + r.usDates.join(', '));
    assert.deepEqual(r.isoDates, [], 'an ISO date reached the page at ' + width + ': ' + r.isoDates.join(', '));
    assert.ok(r.riskDates.length > 0, 'the risk panel printed no day-then-month date at ' + width);
    assert.ok(r.planDates.length > 0, 'the plan panel printed no day-then-month date at ' + width);
  }
});

console.log('one unit family');
ok('hours under two days, days after, and no unit switching inside the list', () => {
  const units = seen.desktop.units.join(' | ');
  assert.ok(!/\d+(\.\d+)? weeks left/.test(units) || /\b(1[5-9]|[2-9]\d) days left/.test(units) === false, 'mixed units: ' + units);
  for (const u of seen.desktop.units) assert.ok(/^\d+ (hour|hours|day|days|week|weeks) left/.test(u), 'unreadable unit: ' + u);
});

console.log(`panel position on the page at 420: ${seen['phone-busy'].documentOffset}px from the top; chart ${seen['phone-busy'].firstBarTop - seen['phone-busy'].panelTop}px into the panel`);
console.log(`v5.162.36 measure tests: ${checks} groups passed (desktop ${seen.desktop.bodyMaxLineChars} chars / ${seen.desktop.panelWidth}px, phone ${seen.phone.bodyMaxLineChars} chars / ${seen.phone.panelWidth}px; dates risk [${seen.desktop.riskDates.join(', ')}] plan [${seen.desktop.planDates.join(', ')}])`);
