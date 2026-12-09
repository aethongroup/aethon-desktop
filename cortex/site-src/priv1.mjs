import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
const reqs = [];
p.on('request', r => { const u = r.url(); if (!u.startsWith('data:') && !u.includes('/i18n/') && !/\.(png|jpg|svg|woff2?|css|ico)$/.test(u)) reqs.push(r.method() + ' ' + u); });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','en'); });
await p.goto('https://cortex-datum.pages.dev/?cb=priv1', { waitUntil: 'networkidle2', timeout: 45000 });
await wait(3000);
// open every app once, to see what each one reaches for
const ids = await p.evaluate(() => Object.keys(window.__omni.APPS));
for (const id of ids) { try { await p.evaluate(i => window.__omni.wm.openApp(i), id); await wait(600); } catch (e) {} }
await wait(2500);
const idb = await p.evaluate(async () => { try { const d = await indexedDB.databases(); return d.map(x => x.name); } catch (e) { return 'error: ' + e.message; } });
const ls = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('omni') || k.startsWith('aethon')).sort());
const ss = await p.evaluate(() => Object.keys(sessionStorage).sort());
const hosts = {};
for (const r of reqs) { try { const h = new URL(r.split(' ')[1]).host; hosts[h] = (hosts[h] || 0) + 1; } catch (e) {} }
console.log('APPS', ids.length);
console.log('HOSTS', JSON.stringify(hosts));
console.log('REQS', JSON.stringify([...new Set(reqs)], null, 0).slice(0, 2500));
console.log('IDB', JSON.stringify(idb));
console.log('LOCALSTORAGE', JSON.stringify(ls));
console.log('SESSION', JSON.stringify(ss));
await b.close();
