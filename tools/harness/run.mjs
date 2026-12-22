/* THE HARNESS. Four things it now refuses to do quietly:
   1. A FRESH ORIGIN EVERY RUN. A reused port inherits a service worker whose cache-first handler serves the
      app.js it precached from an earlier build - measured: 140,102 bytes served while disk held 141,185.
   2. A RENDER DIRECTORY WITH NO BUILD STAMP IS VOID, not a page at 0.0.0 - a default that always loses a
      comparison turns a missing stamp into a false finding.
   3. THE BYTES ARE CHECKED, EVERY RUN, and printed whether they match or not.
   4. A STATE THAT CANNOT BE REACHED CANNOT BE PROVED. serve.mjs (HSTUB_*) delays or replaces one chosen
      file, so the course can be slow or empty without making the app slow or empty too; HEXPECT names the
      selector the run is an acceptance test for, and a run that cannot find it is VOID.
   usage: node run.mjs <route> <out.png> [width] [height] [measure.js]
   env: HPORT HDBG HROOT | HAFTER_RELOAD | HNO_NAME | HEXPECT | HSTUB_PATH HSTUB_BODY_FILE HSTUB_DELAY_MS */
import { connect, evaluate } from './cdp.mjs';
import { statSync, readFileSync, writeFileSync } from 'node:fs';
const [route='/subjects', out='/downloads/h.png', W='390', H='844', measureFile=''] = process.argv.slice(2);
const port = Number(process.env.HPORT), root = process.env.HROOT || '/tmp/verapp';
const afterReload = Number(process.env.HAFTER_RELOAD || 3000);
const expect = process.env.HEXPECT || '';
const b = await connect();
await b.send('Network.enable', {}).catch(()=>{});
await b.send('Network.setBypassServiceWorker', { bypass: true }).catch(()=>{});
await b.send('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: 1, mobile: +W < 500 });
await b.send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html?fresh=${Date.now()}#/${route}` });
await new Promise(r => setTimeout(r, 1200));
if (!process.env.HNO_NAME) await evaluate(b, `localStorage.setItem('ah.name', JSON.stringify('هالة'));localStorage.setItem('ah.token', JSON.stringify('df2e16da-ac32-4f74-9742-5d9151c3e956'));localStorage.setItem('ah.office','true');1`);
await b.send('Page.reload'); await new Promise(r => setTimeout(r, afterReload));
const pageHtml = readFileSync(`${root}/index.html`, 'utf8');
const stamp = (pageHtml.match(/alhayat-web-([0-9.]+)/) || [])[1];
const vj = JSON.parse(readFileSync(`${root}/version.json`, 'utf8'));
if (!stamp) { console.log('harness: VOID - the render page carries no build stamp (copy the BUILT index.html in)'); process.exit(2); }
if (vj.version !== stamp && vj.webVersion !== stamp) { console.log(`harness: VOID - the page says ${stamp} and version.json says ${vj.version}; the notice will lie`); process.exit(2); }
console.log(`harness: build stamp ${stamp} agrees with version.json`);
if (process.env.HSTUB_PATH) console.log(`harness: stub ${process.env.HSTUB_PATH} ${process.env.HSTUB_BODY_FILE || '(real body)'} delayed ${Number(process.env.HSTUB_DELAY_MS||0)}ms`);
const pairs = ['app.js','styles.css'].map(f => ({ f, disk: statSync(`${root}/${f}`).size }));
const served = await evaluate(b, `Promise.all(${JSON.stringify(pairs.map(p=>p.f))}.map(f => fetch(f, {cache:'no-store'}).then(r => r.arrayBuffer()).then(a => a.byteLength)))`);
let ok = true;
pairs.forEach((p, i) => { const s = served[i]; const m = s === p.disk; if (!m) ok = false; console.log(`bytes ${p.f}: disk ${p.disk} served ${s} ${m ? 'MATCH' : 'MISMATCH'}`); });
console.log(ok ? 'harness: the page runs the files on disk' : 'harness: VOID - the page is not running the files on disk');
if (measureFile) console.log('measure:', JSON.stringify(await evaluate(b, readFileSync(measureFile, 'utf8'))));
/* THE FRAME IS TAKEN FROM THE PAGE THAT WAS MEASURED. This used to call shoot(), which navigates again - so the
   number and the picture beside it were two observations of two page loads. Measured 2026-12-23: the office
   thread's heights came back 68,68,68,68,68,67 and the frame showed the empty thread. A number and a frame
   reported together must come from the same page; tools/harness/check.mjs fails the build if that changes. */
const shot = await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
writeFileSync(out, Buffer.from(shot.data, 'base64'));
console.log(`harness: frame ${out} taken from the page that was measured`);
if (expect) {
  const found = await evaluate(b, `!!document.querySelector(${JSON.stringify(expect)})`);
  console.log(`harness: expected ${expect} ${found ? 'PRESENT' : 'ABSENT'}`);
  if (!found) { console.log('harness: VOID - the state under test did not render'); process.exit(2); }
}
process.exit(ok ? 0 : 2);
