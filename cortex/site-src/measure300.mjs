import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const strings = process.argv.slice(2);
const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu']});
const p = await b.newPage();
await p.setViewport({width: 300, height: 600, deviceScaleFactor: 3});
await p.setContent(`<!doctype html><meta charset="utf-8"><style>
#h{width:300px;font:400 14px "SF Pro Display",Inter,system-ui,sans-serif;line-height:1.5;white-space:pre-wrap;direction:rtl;background:#0b1410;color:#e8f5ee;padding:8px;box-sizing:border-box}
</style><div id="h"></div>`);
for (const s of strings) {
  const r = await p.evaluate(t => {
    const h = document.getElementById('h'); h.textContent = t;
    const node = h.firstChild; const cps = [...t]; const range = document.createRange();
    const out = []; let u = 0;
    for (const c of cps) { range.setStart(node, u); range.setEnd(node, u + c.length); const b = range.getBoundingClientRect(); out.push({c, x: Math.round(b.x)}); u += c.length; }
    return out;
  }, s);
  console.log('STRING ' + JSON.stringify(s));
  console.log('  ' + r.filter(o => o.c.trim()).map(o => o.c + '@' + o.x).join(' '));
}
await b.close();
