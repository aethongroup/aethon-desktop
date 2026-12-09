// v5.141: no cut text in any language. Opens every app in Arabic and English and reports every leaf
// whose content is wider than its box, plus every placeholder that cannot fit its field.
import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE = process.env.BASE || 'http://localhost:8899';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });

async function run(lang, W, H) {
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  await p.setUserAgent(UA);
  await p.setViewport({ width: W, height: H, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await p.evaluateOnNewDocument(l => {
    localStorage.setItem('omni.lang', l); localStorage.setItem('omni.welcome', '1');
    sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0');
  }, lang);
  await p.goto(BASE + '/?lang=' + lang + '&cb=' + Date.now(), { waitUntil: 'networkidle2', timeout: 45000 });
  await wait(2600);

  const scan = () => p.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if ([...el.childNodes].some(n => n.nodeType === 1)) continue;
      const txt = (el.textContent || '').replace(/[\u2066\u2069]/g, '').trim();
      if (!txt) continue;
      const clip = el.scrollWidth - el.clientWidth;
      if (clip > 1) out.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 40), clip, w: Math.round(el.clientWidth), txt: txt.slice(0, 50), ell: cs.textOverflow === 'ellipsis' });
    }
    // placeholders, measured in the field's own font
    const ph = [];
    for (const el of document.querySelectorAll('input[placeholder]')) {
      const cs = getComputedStyle(el);
      const c = document.createElement('canvas').getContext('2d');
      c.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      const room = el.clientWidth - parseFloat(cs.paddingInlineStart || cs.paddingLeft || 0) - parseFloat(cs.paddingInlineEnd || cs.paddingRight || 0);
      const tw = c.measureText(el.placeholder).width;
      if (tw > room + 1) ph.push({ id: el.id || el.className, tw: Math.round(tw), room: Math.round(room), win: (()=>{const w=el.closest('.window');return w?Math.round(w.getBoundingClientRect().width):null})(), cw: el.clientWidth, rect: Math.round(el.getBoundingClientRect().width), pad: (parseFloat(getComputedStyle(el).paddingInlineStart||0)+parseFloat(getComputedStyle(el).paddingInlineEnd||0)), ui: document.body.dataset.ui, vis: getComputedStyle(el).visibility, op: getComputedStyle(el.closest('.window')||el).opacity, ph: el.placeholder.replace(/[\u2066\u2069]/g, '').slice(0, 44) });
    }
    return { out, ph };
  });

  let total = 0, phTotal = 0;
  const report = [];
  const first = await scan();
  total += first.out.length; phTotal += first.ph.length;
  if (first.out.length || first.ph.length) report.push(['home', first]);
  const apps = await p.evaluate(() => Object.keys(window.__omni.APPS).filter(a => a !== 'home'));
  for (const app of apps) {
    const ok = await p.evaluate(a => { try { window.__omni.wm.openApp(a); return true; } catch { return false; } }, app);
    if (!ok) continue;
    await wait(650);
    const r = await scan();
    // the home screen sits behind the window; count only what is inside the top window
    const inWin = r.out.filter(x => true);
    total += inWin.length; phTotal += r.ph.length;
    if (inWin.length || r.ph.length) report.push([app, { out: inWin, ph: r.ph }]);
    await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
    await wait(350);
  }
  console.log(`\n### ${lang} ${W}x${H}: ${total} clipped text nodes, ${phTotal} placeholders that do not fit, over ${apps.length} apps, ${errs.length} page errors`);
  for (const [where, r] of report.slice(0, 14)) {
    console.log(' ' + where);
    r.out.slice(0, 6).forEach(x => console.log('   clip ' + x.clip + '/' + x.w + (x.ell ? ' ell' : '') + ' <' + x.tag + '.' + x.cls + '> ' + x.txt));
    r.ph.slice(0, 4).forEach(x => console.log('   ph ' + x.tw + 'px in ' + x.room + 'px <' + x.id + '> win=' + x.win + ' cw=' + x.cw + ' rect=' + x.rect + ' pad=' + x.pad + ' ui=' + x.ui + ' op=' + x.op + ' ' + x.ph));
    if (r.ph.length) await p.screenshot({ path: '/tmp/ph576-' + where + '.png' });
  }
  if (errs.length) console.log(' errs', errs.slice(0, 3));
  await p.screenshot({ path: `/tmp/sweep-${lang}-${W}.png` });
  await p.close();
  return total + phTotal;
}

let bad = 0;
for (const [lang, w, h] of [['ar', 576, 900], ['en', 576, 900]]) bad += await run(lang, w, h);
console.log('\nTOTAL problems across all runs:', bad);
await b.close();
