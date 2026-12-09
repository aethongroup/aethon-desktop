import puppeteer from 'puppeteer-core';
const theme = process.argv[2] || 'emerald';
const lang = process.argv[3] || 'ar';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage();
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument((l, th) => {
  localStorage.setItem('aethon_splash_i', '0'); localStorage.setItem('omni.lang', l);
  localStorage.setItem('theme', th); sessionStorage.setItem('omni.unlocked', '1');
}, lang, theme);
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2', timeout: 20000 });
await wait(1600);
const apps = await p.evaluate(() => Object.keys(window.__omni.APPS));
const ALLOW = /\b(CORTEX|AETHON|M3U|M3U8|JSON|EXTINF|EXT|EXTM3U|https?|www|cortex|Pro|Business|Enterprise|Free|Email|API|HTTPS|TOTP|MFA|SDK|HTML|CSS|JS|WebView|OmniNative|openBrowser|auditor|localhost|PJE|Brave|Chrome|OMNI|OTP|URL|ID|PIN|UTF|AES|SHA|JSON|KV|D1|WASM|WebGL|PDF|CSV|PNG|SVG|JPG|MP4|GPU|CPU|RAM|MB|GB|KB|TLS|SSL|CSP|XSS|AI)\b/g;
const rows = [];
for (const a of apps) {
  await p.evaluate(x => window.__omni.wm.openApp(x), a).catch(() => {});
  await wait(650);
  const r = await p.evaluate(() => {
    const ws = [...document.querySelectorAll('.window')];
    const w = ws[ws.length - 1]; if (!w) return { missing: true };
    const body = w.querySelector('.pad') || w;
    const txt = (body.innerText || '').replace(/\s+/g, ' ');
    const cs = getComputedStyle(document.body);
    const muted = w.querySelector('.muted');
    return { ov: Math.max(w.scrollWidth - w.clientWidth, body.scrollWidth - body.clientWidth),
      len: txt.length, txt: txt.slice(0, 5000), bg: cs.backgroundColor,
      mutedColor: muted ? getComputedStyle(muted).color : null, color: getComputedStyle(body).color };
  });
  let latin = [];
  if (!r.missing) {
    const cleaned = (r.txt || '').replace(ALLOW, ' ').replace(/cortex:\/\/[^\s]+/g, ' ').replace(/https?:\/\/[^\s]+/g, ' ');
    latin = [...new Set((cleaned.match(/[A-Za-z]{4,}/g) || []))].slice(0, 6);
  }
  rows.push({ app: a, ...r, latin, txt: undefined });
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
  await wait(150);
}
function lum(c) {
  const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(c || ''); if (!m) return null;
  const f = v => { v = +v / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(m[1]) + 0.7152 * f(m[2]) + 0.0722 * f(m[3]);
}
function ratio(a, b) { const la = lum(a), lb = lum(b); if (la == null || lb == null) return null; const hi = Math.max(la, lb), lo = Math.min(la, lb); return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100; }
let bad = 0;
for (const r of rows) {
  const cr = ratio(r.mutedColor || r.color, r.bg);
  const flags = [];
  if (r.missing) flags.push('no-window');
  if (r.ov > 0) flags.push('overflow=' + r.ov);
  if (r.latin && r.latin.length) flags.push('latin:' + r.latin.join(','));
  if (cr != null && cr < 4.5) flags.push('contrast=' + cr);
  if (flags.length) bad++;
  console.log(`${flags.length ? 'FLAG' : 'ok  '} ${r.app.padEnd(12)} ov=${r.ov} len=${r.len} contrast=${cr} ${flags.join(' ')}`);
}
console.log(`theme=${theme} lang=${lang} apps=${rows.length} flagged=${bad} pageErrors=${errs.length} ${JSON.stringify(errs.slice(0, 3))}`);
await b.close();
