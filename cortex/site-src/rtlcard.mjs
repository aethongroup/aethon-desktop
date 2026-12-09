import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const langs = process.argv.slice(2);
const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu']});
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width: 300, height: 760, isMobile: true, hasTouch: true, deviceScaleFactor: 3});
await p.evaluateOnNewDocument(() => {
  let cb = null;
  window.aethonDesktop = {
    updateCheck: async () => ({available: true, version: '5.81.0', url: 'x', sha256: 'y', file: 'CORTEX-Setup-5.81.0.exe'}),
    updateApply: async () => { if (cb) cb({pct: 47}); await new Promise(r => setTimeout(r, 3000)); if (cb) cb({pct: 100}); return {ok: true, restarting: true}; },
    onUpdateProgress: f => { cb = f; }
  };
});
const read = () => p.evaluate(() => {
  const el = document.querySelector('#upd-line');
  if (!el || !el.firstChild) return {text: null};
  const node = el.firstChild, t = el.textContent, range = document.createRange(), out = [];
  let u = 0;
  for (const c of [...t]) {
    range.setStart(node, u); range.setEnd(node, u + c.length);
    const r = range.getBoundingClientRect();
    if (c.trim()) out.push(c + '@' + Math.round(r.x));
    u += c.length;
  }
  const card = document.querySelector('#upd-card').getBoundingClientRect();
  return {text: t, coords: out.join(' '), cardW: Math.round(card.width), cardH: Math.round(card.height),
          dir: getComputedStyle(document.body).direction,
          overflow: el.scrollWidth > el.clientWidth + 1,
          lines: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight || '20'))};
});
const cardShot = async name => {
  await p.evaluate(() => { const c = document.querySelector('#upd-card'); if (c) c.scrollIntoView({block: 'center'}); });
  await wait(250);
  const c = await p.evaluate(() => {
    const r = document.querySelector('#upd-card').getBoundingClientRect();
    return {x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: Math.min(300, r.width + 16), height: r.height + 16};
  });
  await p.screenshot({path: '/downloads/' + name, clip: c});
};
const readShotRead = async name => {
  for (let i = 0; i < 30; i++) {
    const a = await read();
    if (name) await cardShot(name);
    const c = await read();
    if (a.text && a.text === c.text) return c;
    await wait(150);
  }
  return await read();
};
for (const lang of langs) {
  await p.goto('http://127.0.0.1:8899/?cb=rtl' + lang, {waitUntil: 'networkidle2', timeout: 45000});
  await p.evaluate(l => {
    localStorage.setItem('omni.lang', l);
    localStorage.setItem('aethon_splash_i', '0');
    localStorage.setItem('omni.welcome', '1');
    sessionStorage.setItem('omni.unlocked', '1');
  }, lang);
  await p.reload({waitUntil: 'networkidle2'});
  await wait(2200);
  await p.evaluate(() => window.__omni.wm.openApp('about'));
  await wait(1600);
  const avail = await readShotRead(lang === 'he' || lang === 'fa' || lang === 'ur' ? `cortex-card-${lang}-available-300.png` : null);
  await p.evaluate(() => { const btn = document.querySelector('#upd-get'); if (btn) btn.click(); });
  await wait(900);
  const dl = await readShotRead(lang === 'he' || lang === 'fa' || lang === 'ur' ? `cortex-card-${lang}-downloading-300.png` : null);
  console.log('LANG ' + lang + ' AVAIL ' + JSON.stringify(avail));
  console.log('LANG ' + lang + ' DL ' + JSON.stringify(dl));
}
await b.close();
