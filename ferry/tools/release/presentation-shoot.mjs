#!/usr/bin/env node
/* presentation-shoot.mjs - measure FERRY's screens for presentation-test.mjs.
 *
 * The rules live in tools/release/presentation-test.mjs and know nothing about FERRY. This file is
 * the half that does: which screens to open, which controls matter on each, and where the page is.
 * It writes one measurement per screen and hands it to the rules; it asserts nothing itself, so a
 * product that wants the same test writes its own shooter and its own spec and gets the same rules.
 *
 * usage: node presentation-shoot.mjs <root-of-ferry> <out.json> [port]
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const [ROOT, OUT, PORT = '8997'] = process.argv.slice(2);
const puppeteer = (await import(process.env.PUPPETEER_MODULE || '/tmp/shots/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js')).default;
const wait = ms => new Promise(r => setTimeout(r, ms));

const SEL = ['.sf-top', '.sf-pills', '[data-row="mode-files"]', '[data-row="mode-receive"]', '[data-row="mode-send"]',
  '.sf-a-pair', '.sf-a-sonar', '.sf-a-rows', '[data-row="qr"]', '.sf-scope',
  '[data-row="files"]', '[data-row="folder"]'];

const srv = spawn(process.execPath, [ROOT + '/engine/node/ferry-server.js', '--port', PORT, '--bind', '127.0.0.1', '--data', '/tmp/fd-pres-' + PORT], { stdio: 'ignore' });
for (let i = 0; i < 80; i++) { try { const r = await fetch('http://127.0.0.1:' + PORT + '/api/health'); if (r.ok) break; } catch (e) {} await wait(100); }
const br = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });

async function measure(w, h, mobile, lang, screens) {
  const ctx = await br.createBrowserContext(); const p = await ctx.newPage();
  await p.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
  await p.evaluateOnNewDocument(l => { localStorage.setItem('ferry.mode', 'dark'); localStorage.setItem('ferry.lang', l); }, lang);
  await p.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'domcontentloaded' }); await wait(2600);
  const out = {};
  for (const screen of screens) {
    if (screen !== 'home') { await p.evaluate(s => document.querySelector('[data-row="mode-' + s + '"]').click(), screen); await wait(1200); }
    out[screen] = await p.evaluate(sel => {
      const rects = {}, positions = {};
      for (const s of sel) {
        const e = document.querySelector(s);
        if (!e) continue;
        const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
        rects[s] = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom), radius: parseFloat(cs.borderTopLeftRadius) || 0 };
        positions[s] = cs.position;
      }
      return { dir: document.documentElement.getAttribute('dir') || 'ltr', lang: document.documentElement.getAttribute('lang') || '', win: { w: innerWidth, h: innerHeight }, rects, positions };
    }, SEL);
    if (screen !== 'home') {
      // the same control, a second time: what it opened has to still be there
      await p.evaluate(s => document.querySelector('[data-row="mode-' + s + '"]').click(), screen);
      await wait(900);
      out[screen].afterRepeat = await p.evaluate(sel => {
        const rects = {}, positions = {};
        for (const s of sel) {
          const e = document.querySelector(s);
          if (!e) continue;
          const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
          rects[s] = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom), radius: parseFloat(cs.borderTopLeftRadius) || 0 };
          positions[s] = cs.position;
        }
        return { rects, positions, win: { w: innerWidth, h: innerHeight } };
      }, SEL);
    }
  }
  await ctx.close();
  return out;
}

const desk = await measure(1440, 900, false, 'en', ['home', 'send', 'files']);
const phone = await measure(390, 844, true, 'ar', ['home', 'send', 'files']);
// his size, and the one the fold is judged at: a control that only fits at 844 is a control he has to
// scroll for
const his = await measure(360, 640, true, 'ar', ['home', 'send', 'files']);
const measures = {};
for (const k of Object.keys(desk)) measures[k + '-desk'] = desk[k];
for (const k of Object.keys(phone)) measures[k + '-phone'] = phone[k];
for (const k of Object.keys(his)) measures[k + '-his'] = his[k];
fs.writeFileSync(OUT, JSON.stringify(measures, null, 1));
console.log('measured', Object.keys(measures).join(', '), '->', OUT);
srv.kill(); await br.close(); process.exit(0);
