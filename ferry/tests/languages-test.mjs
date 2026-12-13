import { spawn } from 'node:child_process';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
const PORT = 8796, BASE = 'http://127.0.0.1:' + PORT;
const s = spawn(process.execPath, ['engine/node/ferry-server.js','--port',String(PORT),'--bind','127.0.0.1','--data','/tmp/flang'], {stdio:'ignore'});
await new Promise(r=>setTimeout(r,900));
const idx = JSON.parse(fs.readFileSync('page/i18n/index.json','utf8'));
let served = 0, bad = [], short = [];
const EN_KEYS = (() => {
  const src = fs.readFileSync('page/ferry.js', 'utf8');
  const start = src.indexOf('var EN = {');
  let i = src.indexOf('{', start), depth = 0, end = -1;
  for (let j = i; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') { depth--; if (!depth) { end = j + 1; break; } }
  }
  const block = src.slice(i, end), out = [];
  const re = /^\s{4}([A-Za-z_][\w]*)\s*:\s*'/gm;
  let m;
  while ((m = re.exec(block))) out.push(m[1]);
  return out;
})();
for (const L of idx.languages) {
  if (L.code === 'en') { served++; continue; }
  const res = await fetch(BASE + '/i18n/' + L.code + '.json');
  if (res.status !== 200) { bad.push(L.code + ' HTTP ' + res.status); continue; }
  const pack = await res.json();
  const empty = Object.keys(pack).filter(k => k !== '_meta' && !pack[k]);
  if (empty.length) bad.push(L.code + ' empty ' + empty.length);
  else served++;
  /* An empty value is not the only way a pack fails to be a translation: a key the page asks for
   * and the pack has never heard of falls back to English silently. That is how a screen ships in
   * 98 languages with one of them in English, so it is counted here. */
  const gone = EN_KEYS.filter(k => !pack[k]);
  if (gone.length) short.push(L.code + ' ' + gone.length + ' (' + gone.slice(0, 3).join(',') + ')');
}
console.log('packs served by the engine: ' + served + '/' + idx.languages.length + (bad.length ? '  problems: ' + bad.join(', ') : ''));
if (short.length) console.log('FAIL  ' + short.length + ' packs are short of keys the page asks for: ' + short.join(' | '));
else console.log('ok    every pack carries every key the page asks for (' + EN_KEYS.length + ')');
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
    /* The label this reads has to be one the page still draws: dropTitle went with the two-pane layout and
     * this line then threw on every language instead of reporting it. A missing element is a finding. */
    drop: (document.querySelector('[data-t="chooseFiles"]') || {}).textContent?.trim() || '',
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
