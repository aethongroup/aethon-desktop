import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'fs';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let fails = []; const ok = (c, m) => { if (!c) { fails.push(m); console.log('FAIL:', m); } else console.log('ok  ', m); };
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36';

writeFileSync('/tmp/at-note.txt', 'hello from the attach test\nsecond line\n');
writeFileSync('/tmp/at-bm.html', '<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><DT><A HREF="https://example.org/">Example Org</A><DT><A HREF="https://news.example.com/">News</A></DL>');
writeFileSync('/tmp/at-play.m3u', '#EXTM3U\n#EXTINF:-1,Alpha One\nhttps://example.com/a.m3u8\n#EXTINF:-1,Beta Two\nhttps://example.com/b.m3u8\n');

for (const [lang, theme, w, h] of [['en', 'emerald', 412, 860], ['ar', 'frost', 360, 640]]) {
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e && e.message || e).slice(0, 140)));
  await p.setUserAgent(UA);
  await p.setViewport({ width: w, height: h, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((lang, theme) => {
    localStorage.setItem('aethon_splash_i', '0'); localStorage.setItem('omni.lang', lang);
    localStorage.setItem('omni.theme', JSON.stringify(theme)); localStorage.setItem('omni.homeScroll', '"pages"');
  }, lang, theme);
  await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(2200);
  const tag = lang + '/' + theme + '/' + w;

  const ctl = (sel) => p.evaluate((sel) => {
    const e = document.querySelector(sel);
    if (!e) return null;
    const isFile = e.tagName === 'INPUT' && e.type === 'file';
    const btn = e.closest('.at-btn') || e;
    const r = btn.getBoundingClientRect();
    const cs = getComputedStyle(e);
    const br = e.getBoundingClientRect();
    return { h: Math.round(r.height), w: Math.round(r.width), right: Math.round(r.right), left: Math.round(r.left), vw: window.innerWidth,
      isFile, inBtn: !!e.closest('.at-btn'), disp: cs.display, ih: Math.round(br.height), label: btn.tagName };
  }, sel);

  // ---- OMNI FILES import
  await p.evaluate(() => window.__omni.wm.openApp('files')); await wait(700);
  const f1 = await ctl('#f-import');
  ok(!!f1 && f1.isFile && f1.inBtn && f1.disp !== 'none' && f1.ih > 20, tag + ' files: import control is a real, tappable file input ' + JSON.stringify(f1));
  ok(f1 && f1.h <= 36, tag + ' files: import control is compact (' + (f1 && f1.h) + 'px)');
  ok(f1 && f1.left >= -1 && f1.right <= f1.vw + 1, tag + ' files: import control stays on screen');
  await (await p.$('#f-import')).uploadFile('/tmp/at-note.txt'); await wait(800);
  const fList = await p.evaluate(() => document.querySelector('.f-list') ? document.querySelector('.f-list').innerText : '');
  ok(/at-note\.txt/.test(fList), tag + ' files: imported file appears in the list');
  const fChip = await p.evaluate(() => { const c = document.querySelector('#f-chips .at-chip'); if (!c) return null; const r = c.getBoundingClientRect(); return { h: Math.round(r.height), txt: c.innerText.replace(/\s+/g, ' ').trim(), badge: (c.querySelector('.at-th') || {}).textContent }; });
  ok(!!fChip, tag + ' files: a file chip appears');
  ok(fChip && fChip.h <= 32, tag + ' files: chip is compact (' + (fChip && fChip.h) + 'px)');
  ok(fChip && /at-note\.txt/.test(fChip.txt) && fChip.badge === 'TXT', tag + ' files: chip shows name and type badge: ' + JSON.stringify(fChip));
  const fOver = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); return w.scrollWidth > w.clientWidth + 2; });
  ok(!fOver, tag + ' files: no sideways overflow');
  await p.screenshot({ path: `/tmp/attach-files-${lang}.png` });
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click())); await wait(400);

  // ---- OMNI TV playlist import
  await p.evaluate(() => window.__omni.wm.openApp('tv')); await wait(900);
  const t1 = await ctl('#ip-file');
  ok(!!t1 && t1.isFile && t1.inBtn && t1.ih > 20 && t1.h <= 36, tag + ' tv: import control compact and tappable (' + (t1 && t1.h) + 'px) ' + JSON.stringify(t1));
  await (await p.$('#ip-file')).uploadFile('/tmp/at-play.m3u'); await wait(1100);
  const tvTxt = await p.evaluate(() => document.querySelector('.iptv') ? document.querySelector('.iptv').innerText : '');
  ok(/Alpha One|Beta Two|All channels/.test(tvTxt), tag + ' tv: playlist channels loaded');
  const tvName = await p.evaluate(() => { const e = document.querySelector('.tv-name'); return e ? e.textContent.trim() : ''; });
  ok(/at-play\.m3u/.test(tvName), tag + ' tv: the imported playlist name is shown (' + tvName + ')');
  const tvChip = await p.evaluate(() => { const c = document.querySelector('#ip-chips .at-chip'); return c ? { h: Math.round(c.getBoundingClientRect().height), badge: (c.querySelector('.at-th') || {}).textContent } : null; });
  ok(tvChip && tvChip.h <= 32 && tvChip.badge === 'M3U', tag + ' tv: playlist chip ' + JSON.stringify(tvChip));
  await p.screenshot({ path: `/tmp/attach-tv-${lang}.png` });
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click())); await wait(400);

  // ---- Settings: photos + bookmarks
  await p.evaluate(() => window.__omni.wm.openApp('settings')); await wait(900);
  const s1 = await ctl('#st-mywall');
  ok(!!s1 && s1.isFile && s1.inBtn && s1.ih > 20 && s1.h <= 36, tag + ' settings: add-photos compact and tappable (' + (s1 && s1.h) + 'px) ' + JSON.stringify(s1));
  await p.evaluate(() => { const e = document.querySelector('#st-mywall'); e.scrollIntoView({ block: 'center' }); }); await wait(200);
  await (await p.$('#st-mywall')).uploadFile('/tmp/omni/public/favicon-48.png'); await wait(1200);
  const phChip = await p.evaluate(() => { const c = document.querySelector('#ph-chips .at-chip'); return c ? { h: Math.round(c.getBoundingClientRect().height), img: !!c.querySelector('img.at-th'), badge: (c.querySelector('.at-th') || {}).textContent } : null; });
  ok(!!phChip, tag + ' settings: photo chip appears');
  ok(phChip && phChip.img && phChip.h <= 32, tag + ' settings: photo chip shows a thumbnail: ' + JSON.stringify(phChip));
  const s2 = await ctl('#ps-file');
  ok(!!s2 && s2.isFile && s2.inBtn && s2.ih > 20 && s2.h <= 36, tag + ' settings: bookmarks import compact and tappable (' + (s2 && s2.h) + 'px) ' + JSON.stringify(s2));
  await p.evaluate(() => { const e = document.querySelector('#ps-file'); e.scrollIntoView({ block: 'center' }); }); await wait(200);
  await (await p.$('#ps-file')).uploadFile('/tmp/at-bm.html'); await wait(900);
  const pins = await p.evaluate(() => document.querySelectorAll('.ps-list .ps-it').length);
  ok(pins >= 2, tag + ' settings: bookmarks imported as pins: ' + pins);
  const bmChip = await p.evaluate(() => { const c = document.querySelector('#ps-chips .at-chip'); return c ? { h: Math.round(c.getBoundingClientRect().height), badge: (c.querySelector('.at-th') || {}).textContent } : null; });
  ok(bmChip && bmChip.h <= 32 && bmChip.badge === 'HTML', tag + ' settings: bookmarks chip ' + JSON.stringify(bmChip));
  const sOver = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); return w.scrollWidth > w.clientWidth + 2; });
  ok(!sOver, tag + ' settings: no sideways overflow');
  await p.screenshot({ path: `/tmp/attach-settings-${lang}.png` });
  const hidden = await p.evaluate(() => [...document.querySelectorAll('input[type=file]')].filter(i => { const r = i.getBoundingClientRect(); return getComputedStyle(i).display === 'none' || r.height < 20 || r.width < 20; }).length);
  ok(hidden === 0, tag + ' no hidden (unclickable) file inputs on screen: ' + hidden);
  ok(errs.length === 0, tag + ' no page errors: ' + JSON.stringify(errs.slice(0, 3)));
  await p.close(); await ctx.close();
}
console.log('FAILS', JSON.stringify(fails));
await b.close();
