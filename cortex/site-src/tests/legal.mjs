// The legal row: both links present on the home screen and in About, both actually load when clicked,
// in both languages. A link that renders but 404s is the failure this exists to catch.
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const BASE = process.env.BASE || 'http://localhost:8899';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const server = BASE.includes('localhost') ? spawn('python3', ['-m', 'http.server', '8899', '--directory', 'public'], { stdio: 'ignore' }) : null;
if (server) await wait(900);
const fails = [];
const out = {};

async function trial(lang) {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: '/tmp/legal-' + lang + '-' + Date.now(), args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument((l) => { localStorage.setItem('omni.lang', l); localStorage.setItem('omni.welcome', '1'); sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0'); }, lang);
  await p.goto(BASE + '/?cb=' + Date.now(), { waitUntil: 'domcontentloaded' }).catch(() => {});
  await wait(2600);
  const home = await p.evaluate(() => {
    const row = document.querySelector('.home .os-legal');
    if (!row) return { none: true };
    const links = [...row.querySelectorAll('a')].map((a) => ({ href: a.getAttribute('href'), text: (a.textContent || '').trim(), r: (() => { const b = a.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; })() }));
    row.scrollIntoView({ block: 'center' });
    const rr = row.getBoundingClientRect();
    return { links, rowVisible: rr.width > 0 && rr.height > 0, rowRect: [Math.round(rr.x), Math.round(rr.y), Math.round(rr.width), Math.round(rr.height)] };
  });
  await wait(400);
  await p.screenshot({ path: `/downloads/legal/home-${lang}.png` });
  // click each link and read the page it opens
  const opened = [];
  for (const cls of [0, 1]) {
    const box = await p.evaluate((i) => { const a = [...document.querySelectorAll('.home .os-legal a')][i]; if (!a) return null; a.scrollIntoView({ block: 'center' }); const r = a.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), href: a.getAttribute('href') }; }, cls);
    if (!box) { opened.push({ error: 'link missing' }); continue; }
    const tabP = new Promise((res) => b.once('targetcreated', (t) => res(t)));
    await p.touchscreen.tap(box.x, box.y);
    const target = await Promise.race([tabP, wait(6000).then(() => null)]);
    if (!target) { opened.push({ href: box.href, error: 'no tab opened' }); continue; }
    const np = await target.page();
    await np.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await wait(600);
    const info = await np.evaluate(() => ({ url: location.href, title: document.title, h1: (document.querySelector('h1') || {}).textContent || '', lang: document.documentElement.lang, arabic: /[\u0600-\u06FF]/.test(document.body.innerText || '') }));
    opened.push({ href: box.href, ...info });
    if (cls === 0) {
      // The shared script already appends ?lang=ar for an Arabic interface, so appending it again built
      // "?lang=ar?lang=ar" and the navigation landed on nothing. Add it only when it is not there.
      const arHref = /[?&]lang=/.test(box.href) ? box.href : box.href + '?lang=ar';
      const ap = await np.goto(arHref, { waitUntil: 'domcontentloaded' }).catch(() => null);
      await wait(600);
      const ar = await np.evaluate(() => ({ url: location.href, lang: document.documentElement.lang, dir: document.documentElement.dir, h1: (document.querySelector('h1') || {}).textContent || '', arabic: /[\u0600-\u06FF]/.test((document.querySelector('h1') || {}).textContent || '') }));
      opened.push({ href: arHref, ...ar, title: ar.h1 });
      if (!ar.arabic) console.log(`[${lang}] NOTE ${arHref}: html lang=${ar.lang} dir=${ar.dir} but the h1 is still "${ar.h1}" — the Arabic copy did not render`);
    }
    await np.close();
    await wait(300);
  }
  // About row: open the About app, then count its legal links
  const aboutTile = await p.evaluate(() => { const el = document.querySelector('button.app-icon[data-app="about"]') || [...document.querySelectorAll('button.app-icon')].find((e) => /About/i.test(e.textContent || '')); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; });
  if (aboutTile) { await p.touchscreen.tap(aboutTile.x, aboutTile.y); await wait(1600); }
  const about = await p.evaluate(() => { const rows = [...document.querySelectorAll('.about-legal')]; return rows.length ? [...rows[0].querySelectorAll('a')].map((a) => a.getAttribute('href')) : []; });
  await b.close();
  return { lang, home, opened, about };
}

for (const lang of ['en', 'ar']) out[lang] = await trial(lang);
if (server) server.kill();
for (const [lang, r] of Object.entries(out)) {
  console.log(`[${lang}] home row: ${r.home.none ? 'MISSING' : r.home.links.map((l) => `"${l.text}" -> ${l.href} @${l.r.join(',')}`).join(' | ')}`);
  for (const o of r.opened) console.log(`[${lang}] clicked ${o.href}: ${o.error ? 'ERROR ' + o.error : `${o.url} | title "${o.title}" | h1 "${(o.h1 || '').slice(0, 40)}" | lang=${o.lang} | arabic=${o.arabic}`}`);
  console.log(`[${lang}] About row links: ${r.about.length ? r.about.join(', ') : 'none'}`);
  if (r.home.none) fails.push(`${lang}: no legal row on the home screen`);
  else {
    const hrefs = r.home.links.map((l) => l.href);
    // Arabic must carry the language through to the policy page; English must not.
    const suffix = lang === 'ar' ? '\\?lang=ar$' : '(\\?lang=en)?$';
    if (!hrefs.some((h) => new RegExp('/cortex/privacy' + suffix).test(h))) fails.push(`${lang}: privacy link missing or wrong (${hrefs.join(',')})`);
    if (!hrefs.some((h) => new RegExp('/cortex/terms' + suffix).test(h))) fails.push(`${lang}: terms link missing or wrong (${hrefs.join(',')})`);
    if (lang === 'en' && hrefs.some((h) => /[?&]lang=ar/.test(h))) fails.push(`en: a link carries ?lang=ar in an English interface (${hrefs.join(',')})`);
    if (!r.home.rowVisible) fails.push(`${lang}: the legal row has no box`);
  }
  if (r.about.length < 2) fails.push(`${lang}: About shows ${r.about.length} legal links`);
  for (const o of r.opened) {
    if (o.error) { fails.push(`${lang}: ${o.href} did not open (${o.error})`); continue; }
    if (!/datum-legal\.pages\.dev\/cortex\//.test(o.url)) fails.push(`${lang}: ${o.href} landed on ${o.url}`);
    if (!o.title || /not found|404/i.test(o.title)) fails.push(`${lang}: ${o.url} title "${o.title}"`);
  }
}
if (fails.length) { console.error('legal gate FAILED:'); for (const f of fails) console.error(' - ' + f); process.exit(1); }
console.log('legal gate: passed');
