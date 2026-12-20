import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const OUT = '/workspace/maktab/shots';
fs.mkdirSync(OUT, { recursive: true });
const server = spawn('node', ['server/server.mjs'], { cwd: '/workspace/maktab', stdio: 'inherit', env: { ...process.env, PORT: '4173' } });
const wait = (ms) => new Promise(r => setTimeout(r, ms));
await wait(1800);

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-color-profile=srgb'],
  headless: 'new',
});

async function shot(name, { width = 1440, height = 900, theme = 'dark', lang = 'en', view = 'inbox', conv = null, dsf = 1, action = null } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: dsf });
  await page.evaluateOnNewDocument((th, lg) => { localStorage.setItem('maktab.theme', th); localStorage.setItem('maktab.lang', lg); }, theme, lang);
  await page.goto('http://localhost:4173/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.row', { timeout: 8000 }).catch(() => {});
  await wait(700);
  if (conv !== null) {
    await page.evaluate((i) => { const rows = document.querySelectorAll('.row'); if (rows[i]) rows[i].click(); }, conv);
    await wait(600);
  }
  if (view !== 'inbox') {
    await page.evaluate((v) => { const b = document.querySelector(`.navbtn[data-view="${v}"], .mob-nav [data-view="${v}"]`); if (b) b.click(); }, view);
    await wait(900);
  }
  if (action) { await page.evaluate(action); await wait(800); }
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('shot', name);
  await page.close();
}

const which = process.argv[2] || 'all';
try {
  if (which === 'all' || which === 'desktop') {
    await shot('inbox-dark', { conv: 0 });
    await shot('inbox-light', { conv: 0, theme: 'light' });
    await shot('analytics-dark', { view: 'analytics' });
    await shot('automations-light', { view: 'automations', theme: 'light' });
    await shot('orders-dark', { view: 'orders' });
  }
  if (which === 'all' || which === 'mobile') {
    await shot('mobile-inbox', { width: 390, height: 844, dsf: 2 });
    await shot('mobile-thread', { width: 390, height: 844, dsf: 2, conv: 0 });
    await shot('mobile-analytics', { width: 390, height: 844, dsf: 2, view: 'analytics', theme: 'light' });
  }
  if (which === 'all' || which === 'arabic') {
    await shot('inbox-ar', { lang: 'ar', conv: 0 });
  }
  if (which === 'all' || which === 'langs') {
    await shot('inbox-de', { lang: 'de', conv: 0, theme: 'light' });
    await shot('inbox-ja', { lang: 'ja', conv: 0 });
  }
} finally {
  await browser.close();
  server.kill();
}
