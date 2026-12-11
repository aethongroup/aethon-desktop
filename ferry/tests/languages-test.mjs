import { spawn } from 'node:child_process';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
const PORT = 8796, BASE = 'http://127.0.0.1:' + PORT;
const s = spawn(process.execPath, ['engine/node/ferry-server.js','--port',String(PORT),'--bind','127.0.0.1','--data','/tmp/flang'], {stdio:'ignore'});
await new Promise(r=>setTimeout(r,900));
const idx = JSON.parse(fs.readFileSync('page/i18n/index.json','utf8'));
let served = 0, bad = [];
for (const L of idx.languages) {
  if (L.code === 'en') { served++; continue; }
  const res = await fetch(BASE + '/i18n/' + L.code + '.json');
  if (res.status !== 200) { bad.push(L.code + ' HTTP ' + res.status); continue; }
  const pack = await res.json();
  const missing = Object.keys(pack).filter(k => k !== '_meta' && !pack[k]);
  if (missing.length) bad.push(L.code + ' missing ' + missing.length);
  else served++;
}
console.log('packs served by the engine: ' + served + '/' + idx.languages.length + (bad.length ? '  problems: ' + bad.join(', ') : ''));
const b = await puppeteer.launch({executablePath:'/opt/google/chrome/google-chrome', headless:true, args:['--no-sandbox','--disable-dev-shm-usage']});
const p = await b.newPage();
const errs = [];
p.on('pageerror', e => errs.push(String(e)));
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
const loaded = [];
for (const code of ['ar','zh-CN','ja','am','yi','sd','sw']) {
  await p.goto(BASE + '/', {waitUntil:'domcontentloaded'});
  await p.evaluate((c) => localStorage.setItem('ferry.lang', c), code);
  await p.reload({waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>!document.getElementById('splash'),{timeout:15000});
  await new Promise(r=>setTimeout(r,250));
  const out = await p.evaluate(() => ({
    dir: document.documentElement.getAttribute('dir'),
    drop: document.querySelector('[data-t="dropTitle"]').textContent.trim(),
    chip: document.getElementById('langChip').textContent
  }));
  const rtl = /^(ar|he|fa|ur|ps|sd|ug|yi)$/.test(code);
  const okDir = out.dir === (rtl ? 'rtl' : 'ltr');
  loaded.push({ code, dir: out.dir, ok: okDir && !!out.drop, sample: out.drop });
  console.log((okDir && out.drop ? 'PASS' : 'FAIL') + '  ' + code + '  ' + out.dir + '  ' + out.chip + '  ' + out.drop);
}
console.log(errs.length ? 'console errors: ' + errs.slice(0,3).join(' | ') : 'no console errors across the language switches');
await b.close(); s.kill();
fs.writeFileSync('tests/languages-report.json', JSON.stringify({
  when: new Date().toISOString(), listed: idx.languages.length, served, problems: bad,
  browser: loaded, consoleErrors: errs
}, null, 1));
