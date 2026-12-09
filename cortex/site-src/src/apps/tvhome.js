import { t, currentLang } from '../i18n.js';
import { store } from '../store.js';
import { openApp } from '../windows.js';
import { iconTile } from '../icons.js';
import { hasNative, nativeApps, nativeTile, wireNative, launchNative } from '../native.js';
import { wallCss } from '../wallpapers.js';
import { tvFocusFirst } from '../tv.js';

// TV home: landscape, big, D-pad friendly. Clock/date are real; weather (open-meteo) and prayer times
// (aladhan) are fetched live for Cairo by default and cached; offline they show a note, never fake numbers.
const CITY = { name: 'Cairo', country: 'Egypt', lat: 30.0444, lon: 31.2357 };
const WX = (c) => c === 0 ? 'Clear' : c <= 3 ? 'Partly cloudy' : c <= 48 ? 'Fog' : c <= 67 ? 'Rain' : c <= 77 ? 'Snow' : c <= 82 ? 'Showers' : 'Storm';
function loc() { try { return [currentLang()]; } catch { return []; } }
async function cached(key, ttl, url, pick) {
  try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c && Date.now() - c.t < ttl) return c.v; } catch {}
  const r = await fetch(url); if (!r.ok) throw 0; const v = pick(await r.json());
  try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), v })); } catch {}
  return v;
}
const SLIDES = [
  { k: 'tv', g: 'linear-gradient(120deg,#3b0a2a,#b51f66 60%,#ff5b7a)', h: 'TV', s: 'Play your own playlist and zap with the remote.', b: 'Open TV', app: 'tv' },
  { k: 'world', g: 'linear-gradient(120deg,#3a0f5c,#a3194b 60%,#ff7a45)', h: 'Enter the 3D World', s: 'Walk through shared spaces built by people.', b: 'Open World', app: 'world' },
  { k: 'identity', g: 'linear-gradient(120deg,#06214a,#0a6cff 65%,#00d4ff)', h: 'Your CORTEX identity', s: 'One handle that works across CORTEX.', b: 'Open Identity', app: 'identity' },
  { k: 'creator', g: 'linear-gradient(120deg,#0b3b2c,#1f8a5b 60%,#c6f56a)', h: 'Create your own space', s: 'Build and publish a world from this screen.', b: 'Open Creator', app: 'creator' },
];
export function renderTvHome(screen) {
  const { APPS } = window.__omni;
  const d = new Date();
  const fav = ['tv', 'browser', 'world', 'files', 'creator', 'marketplace', 'identity', 'store', 'settings'].filter(id => APPS[id]);
  const shortcuts = [
    ['prayer', 'Prayer times', 'moon'], ['play', hasNative() ? 'Google Play' : 'Store', 'store'], ['browser', 'Internet browser', 'browser'], ['look', 'Appearance', 'settings'], ['help', 'Help', 'about'],
  ];
  screen.innerHTML = `<div class="tvh">
    <div class="tv-top">
      <div class="tv-brand"><b>CORTEX</b><span class="by-aethon">by DATUM</span></div>
      <nav class="tv-nav">
        <button class="tv-pill cur" data-go="home">${t('Home')}</button>
        <button class="tv-pill" data-go="apps">${t('Apps')}</button>
        <button class="tv-pill" data-go="net">${t('Internet')}</button>
        <button class="tv-pill" data-go="settings">${t('Settings')}</button>
        <button class="tv-pill" data-go="lang"><b class="lang-glyph">A<small>文</small></b></button>
      </nav>
      <div class="tv-clock"><div class="tv-time" id="tv-time">${d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' })}</div>
        <div class="tv-date">${d.toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        <div class="tv-wx muted" id="tv-wx">${t(CITY.name)}</div></div>
    </div>
    <div class="tv-rail">${shortcuts.map(([id, n, ic]) => `<button class="tv-short" data-sc="${id}">${iconTile(ic, 'mini')}<span>${t(n)}</span></button>`).join('')}</div>
    <div class="tv-hero" id="tv-hero"></div>
    <div class="tv-side">
      <div class="tv-card" id="tv-prayer"><span class="wd-k">${t('Next prayer')}</span><b>…</b><span class="muted small">${t(CITY.name)}</span></div>
      <div class="tv-card tv-recent"><span class="wd-k">${t('Recently used')}</span><div id="tv-recents"></div></div>
    </div>
    <div class="tv-apps-h"><span>${t('Apps')}</span><button class="tv-more" id="tv-all">${t('All apps')}</button></div>
    <div class="tv-apps" id="tv-apps">
      ${fav.map(id => `<button class="app-icon tv-app" data-app="${id}">${iconTile(id)}<span class="ai-name">${t(APPS[id].nameKey)}</span></button>`).join('')}
      ${hasNative() ? nativeApps().map(nativeTile).join('') : ''}
    </div>
    <div class="os-legal tv-legal"><span data-datum-legal="cortex"></span></div>
  </div>`;
  const el = (s) => screen.querySelector(s);
  // hero
  let si = 0;
  const hero = el('#tv-hero');
  const drawHero = () => { const s = SLIDES[si]; const hs = store.get('heroStyle', 'gradient'); hero.style.background = hs !== 'gradient' && wallCss(hs) ? wallCss(hs) : s.g; hero.classList.toggle('img', hs !== 'gradient'); hero.innerHTML = `<div class="tv-hero-in"><h1>${t(s.h)}</h1><p>${t(s.s)}</p><button class="tv-cta" data-hero="${s.app}">${t(s.b)}</button><div class="tv-dots">${SLIDES.map((_, i) => `<i class="${i === si ? 'on' : ''}"></i>`).join('')}</div></div>`; hero.querySelector('[data-hero]').onclick = () => openApp(s.app); };
  drawHero();
  const rot = setInterval(() => { if (!hero.isConnected) return clearInterval(rot); if (document.activeElement && hero.contains(document.activeElement)) return; si = (si + 1) % SLIDES.length; drawHero(); }, 9000);
  // wiring
  wireNative(screen, null);
  screen.querySelectorAll('[data-app]').forEach(b => b.onclick = () => openApp(b.dataset.app));
  const startMenu = () => document.dispatchEvent(new CustomEvent('omni:start'));
  el('#tv-all').onclick = startMenu;
  screen.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { const g = b.dataset.go; if (g === 'apps') startMenu(); else if (g === 'net') openApp('browser'); else if (g === 'settings') openApp('settings'); else if (g === 'lang') document.getElementById('lang-modal').hidden = false; });
  screen.querySelectorAll('[data-sc]').forEach(b => b.onclick = () => { const k = b.dataset.sc; if (k === 'prayer') { const p = el('#tv-prayer'); p.scrollIntoView({ block: 'nearest' }); openApp('about', { params: { view: 'apps' } }); } else if (k === 'play') { if (hasNative()) launchNative('com.android.vending'); else openApp('store'); } else if (k === 'browser') openApp('browser'); else if (k === 'look') openApp('settings'); else openApp('about'); });
  // prayer shortcut: just open the prayer card full list via small dialog
  screen.querySelector('[data-sc=prayer]').onclick = () => showPrayers();
  // recents
  const rec = JSON.parse(localStorage.getItem('omni.recentApps') || '[]').slice(0, 4);
  const rh = el('#tv-recents');
  if (!rec.length) rh.innerHTML = `<p class="muted small">${t('Apps you open appear here.')}</p>`;
  rec.forEach(r => {
    const b = document.createElement('button'); b.className = 'tv-rec';
    if (r.kind === 'app' && APPS[r.ref]) { b.innerHTML = `${iconTile(r.ref, 'mini')}<span></span>`; b.querySelector('span').textContent = t(APPS[r.ref].nameKey); b.onclick = () => openApp(r.ref); }
    else if (r.kind === 'pkg') { const a = nativeApps().find(x => x.pkg === r.ref); if (!a) return; b.innerHTML = `<span class="nt-mini"></span><span></span>`; b.querySelector('span:last-child').textContent = a.label; b.onclick = () => launchNative(r.ref); }
    else return;
    rh.appendChild(b);
  });
  // clock tick
  const clk = setInterval(() => { const e = el('#tv-time'); if (!e) return clearInterval(clk); e.textContent = new Date().toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' }); }, 15000);
  // weather
  cached('omni.tvwx', 30 * 60000, `https://api.open-meteo.com/v1/forecast?latitude=${CITY.lat}&longitude=${CITY.lon}&current=temperature_2m,weather_code`, j => ({ c: Math.round(j.current.temperature_2m), w: j.current.weather_code }))
    .then(v => { const e = el('#tv-wx'); if (e) e.textContent = `${t(CITY.name)} · ${v.c}°C · ${t(WX(v.w))}`; }).catch(() => { const e = el('#tv-wx'); if (e) e.textContent = `${t(CITY.name)} · ${t('Weather needs internet')}`; });
  // prayer times
  loadPrayers().then(p => {
    const e = el('#tv-prayer'); if (!e) return;
    const now = new Date(); const names = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
    let next = null;
    for (const n of names) { const [h, m] = p[n].split(':'); const dt = new Date(); dt.setHours(+h, +m, 0, 0); if (dt > now) { next = [n, p[n]]; break; } }
    if (!next) next = ['Fajr', p.Fajr];
    e.innerHTML = `<span class="wd-k">${t('Next prayer')}</span><b>${t(next[0])} ${next[1]}</b><span class="muted small">${t(CITY.name)}</span>`;
  }).catch(() => { const e = el('#tv-prayer'); if (e) e.querySelector('b').textContent = t('Needs internet'); });
  setTimeout(tvFocusFirst, 250);
}
export function warmTvData() {
  cached('omni.tvwx', 30 * 60000, `https://api.open-meteo.com/v1/forecast?latitude=${CITY.lat}&longitude=${CITY.lon}&current=temperature_2m,weather_code`, j => ({ c: Math.round(j.current.temperature_2m), w: j.current.weather_code })).catch(() => {});
  loadPrayers().catch(() => {});
}
function loadPrayers() {
  const key = 'omni.tvpray.' + new Date().toISOString().slice(0, 10);
  return cached(key, 12 * 3600000, `https://api.aladhan.com/v1/timingsByCity?city=${CITY.name}&country=${CITY.country}&method=5`, j => { const x = j.data.timings; return { Fajr: x.Fajr, Sunrise: x.Sunrise, Dhuhr: x.Dhuhr, Asr: x.Asr, Maghrib: x.Maghrib, Isha: x.Isha }; });
}
function showPrayers() {
  document.querySelector('.tv-dialog')?.remove();
  const el = document.createElement('div'); el.className = 'tv-dialog glass';
  el.innerHTML = `<h2>${t('Prayer times')} · ${t(CITY.name)}</h2><div class="tv-pt"></div><button class="cta" id="tvd-x">${t('Close')}</button>`;
  document.getElementById('root').appendChild(el);
  el.querySelector('#tvd-x').onclick = () => { el.remove(); tvFocusFirst(); };
  loadPrayers().then(p => { el.querySelector('.tv-pt').innerHTML = Object.entries(p).map(([k, v]) => `<div><span>${t(k)}</span><b>${v}</b></div>`).join(''); }).catch(() => { el.querySelector('.tv-pt').textContent = t('Needs internet'); });
  setTimeout(() => el.querySelector('#tvd-x').focus(), 50);
}
