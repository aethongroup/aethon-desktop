import { store } from './store.js';
import { t } from './i18n.js';

// Pinned sites: shown as icons on the home screen. Pinned here, added by URL, pasted, or imported from a
// bookmarks export. Other browsers' own pins and bookmarks cannot be read directly by a web app.
export const getPins = () => store.get('pinSites', []) || [];
const norm = (u) => { u = (u || '').trim(); if (!u) return ''; if (!/^https?:\/\//i.test(u)) { if (!/^[^\s/]+\.[a-z]{2,}/i.test(u)) return ''; u = 'https://' + u; } try { return new URL(u).href; } catch { return ''; } };
const hostOf = (u) => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return u; } };
export function addPin(url, name) {
  const u = norm(url); if (!u) return false;
  const a = getPins(); if (a.some(p => p.url === u)) return true;
  a.push({ url: u, name: (name || '').trim().slice(0, 40) || hostOf(u) }); store.set('pinSites', a.slice(0, 200));
  document.dispatchEvent(new CustomEvent('omni:sitepins')); return true;
}
export function removePin(url) { store.set('pinSites', getPins().filter(p => p.url !== url)); document.dispatchEvent(new CustomEvent('omni:sitepins')); }
export const isPinned = (url) => getPins().some(p => p.url === norm(url));
// Parses a Netscape bookmarks HTML export (Chrome, Edge, Firefox, Safari, Brave) or a plain list of links.
export function importText(text) {
  let n = 0;
  const re = /<a\s[^>]*href\s*=\s*"([^"]+)"[^>]*>([^<]*)<\/a>/gi; let m; let found = false;
  while ((m = re.exec(text))) { found = true; if (/^https?:/i.test(m[1]) && addPin(m[1], m[2].replace(/&amp;/g, '&'))) n++; }
  if (!found) text.split(/[\s,]+/).forEach(w => { if (/^https?:\/\/|^[^\s/]+\.[a-z]{2,}/i.test(w) && addPin(w)) n++; });
  return n;
}
let hue = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
export function siteTile(p, big) {
  const h = hue(hostOf(p.url)); const b = document.createElement('button'); b.className = 'app-icon site-pin'; b.dataset.site = p.url;
  const l = document.createElement('span'); l.className = 'itile' + (big ? ' dock' : ''); l.style.cssText = `--g1:hsl(${h} 80% 62%);--g2:hsl(${(h + 40) % 360} 75% 42%);display:grid;place-items:center;font-weight:800;font-size:22px;color:#fff`;
  l.textContent = (p.name || hostOf(p.url))[0].toUpperCase();
  const n = document.createElement('span'); n.className = 'ai-name'; n.textContent = p.name;
  b.append(l, n); b.onclick = () => window.__omni.wm.openApp('browser', { params: { address: p.url } }); return b;
}

function toast(msg) {
  const d = document.createElement('div'); d.textContent = msg;
  d.style.cssText = 'position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:9999;padding:10px 18px;border-radius:99px;background:rgba(20,26,50,.92);border:1px solid rgba(255,255,255,.2);color:#fff;font-size:13px;max-width:86vw;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.5)';
  document.body.appendChild(d); setTimeout(() => { d.style.transition = 'opacity .4s'; d.style.opacity = 0; setTimeout(() => d.remove(), 450); }, 2600);
}
// Android share target: Share > CORTEX from a browser pins the shared link.
export function handleShare(detail) {
  const d = detail || {};
  let url = d.url || ''; if (!/^https?:\/\//i.test(url)) { const m = String(d.text || '').match(/https?:\/\/[^\s]+/i); url = m ? m[0] : ''; }
  if (!url || !addPin(url, d.title && d.title.length < 40 ? d.title : '')) { toast(t('That share did not contain a link')); return; }
  toast(t('Pinned to your home screen'));
}
export function initShare() {
  window.addEventListener('omni-share', (e) => handleShare(e.detail));
  if (window.__omniSharePending) { const p = window.__omniSharePending; try { delete window.__omniSharePending; } catch { window.__omniSharePending = null; } setTimeout(() => handleShare(p), 600); }
}
