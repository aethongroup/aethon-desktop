import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
let b;
for (let i = 0; i < 40; i++) {
  try { b = await puppeteer.connect({browserURL: 'http://127.0.0.1:9335', defaultViewport: null}); break; }
  catch (e) { await wait(500); }
}
if (!b) { console.log('CDP connect failed'); process.exit(1); }
const pages = await b.pages();
const p = pages.find(x => x.url().includes('omniverse'));
if (!p) { console.log('no app page'); process.exit(2); }
console.log('CHECK ' + JSON.stringify(await p.evaluate(() => window.aethonDesktop.updateCheck())));
const t0 = Date.now();
const r = await p.evaluate(() => window.aethonDesktop.updateApply());
console.log('APPLY(' + Math.round((Date.now() - t0) / 1000) + 's) ' + JSON.stringify(r));
b.disconnect();
