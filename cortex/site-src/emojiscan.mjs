import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.clear(); localStorage.setItem('omni.lang','en'); localStorage.setItem('omni.welcome','1'); localStorage.setItem('aethon_splash_i','0'); });
await p.goto('http://localhost:8765/', { waitUntil:'networkidle2' }); await wait(1200);
const ids = ['home','browser','files','search','world','identity','creator','market','tvhome','store','settings','about','network','developer','cloud-sync','packages','runtime','marketplace','developer-accounts','iptv','calc','notes','timer','convert','todo','clock'];
const out = {};
for (const id of ids) {
  try { await p.evaluate((i) => window.__omni.wm.openApp(i), id); } catch (e) { continue; }
  await wait(300);
  const hits = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    if (!w) return [];
    const re = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu;
    const t = w.innerText.match(re) || [];
    return [...new Set(t)];
  });
  if (hits.length) out[id] = hits.join(' ');
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
  await wait(120);
}
const homeHits = await p.evaluate(() => {
  const re = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu;
  const s = document.getElementById('screen');
  return [...new Set((s ? s.innerText : '').match(re) || [])];
});
console.log(JSON.stringify(out, null, 1));
console.log('home screen glyphs:', homeHits.join(' '));
await b.close();
