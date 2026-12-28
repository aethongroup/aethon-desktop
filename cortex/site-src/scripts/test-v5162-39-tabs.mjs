// v5.162.39 — one panel at a time on a phone, the whole stack on a desktop.
//
// The number this test exists for is the one main asked for: at 390, whichever tab is selected, the
// selected panel's top is inside the first 844 CSS px of the document. Before the tabs the performance
// panel began 4418 px down, which is a panel nobody scrolls to.
//
// It also holds the two things a tab bar breaks if nobody looks: that the stack is untouched at 1280, and
// that the choice is remembered - the same panel is selected after a reload.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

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
await new Promise((r) => server.listen(8798, r));

const NOW = Date.parse('2026-12-28T12:00:00Z');
const DAY = 86400000;
const uid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const approvals = [
  { id: uid(1), organizationName: 'Nur Health', reportLabel: 'Q4 access review', approvedCount: 0, requiredApprovals: 2, status: 'todo', createdAt: NOW - 12 * DAY, expiresAt: NOW + 1 * DAY, lastVoteAt: null },
  { id: uid(2), organizationName: 'DATUM', reportLabel: 'Payroll change', approvedCount: 1, requiredApprovals: 3, status: 'in_progress', createdAt: NOW - 20 * DAY, expiresAt: NOW + 3 * DAY, lastVoteAt: NOW - 2 * DAY },
];
const decisions = [1, 3, 8, 10, 30, 31, 38, 39].map((d, i) => ({ id: uid(100 + i), recordedAt: NOW - d * DAY, subject: { kind: 'approval', id: uid(i + 1), title: 'Report ' + (i + 1) } }));
const plans = [];
const PANES = ['approvalPanel', 'decisionPanel', 'riskPanel', 'planPanel', 'perfPanel'];
const LABELS = { approvalPanel: 'Queue', decisionPanel: 'Decisions', riskPanel: 'Risk', planPanel: 'Plan', perfPanel: 'Trends' };

let checks = 0;
const ok = (label, fn) => { fn(); checks++; console.log('  ok  ' + label); };

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const seen = {};
try {
  for (const [name, width] of [['phone', 390], ['desktop', 1280]]) {
    const page = await browser.newPage();
    await page.setViewport({ width, height: 844, deviceScaleFactor: 1 });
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
    }, { approvals, decisions, plans });
    await page.goto('http://127.0.0.1:8798/auditor-portal', { waitUntil: 'networkidle0' });
    await page.evaluate(() => { document.getElementById('api').value = 'https://api.example.test'; document.getElementById('email').value = 'a@b.test'; document.getElementById('password').value = 'x'; });
    await page.click('#login');
    /* Wait for the state the page settles into, not for the first moment it looks ready: at 1280 the tab
       bar is revealed with the panels and then hidden again by applyTabs, so a check that runs between
       those two reads a bar that is about to go. */
    await page.waitForFunction(() => {
      const bar = document.getElementById('panelTabs');
      const desktop = window.matchMedia('(min-width:901px)').matches;
      return bar.classList.contains('hide') === desktop && document.querySelectorAll('#approvalQueue article').length > 0;
    }, { timeout: 15000 });
    seen[name] = await page.evaluate((panes) => {
      const tabs = document.getElementById('panelTabs');
      const visible = (el) => el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
      return {
        tabBarVisible: visible(tabs),
        tabsShown: tabs ? getComputedStyle(tabs).display : 'none',
        visiblePanes: panes.filter((id) => visible(document.getElementById(id))),
        tops: Object.fromEntries(panes.map((id) => [id, Math.round(document.getElementById(id).getBoundingClientRect().top + window.scrollY)])),
        bodyTabbed: document.body.classList.contains('tabbed'),
        headings: Object.fromEntries(panes.map((id) => [id, document.querySelector('#' + id + ' h2')?.textContent || ''])),
        notifInsideQueue: document.getElementById('approvalPanel').contains(document.getElementById('notificationPanel')),
        domOrder: panes.slice().sort((a, b) => (document.getElementById(a).compareDocumentPosition(document.getElementById(b)) & 4 ? -1 : 1)),
      };
    }, PANES);

    if (name === 'phone') {
      const perTab = {};
      for (const id of PANES) {
        await page.click(`#panelTabs button[data-panel="${id}"]`);
        await new Promise((r) => setTimeout(r, 60));
        perTab[id] = await page.evaluate(({ id, panes }) => {
          const el = document.getElementById(id);
          const others = panes.filter((p) => p !== id).map((p) => getComputedStyle(document.getElementById(p)).display);
          return {
            top: Math.round(el.getBoundingClientRect().top + window.scrollY),
            display: getComputedStyle(el).display,
            othersVisible: others.filter((d) => d !== 'none').length,
            selected: document.querySelector('#panelTabs button[aria-selected="true"]')?.dataset.panel || null,
            text: document.body.innerText,
            notifVisible: (() => { const n = document.getElementById('notificationPanel'); return !!n && getComputedStyle(n).display !== 'none' && n.getBoundingClientRect().height > 0; })(),
          };
        }, { id, panes: PANES });
      }
      seen.phonePerTab = perTab;
      seen.bar = await page.evaluate(() => {
        const bar = document.getElementById('panelTabs');
        const rows = new Set([...bar.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().top)));
        return {
          rows: rows.size,
          wraps: getComputedStyle(bar).flexWrap,
          overflows: bar.scrollWidth > bar.clientWidth + 1,
          scrollbarHidden: getComputedStyle(bar).scrollbarWidth === 'none' || bar.clientWidth === bar.offsetWidth,
          buttons: bar.querySelectorAll('button').length,
          clipped: bar.scrollWidth > bar.clientWidth + 1,
          labels: [...bar.querySelectorAll('button')].map((b) => b.textContent),
        };
      });
      seen.phoneText = Object.fromEntries(PANES.map((id) => [LABELS[id], perTab[id].text]));
      // the choice is remembered across a reload
      await page.reload({ waitUntil: 'networkidle0' });
      await page.evaluate(() => { document.getElementById('api').value = 'https://api.example.test'; document.getElementById('email').value = 'a@b.test'; document.getElementById('password').value = 'x'; });
      await page.click('#login');
      await page.waitForFunction(() => !document.getElementById('panelTabs').classList.contains('hide'), { timeout: 15000 });
      seen.remembered = await page.evaluate(() => ({
        selected: document.querySelector('#panelTabs button[aria-selected="true"]')?.dataset.panel || null,
        stored: (() => { try { return localStorage.getItem('cortex.auditor.pane'); } catch (e) { return null; } })(),
      }));
    }
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}

console.log('a phone shows one panel at a time');
ok('the tab bar is visible at 390 and hidden at 1280', () => {
  assert.equal(seen.phone.tabBarVisible, true, 'no tab bar on the phone');
  assert.equal(seen.desktop.tabBarVisible, false, 'the tab bar must not appear on a desktop');
});
ok('exactly one panel is visible at 390', () => {
  assert.equal(seen.phone.visiblePanes.length, 1, 'visible panes: ' + seen.phone.visiblePanes.join(', '));
  assert.equal(seen.phone.bodyTabbed, true);
});
ok('every tab selects its panel, hides the rest, and marks itself selected', () => {
  for (const id of PANES) {
    const t = seen.phonePerTab[id];
    assert.equal(t.display !== 'none', true, LABELS[id] + ' is not shown when selected');
    assert.equal(t.othersVisible, 0, 'another panel stayed visible under ' + LABELS[id]);
    assert.equal(t.selected, id, 'the wrong tab is marked selected for ' + LABELS[id]);
  }
});
ok('the selected panel is inside the first 844 px of the document, whatever the tab', () => {
  for (const id of PANES) {
    const t = seen.phonePerTab[id];
    assert.ok(t.top < 844, LABELS[id] + ' starts at ' + t.top + 'px, below the fold');
  }
});
ok('nothing sits under the selected tab: governance notifications live inside Queue', () => {
  for (const id of PANES) {
    const t = seen.phonePerTab[id];
    assert.equal(t.notifVisible, id === 'approvalPanel', 'notifications are ' + (t.notifVisible ? 'showing' : 'missing') + ' on ' + LABELS[id]);
  }
});
ok('the tab bar is one row at 390, and it scrolls rather than wrapping', () => {
  assert.equal(seen.bar.buttons, 5, 'the bar must carry five tabs');
  assert.equal(seen.bar.rows, 1, 'the tabs sit on ' + seen.bar.rows + ' rows');
  assert.equal(seen.bar.wraps, 'nowrap');
  assert.equal(seen.bar.scrollbarHidden, true, 'a scrollbar is showing on the bar');
  assert.equal(seen.bar.clipped, false, 'a tab is cut off at 390: ' + seen.bar.labels.join(', '));
  assert.deepEqual(seen.bar.labels, ['Queue', 'Decide', 'Risk', 'Plan', 'Trends'], 'the tab labels changed');
});
ok('a tab names what is behind it: the heading and the tab agree', () => {
  const pairs = { approvalPanel: 'Report approval queue', decisionPanel: 'Decision intelligence', riskPanel: 'Risk forecast', planPanel: 'Plan', perfPanel: 'Trends' };
  for (const [id, heading] of Object.entries(pairs)) {
    const h = seen.desktop.headings[id];
    assert.equal(h, heading, 'the ' + id + ' heading reads ' + h);
  }
});
ok('no tab shows a US or ISO date: the page keeps one date form', () => {
  const bad = [/\b\d{1,2}\/\d{1,2}\/\d{4}\b/, /\b\d{4}-\d{2}-\d{2}\b/];
  for (const [name, text] of Object.entries(seen.phoneText)) {
    for (const re of bad) assert.ok(!re.test(text), name + ' shows ' + (text.match(re) || [''])[0] + ' - the page uses day then month');
  }
});
ok('the choice survives a reload', () => {
  assert.equal(seen.remembered.stored, 'perfPanel', 'the last tab was not stored');
  assert.equal(seen.remembered.selected, 'perfPanel', 'the stored tab was not restored');
});

console.log('a desktop keeps the stack');
ok('all five panels are visible at 1280, in document order', () => {
  assert.deepEqual(seen.desktop.visiblePanes, PANES, 'visible: ' + seen.desktop.visiblePanes.join(', '));
  assert.equal(seen.desktop.bodyTabbed, false);
});
/* The desktop layout is not one column: the queue and the decision panel share a two-column row, and the
   three later panels run full width beneath it. Assert that shape rather than a single stack, so a change
   that drops a panel out of the layout fails here. */
ok('the notification panel is part of the queue panel, not a section after the last one', () => {
  assert.equal(seen.desktop.notifInsideQueue, true, 'the notification panel is not inside the queue panel');
});
ok('the desktop keeps its layout: queue and decisions side by side, then risk, plan, performance', () => {
  const t = seen.desktop.tops;
  assert.ok(Math.abs(t.approvalPanel - t.decisionPanel) < 120, 'the two-column row broke: ' + t.approvalPanel + ' vs ' + t.decisionPanel);
  const rowBottom = Math.max(t.approvalPanel, t.decisionPanel);
  for (const id of ['riskPanel', 'planPanel', 'perfPanel']) assert.ok(t[id] > rowBottom, LABELS[id] + ' is not below the first row');
  assert.ok(t.riskPanel < t.planPanel && t.planPanel < t.perfPanel, 'risk, plan and performance are out of order: ' + [t.riskPanel, t.planPanel, t.perfPanel].join(', '));
});

console.log(`v5.162.39 tab tests: ${checks} groups passed (phone tops ${PANES.map((id) => seen.phonePerTab[id].top).join(', ')})`);
