import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu']});
const p = await b.newPage();
await p.setViewport({width: 300, height: 600, deviceScaleFactor: 2});
await p.setContent(`<!doctype html><meta charset="utf-8"><style>#h{width:236px;font:400 14px Inter,system-ui,sans-serif;line-height:1.5;direction:rtl;background:#0b1410;color:#e8f5ee}</style><div id="h"></div>`);
for (const s of process.argv.slice(2)) {
  const r = await p.evaluate(t => { const h=document.getElementById('h'); h.textContent=t; const b=h.getBoundingClientRect(); return {w: Math.round(b.width), h: Math.round(b.height)}; }, s);
  console.log(JSON.stringify(s) + ' -> ' + JSON.stringify(r));
}
await b.close();
