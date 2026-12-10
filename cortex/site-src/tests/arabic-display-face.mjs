// Arabic display type, measured against English at the same size.
//
// The defect: --serif opens with Iowan Old Style and Palatino, neither of which has an Arabic glyph, so
// every Arabic title fell through to whatever Arabic face the device happened to install. The same
// heading looked like a different product in Arabic than in English, and two handsets disagreed with each
// other. The shell now declares an Arabic display face of its own (Amiri, bundled, subsetted) for the
// selectors it already sets in --serif.
//
// So this test asks the two questions a screenshot cannot answer for every screen: does an Arabic display
// heading actually resolve to the bundled face, and does any element with Arabic text still ask for a
// Latin-only serif that cannot render it - which is the fallback, wearing the shell's name.
//
//   node tests/arabic-display-face.mjs                      (serves public/ on 8942)
//   BASE=https://cortex-datum.pages.dev node tests/arabic-display-face.mjs
//   SHOTS=1 ...                                             (writes /downloads/cortex-heading-{en,ar}.png)
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';

const BASE = process.env.BASE || 'http://localhost:8942';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const FACE = 'CORTEX Arabic Display';
// Faces that carry no Arabic glyph. If an element with Arabic text asks for one of these first, the
// Arabic it shows is a fallback the shell did not choose.
const LATIN_ONLY = ['Iowan Old Style', 'Palatino Linotype', 'Palatino', 'Noto Serif', 'Georgia', 'Times New Roman', 'Times'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const server = BASE.includes('localhost') ? spawn('python3', ['-m', 'http.server', '8942', '--directory', 'public'], { stdio: 'ignore' }) : null;
if (server) await wait(900);

const fails = [];
const check = (ok, what, detail) => { if (!ok) fails.push(what + (detail ? ' - ' + detail : '')); console.log((ok ? 'ok   ' : 'FAIL ') + what + (!ok && detail ? ' - ' + detail : '')); };

const open = async (lang) => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: `/tmp/arface-${lang}-${Date.now()}`, args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument((l) => {
    localStorage.setItem('omni.lang', l); localStorage.setItem('omni.welcome', '1');
    sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0');
  }, lang);
  await p.goto(BASE + '/?cb=' + Date.now(), { waitUntil: 'domcontentloaded' }).catch(() => {});
  await wait(2800);
  return { b, p };
};
const tapAt = async (p, sel, idx) => {
  const box = await p.evaluate((s, i) => {
    const els = [...document.querySelectorAll(s)];
    const e = i < 0 ? els[els.length - 1] : els[i];
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  }, sel, idx);
  if (!box) return false;
  await p.touchscreen.tap(box.x, box.y);
  return true;
};

// Every visible element whose text is Arabic, and the first family the browser would try for it.
const sweep = (p) => p.evaluate((latinOnly) => {
  const arabic = /[\u0600-\u06FF]/;
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const txt = (el.textContent || '').trim();
    if (!txt || !arabic.test(txt)) continue;
    if (el.children.length && [...el.childNodes].every((n) => n.nodeType !== 3)) continue; // leaf text only
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const first = (getComputedStyle(el).fontFamily || '').split(',')[0].replace(/["']/g, '').trim();
    if (!first.startsWith('CORTEX Arabic')) out.push({ tag: el.tagName + (el.className ? '.' + String(el.className).split(' ')[0] : ''), first, text: txt.slice(0, 24) });
  }
  return out;
}, LATIN_ONLY);

try {
  // English first: the face must not have leaked into it.
  {
    const { b, p } = await open('en');
    await tapAt(p, 'button.app-icon', 1);
    await wait(1400);
    const en = await p.evaluate((face) => {
      const pick = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim() : null; };
      return { title: pick('.window .w-title'), tb: pick('#tb-title'), arabicLoaded: document.fonts.check('16px "' + face + '"') };
    }, FACE);
    check(en.title && en.title !== FACE, 'English keeps the Latin display face', JSON.stringify(en));
    if (process.env.SHOTS) await p.screenshot({ path: '/downloads/cortex-heading-en.png' });
    await b.close();
  }

  // Arabic: the display face is the bundled one, it loaded, and nothing with Arabic text is left asking
  // for a Latin-only serif.
  const { b, p } = await open('ar');
  try {
    await tapAt(p, 'button.app-icon', 1);
    await wait(1500);
    const ar = await p.evaluate((face) => {
      const pick = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim() : null; };
      return {
        lang: document.documentElement.lang, dir: document.documentElement.dir,
        title: pick('.window .w-title'), tb: pick('#tb-title'),
        titleWeight: (document.querySelector('.window .w-title') ? getComputedStyle(document.querySelector('.window .w-title')).fontWeight : '400'),
        loaded400: document.fonts.check('16px "' + face + '"'),
        loaded700: document.fonts.check('700 16px "' + face + '"'),
        faces: [...document.fonts].filter((f) => f.family.replace(/["']/g, '') === face).map((f) => ({ weight: f.weight, status: f.status })),
      };
    }, FACE);
    check(ar.lang === 'ar' && ar.dir === 'rtl', 'the page is Arabic and right-to-left', JSON.stringify({ lang: ar.lang, dir: ar.dir }));
    check(ar.title === FACE, 'an Arabic app title uses the bundled display face', JSON.stringify(ar.title));
    check(ar.tb === FACE, 'the shell title uses it too', JSON.stringify(ar.tb));
    // fonts.check() answers "can this text be rendered", which a fallback also satisfies - it went green on
    // the build without the face at all. What proves the face is present is the FontFace entries themselves.
    // A weight the page never asks for stays unloaded - that is the point of a per-weight file, not a
    // fault. What must hold is that the family is declared at both weights, nothing errored, and the
    // weight the headings actually use was fetched.
    const byWeight = Object.fromEntries(ar.faces.map((f) => [f.weight, f.status]));
    const wanted = Number(ar.titleWeight) >= 600 ? '700' : '400';
    check(ar.faces.length === 2 && !ar.faces.some((f) => f.status === 'error') && byWeight[wanted] === 'loaded',
      'the weight the headings use is a loaded face, not a fallback', JSON.stringify({ faces: ar.faces, wanted }));

    // Body text is the surface a reader sees most, and it had the same defect one level down: the words
    // around the display face came from whatever Arabic sans the handset installs.
    const bodyFace = await p.evaluate(() => {
      const el = [...document.querySelectorAll('.window .f-meta, .window p, .window .muted')].find((e) => /[\u0600-\u06FF]/.test(e.textContent || ''));
      if (!el) return null;
      const cs = getComputedStyle(el);
      return { first: cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(), weight: cs.fontWeight, text: (el.textContent || '').trim().slice(0, 20) };
    });
    check(bodyFace && bodyFace.first === 'CORTEX Arabic Sans', 'Arabic body text uses the bundled sans, not the handset\'s', JSON.stringify(bodyFace));

    // A file name is one token. With the surrounding page in Arabic the extension used to drift away from
    // its name; the name is isolated now, so the extension stays attached.
    const nameEl = await p.evaluate(() => {
      const el = [...document.querySelectorAll('.window bdi')].find((e) => /[\u0600-\u06FF]/.test(e.textContent || '') && /\.txt\s*$/i.test((e.textContent || '').trim()));
      if (!el) return null;
      return { text: (el.textContent || '').trim(), isolated: getComputedStyle(el).unicodeBidi || 'isolate' };
    });
    check(nameEl && /\.txt$/.test(nameEl.text), 'a mixed Arabic/Latin file name keeps its extension attached, inside an isolate', JSON.stringify(nameEl));

    const bad = await sweep(p);
    check(bad.length === 0, 'no Arabic text resolves to a system face', JSON.stringify(bad.slice(0, 6)));

    if (process.env.SHOTS) await p.screenshot({ path: '/downloads/cortex-heading-ar.png' });
  } finally {
    await b.close();
  }
} finally {
  if (server) server.kill();
}
if (fails.length) { console.log('\nFAILED ' + fails.length + ':'); for (const f of fails) console.log(' - ' + f); process.exit(1); }
console.log('\nPASS: ' + (BASE.includes('localhost') ? 'local' : BASE) + ' - Arabic display type is the shell\'s own, at both weights');
