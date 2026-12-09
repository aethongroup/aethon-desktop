import puppeteer from 'puppeteer-core';
import fs from 'fs';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 320, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','en'); localStorage.removeItem('omni.intro'); });
await p.goto('http://127.0.0.1:8899/', { waitUntil: 'networkidle2', timeout: 45000 });
await wait(2400);
await p.evaluate(() => window.__omni.wm.openApp('settings'));
await wait(1600);

const keys = ['Sunrise mesh','Lagoon mesh','Orchid mesh','Ember mesh','Mint mesh','Night mesh','Low poly blue','Low poly rose','Low poly violet','Hex grid','Hex gold','Waves','Sunset waves','Mountains dusk','Mountains ice','Desert','City night','City neon','Match night pitch','Arena (red and white)','Victory rays','Blue rays','Nebula','Deep nebula','Galaxy','Synthwave','Diagonal stripes'];

// Corpus floor: a caption sweep of an empty set must fail, not pass. Floors are the current
// corpus rounded down.
const FLOOR_LANGS = 95, FLOOR_KEYS = 20;
const langs = fs.readdirSync('/tmp/merge/public/i18n').filter(f => f.endsWith('.json') && !['index.json','notice.json'].includes(f)).map(f => f.slice(0,-5)).sort();
if (langs.length < FLOOR_LANGS || keys.length < FLOOR_KEYS) {
  console.error(`CORPUS FLOOR NOT MET: ${langs.length} languages / ${keys.length} keys, floors are ${FLOOR_LANGS} / ${FLOOR_KEYS}`);
  process.exit(1);
}
const data = {};
for (const l of langs) data[l] = JSON.parse(fs.readFileSync('/tmp/merge/public/i18n/' + l + '.json', 'utf8'));

const res = await p.evaluate((keys, data, langs) => {
  const card = document.querySelector('.wall-th');
  const span = card && card.querySelector('span');
  const cs = span ? getComputedStyle(span) : null;
  // 92% of the content width, not 100: another machine may substitute a wider system font.
  const avail = (card ? card.clientWidth - 8 : 85) * 0.92;
  const cv = document.createElement('canvas');
  const ctx = cv.getContext('2d');
  const font = cs ? (cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily) : '11px sans-serif';
  ctx.font = font;
  const out = {};
  for (const l of langs) {
    const bad = [];
    for (const k of keys) {
      const v = data[l][k];
      if (typeof v !== 'string' || !v) continue;
      // No script is exempt any more. This check used to skip CJK, Thai, Lao and Myanmar on the
      // theory that breaking between characters is normal there. It is, in running text, but a
      // 9-character caption in a 71px thumbnail still lands on two lines and reads as broken
      // (ja "ラグーンのメッシュ" did exactly that at 360). The rule is one line per caption in
      // every language, so the whole value is measured for all scripts.
      let worst = '', wmax = 0;
      // a hyphen or a space is a legal break point; only an unbreakable token counts
      for (const word of v.split(/[\s\-\u00ad\u2010-\u2015()\[\]{}]+/)) {
        const w = ctx.measureText(word).width;
        if (w > wmax) { wmax = w; worst = word; }
      }
      if (wmax > avail) bad.push({ k, v, worst, w: Math.round(wmax) });
    }
    if (bad.length) out[l] = bad;
  }
  return { avail: Math.round(avail), font, cardW: card ? card.clientWidth : null, out };
}, keys, data, langs);

console.log('card content width:', res.avail, 'font:', res.font, 'cardW:', res.cardW);
const langsBad = Object.keys(res.out);
console.log(`corpus walked: ${langs.length} languages x ${keys.length} captions (floors ${FLOOR_LANGS} / ${FLOOR_KEYS})`);
console.log('languages with a caption that cannot fit:', langsBad.length);
for (const l of langsBad) {
  console.log('== ' + l);
  for (const x of res.out[l]) console.log('   ' + x.k + ' -> "' + x.v + '"  longest word "' + x.worst + '" ' + x.w + 'px');
}
fs.writeFileSync('/tmp/merge/wallfit.json', JSON.stringify(res, null, 1));
await b.close();
