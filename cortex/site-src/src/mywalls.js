import { store } from './store.js';

// MY PHOTOS: wallpapers from the phone gallery, stored on this device in IndexedDB (never uploaded).
// Large photos are downscaled. Each photo has fit / zoom / focus settings.
const DB = 'omni-walls', ST = 'photos';
const cache = new Map(); // id -> {id, blob, url, fit, zoom, x, y, w, h}
let db = null;
const open = () => new Promise((res, rej) => { if (db) return res(db); const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id' }); r.onsuccess = () => { db = r.result; res(db); }; r.onerror = () => rej(r.error); });
const tx = async (mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction(ST, mode); const out = fn(t.objectStore(ST)); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); }); };
const hydrate = (r) => { cache.set(r.id, { ...r, url: URL.createObjectURL(r.blob) }); };
const rec = (m) => ({ id: m.id, blob: m.blob, fit: m.fit, zoom: m.zoom, x: m.x, y: m.y, w: m.w, h: m.h });
const dataToBlob = async (u) => (await fetch(u)).blob();

export async function loadWalls() {
  try {
    const all = await tx('readonly', s => s.getAll());
    (all || []).forEach(hydrate);
    // one-time migration from the early localStorage version (v2.2 to v2.4)
    const old = store.get('myWalls', null);
    if (old && old.length) {
      const idmap = {};
      for (let i = 0; i < old.length; i++) { const b = await dataToBlob(old[i]); const m = await saveBlob(b); idmap['my:' + i] = 'my:' + m.id; }
      store.set('myWalls', []);
      const cur = store.get('wallpaper', ''); if (idmap[cur]) store.set('wallpaper', idmap[cur]);
    }
  } catch (e) { /* IndexedDB unavailable: photos disabled, built-in wallpapers still work */ }
}
export const listPhotos = () => [...cache.values()].sort((a, b) => a.id - b.id);
export const getPhoto = (id) => cache.get(+id);
async function downscale(file, max = 1600) {
  const bmp = await (window.createImageBitmap ? createImageBitmap(file).catch(() => null) : null);
  let w, h, src;
  if (bmp) { w = bmp.width; h = bmp.height; src = bmp; }
  else { src = await new Promise((res, rej) => { const i = new Image(); const u = URL.createObjectURL(file); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = rej; i.src = u; }); w = src.naturalWidth; h = src.naturalHeight; }
  const k = Math.min(1, max / Math.max(w, h)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
  return { blob, w: c.width, h: c.height };
}
async function saveBlob(blob, dims) {
  let w = dims && dims.w, h = dims && dims.h;
  if (!w) { const d = await downscale(blob); blob = d.blob; w = d.w; h = d.h; }
  const id = (listPhotos().reduce((m, p) => Math.max(m, p.id), 0)) + 1;
  const m = { id, blob, fit: 'cover', zoom: 100, x: 50, y: 50, w, h };
  await tx('readwrite', s => s.put(rec(m))); hydrate(m); return cache.get(id);
}
export async function addPhoto(file) { const d = await downscale(file); return saveBlob(d.blob, d); }
export async function updatePhoto(id, patch) { const m = cache.get(+id); if (!m) return; Object.assign(m, patch); await tx('readwrite', s => s.put(rec(m))); }
export async function removePhoto(id) {
  const m = cache.get(+id); if (!m) return; URL.revokeObjectURL(m.url); cache.delete(+id); await tx('readwrite', s => s.delete(+id));
  const key = 'my:' + id; if (store.get('wallpaper', '') === key) store.set('wallpaper', 'aurora');
  const map = store.get('pageWallMap', {}) || {}; Object.keys(map).forEach(k => { if (map[k] === key) delete map[k]; }); store.set('pageWallMap', map);
}
export async function removeAllPhotos() { for (const p of listPhotos()) await removePhoto(p.id); }
export function photoCss(id, vw, vh) {
  const m = cache.get(+id); if (!m) return '';
  vw = vw || window.innerWidth; vh = vh || window.innerHeight;
  const pos = `${m.x}% ${m.y}%`;
  if (m.fit === 'contain') return `url("${m.url}") ${pos}/contain no-repeat, #05070f`;
  const sc = Math.max(vw / m.w, vh / m.h) * (m.zoom / 100);
  return `url("${m.url}") ${pos}/${Math.round(m.w * sc)}px ${Math.round(m.h * sc)}px no-repeat, #05070f`;
}
