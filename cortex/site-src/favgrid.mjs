import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE = process.argv[2] || 'http://127.0.0.1:8765/';
const OUT = process.argv[3] || '/downloads/fav';
const langs = (process.argv[4] || 'ja,ko,zh-CN,de,ar').split(',');
const widths = [320, 360, 390];
const report = [];
for (const lang of langs) {
  for (const w of widths) {
    const p = await b.newPage();
    await p.setUserAgent(UA);
    await p.setViewport({ width: w, height: 900, isMobile: true, hasTouch: true });
    await p.evaluateOnNewDocument((l) => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang', l); localStorage.removeItem('omni.intro'); }, lang);
    await p.goto(BASE + '?cb=fav' + w, { waitUntil: 'networkidle2' });
    await wait(2400);
    await p.evaluate(() => { const btn=[...document.querySelectorAll('button')].find(x=>x.closest('#lockscreen,.welcome,.wl') || /^(Entra|Step in|はじめる|시작하기|进入|Enter|Weiter|ابدأ)/.test(x.textContent.trim())); if(btn) btn.click(); });
    await wait(1200);
    await p.evaluate(() => window.__omni.wm.openApp('settings'));
    await wait(2600);
    const info = await p.evaluate(() => {
      const w=[...document.querySelectorAll('.window')].pop();
      const box=w.querySelector('.fav-edit');
      if(!box) return null;
      box.scrollIntoView({block:'center'});
      const rows=[...box.querySelectorAll('.fav-row')];
      const r0=rows[0]?rows[0].getBoundingClientRect():null;
      const r1=rows[1]?rows[1].getBoundingClientRect():null;
      const name0=rows[0]?rows[0].querySelector('.fav-name'):null;
      const nr=name0?name0.getBoundingClientRect():null;
      const cb=rows[0]?rows[0].querySelector('input'):null;
      const cr=cb?cb.getBoundingClientRect():null;
      return {
        cols: (r0&&r1&&Math.abs(r0.top-r1.top)<4)?2:1,
        rowW: r0?Math.round(r0.width):0,
        nameW: nr?Math.round(nr.width):0,
        nameH: nr?Math.round(nr.height):0,
        overlap: (nr&&cr)? (cr.left < nr.right - 1) : null,
        cutRight: (nr&&cr)? Math.round(cr.right - box.getBoundingClientRect().right) : null,
        docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });
    report.push([lang, w, info]);
    const shot = OUT + '-' + lang + '-' + w + '.png';
    await p.screenshot({ path: shot });
    await p.close();
  }
}
for (const r of report) console.log(JSON.stringify(r));
await b.close();
