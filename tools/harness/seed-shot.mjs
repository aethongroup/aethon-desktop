/* a frame of a state the app will not reach on its own: seed, render, measure, and capture in the SAME page.
   shoot() navigates again, so a seeded state never appears in its frame - measured 2026-12-23, when the office
   thread's before/after numbers were right and the screenshot showed the empty state. */
import { connect, evaluate } from './cdp.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const [route='office', out='/downloads/seed.png', W='390', H='844', seedFile='/tmp/h/office-weights.js', waitMs='900'] = process.argv.slice(2);
const port = process.env.HPORT;
const b = await connect();
await b.send('Network.enable', {}).catch(()=>{});
await b.send('Network.setBypassServiceWorker', { bypass: true }).catch(()=>{});
await b.send('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: 1, mobile: +W < 500 });
await b.send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html?s=${Date.now()}#/${route}` });
await new Promise(r => setTimeout(r, 1500));
await evaluate(b, `localStorage.setItem('ah.name', JSON.stringify('هالة'));localStorage.setItem('ah.token', JSON.stringify('df2e16da-ac32-4f74-9742-5d9151c3e956'));localStorage.setItem('ah.office','true');1`);
await b.send('Page.reload'); await new Promise(r => setTimeout(r, 2500));
console.log('measure:', JSON.stringify(await evaluate(b, readFileSync(seedFile, 'utf8'))));
await new Promise(r => setTimeout(r, +waitMs));
const shot = await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
writeFileSync(out, Buffer.from(shot.data, 'base64'));
console.log('frame:', out);
process.exit(0);
