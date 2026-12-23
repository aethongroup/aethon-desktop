import { ORBIT_MARK, ORBIT_FOR, layeredMark } from './icons-1b.js';
// Vector app icons: stroke paths on a 24 grid, drawn per app, rendered on gradient glass tiles.
// Since 2026-12-23 the grid wears the 1b pack (see icons-1b.js); the paths below are what the apps ORBIT has
// no mark for are drawn from, in the pack's own three-layer manner.
const P = {
  phone: '<path d="M6.6 3.5h3l1.4 4-2 1.4a11 11 0 005.1 5.1l1.4-2 4 1.4v3a2 2 0 01-2.2 2A15.5 15.5 0 014.6 5.7 2 2 0 016.6 3.5z"/>',
  msg: '<path d="M4 5.5h16a1.5 1.5 0 011.5 1.5v9A1.5 1.5 0 0120 17.5h-8l-5 3.5v-3.5H4A1.5 1.5 0 012.5 16V7A1.5 1.5 0 014 5.5z"/><path d="M7.5 10h9M7.5 13.5h5"/>',
  camera: '<path d="M4 8h3l1.5-2.5h7L17 8h3a1.5 1.5 0 011.5 1.5V18A1.5 1.5 0 0120 19.5H4A1.5 1.5 0 012.5 18V9.5A1.5 1.5 0 014 8z"/><circle cx="12" cy="13.5" r="3.8"/>',
  web: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  home: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 8l4 2.3v4.4L12 17l-4-2.3v-4.4z"/>',
  browser: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  files: '<path d="M3 7a2 2 0 012-2h4l2 2.5h8a2 2 0 012 2V17a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  world: '<circle cx="12" cy="12" r="6"/><ellipse cx="12" cy="12" rx="10" ry="3.8" transform="rotate(-24 12 12)"/>',
  identity: '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16.2c.7-1.6 2-2.3 3.2-2.3s2.5.7 3.2 2.3M14.5 10h4M14.5 13.5h3"/>',
  creator: '<path d="M4 15.5V6.5a2 2 0 012-2h7"/><path d="M13.6 20.4l6.4-6.4-2.6-2.6-6.4 6.4v2.6z"/>',
  market: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6.5a3 3 0 016 0V8"/>',
  store: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><path d="M17 13.5v7M13.5 17h7"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  about: '<path d="M3.4 11V3.4A7.7 7.7 0 0111 11z"/><path d="M13 3.4h7.7V11H13z"/><circle cx="7.2" cy="16.8" r="3.8"/><path d="M13 20.6V13a7.7 7.7 0 017.7 7.7z"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8.5 7.5h7M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"/>',
  notes: '<path d="M6 3h9l4 4v12a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2z"/><path d="M8 11h8M8 15h6"/>',
  drawer: '<circle cx="12" cy="12" r="3.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="8.2" stroke-opacity=".35" stroke-dasharray="1.4 3"/><g class="orbit"><circle cx="12" cy="3.8" r="2.2" fill="currentColor" stroke="none"/></g>',
  tv: '<rect x="3" y="5" width="18" height="12" rx="2.5"/><path d="M8 21h8M12 17v4M10.5 9.5l4 2-4 2z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 3h5M12 3v3"/>',
  convert: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  todo: '<rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M8 9l1.6 1.6L12.5 7.5M8 15l1.6 1.6 2.9-3.1M15 9h2M15 15h2"/>',
};
const G = {
  phone: ['#34d399', '#0b7a55'], msg: ['#a7f3d0', '#10b981'], camera: ['#3d5f52', '#14322a'], web: ['#f5c542', '#b8860b'],
  home: ['#34d399', '#0e9f6e'], browser: ['#2dd4bf', '#0f8f6e'], files: ['#f5c542', '#c98a10'],
  search: ['#6ee7b7', '#10b981'], world: ['#34d399', '#0a7a5a'], identity: ['#fbd96b', '#d69e1a'],
  creator: ['#f5c542', '#b9770e'], market: ['#4ade80', '#15803d'], store: ['#a3e635', '#3f9b2a'],
  settings: ['#7fb8a2', '#3e6b5a'], about: ['#5eead4', '#0d9488'], calc: ['#fcd34d', '#d97706'],
  drawer: ['#3d5f52', '#14322a'], notes: ['#fde68a', '#e0a82e'], clock: ['#6ee7b7', '#059669'], timer: ['#fbbf24', '#b45309'], convert: ['#2dd4bf', '#0f766e'], todo: ['#86efac', '#16a34a'], tv: ['#e8c15a', '#9a6b0a'],
};
export function iconSvg(id) {
  /* 1b FIRST: an app ORBIT has a mark for wears it exactly, and every other app is drawn in the same manner. */
  const orbitId = ORBIT_FOR[id];
  if (orbitId && ORBIT_MARK[orbitId]) return `<svg viewBox="0 0 24 24" aria-hidden="true">${ORBIT_MARK[orbitId]}</svg>`;
  const p = P[id] || P.home;
  /* The glyph carries the product's own colour, because the icon is the shape only: no plate, no
     rounded square, no backing card. Same stroke language as before, painted with the app's gradient. */
  const g = G[id] || G.home;
  const gid = 'ig-' + id;
  const lift = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
    const lum = (0.2126 * r + 0.7152 * gg + 0.0722 * b) / 255;
    if (lum < 0.42) { const k = (0.42 - lum) / (1 - lum) * 0.85; r = Math.round(r + (255 - r) * k); gg = Math.round(gg + (255 - gg) * k); b = Math.round(b + (255 - b) * k); }
    return '#' + [r, gg, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${layeredMark(p, g[1], lift(g[0]), g[0])}</svg>`;
}
export function iconTile(id, cls = '') {
  const g = G[id] || G.home;
  return `<span class="itile ${cls}" style="--g1:${g[0]};--g2:${g[1]}">${iconSvg(id)}</span>`;
}

// Marks: the same stroke language as the app tiles, used inline wherever a small
// icon is needed. Drawn here so no screen falls back to an emoji glyph.
const M = {
  folder: '<path d="M3 7.5a2 2 0 012-2h4l2 2.5h8a2 2 0 012 2V17a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
  clip: '<path d="M9.2 12.4l4.4-4.4a3 3 0 014.2 4.2l-7.8 7.8a4 4 0 01-5.7-5.7l8-8"/>',
  stage: '<path d="M4 17.5h16"/><path d="M7 17.5V9l5-4 5 4v8.5"/><circle cx="12" cy="11" r="2"/>',
  office: '<path d="M4 21V7l6-3v17"/><path d="M10 21V11l10-3v13"/><path d="M13 12.5h2M13 16h2M6.5 9h1M6.5 13h1"/>',
  lab: '<path d="M9.5 3h5M10 3v6L5.5 18a2 2 0 001.9 3h9.2a2 2 0 001.9-3L14 9V3"/><path d="M7.6 14.5h8.8"/>',
  gallery: '<rect x="3" y="4.5" width="18" height="14" rx="2.5"/><path d="M3 15.5l5-4 4 3 3-2 6 5"/><circle cx="8.6" cy="8.8" r="1.4"/>',
  library: '<path d="M4 4.5h4.5v15H4zM10.5 4.5h3.5v15h-3.5z"/><path d="M16.6 5.4l3.2.9-3.6 13.6-3.1-.8z"/>',
  workshop: '<path d="M14.4 4.2l5.4 5.4-3 3-5.4-5.4z"/><path d="M11 7.6L4 14.6V20h5.4l7-7"/>',
  arena: '<ellipse cx="12" cy="8" rx="8" ry="4"/><path d="M4 8v6.2c0 2.2 3.6 4 8 4s8-1.8 8-4V8"/>',
  campus: '<path d="M2.5 9L12 4l9.5 5L12 14z"/><path d="M6.5 11.8v4.7c0 1.7 2.5 3 5.5 3s5.5-1.3 5.5-3v-4.7"/>',
  site: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3.2 3.6 3.2 14.4 0 18M12 3c-3.2 3.6-3.2 14.4 0 18"/>',
  web: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  app: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  note: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 11.5h7M9 15.5h5"/>',
  task: '<rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M8 9l1.6 1.6L12.5 7.5M8 15l1.6 1.6 2.9-3.1M15 9h2M15 15h2"/>',
  store: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><path d="M17 13.5v7M13.5 17h7"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7.5h7M8.5 12h2M13.5 12h2M8.5 16.5h2M13.5 16.5h2"/>',
  device: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.6"/><path d="M10.5 5.5h3"/><circle cx="12" cy="18" r="1"/>',
  home: '<path d="M4 11l8-7 8 7"/><path d="M6.5 9.6V20h11V9.6"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14.5 5.5l4 4"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>',
  pin: '<path d="M12 3.5l1.2 5.2 4.3 1.8-4.3 1.8L12 17.5l-1.2-5.2L6.5 10.5l4.3-1.8z"/><path d="M12 17.5V21"/>',
  star: '<path d="M12 4l2.4 5.2 5.6.6-4.2 3.8 1.2 5.4L12 16.2 7 19l1.2-5.4L4 9.8l5.6-.6z"/>',
  refresh: '<path d="M20 12a8 8 0 11-2.4-5.7"/><path d="M20 4.5V9h-4.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  bookmark: '<path d="M7 3.5h10v17l-5-3.6-5 3.6z"/>',
  bell: '<path d="M6.5 10a5.5 5.5 0 0111 0c0 4 1.5 5.5 1.5 5.5H5S6.5 14 6.5 10z"/><path d="M10 19a2 2 0 004 0"/>',
  bolt: '<path d="M13.5 2.5L6 13.5h5l-1 8 7.5-11h-5z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M4.5 7.6l2.6 1.5M16.9 14.9l2.6 1.5M4.5 16.4l2.6-1.5M16.9 9.1l2.6-1.5"/>',
  map: '<path d="M9 4.5L3.5 6.8v13L9 17.5l6 2.3 5.5-2.3v-13L15 6.8z"/><path d="M9 4.5v13M15 6.8v13"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="M4 17l5-4.5 4 3.2 3-2.4 4 3.4"/>',
  chat: '<path d="M4 5.5h16v11H9l-5 4z"/>',
  cart: '<path d="M3 4.5h2.5l2.2 10h10l2-7H6"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
  idcard: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><circle cx="8.5" cy="11" r="2"/><path d="M5.5 16c.8-1.6 4.4-1.6 6 0M13.5 10h5M13.5 13.5h3.5"/>',
  package: '<path d="M12 3l8 4.2v9.6L12 21l-8-4.2V7.2z"/><path d="M4 7.2l8 4.3 8-4.3M12 11.5V21"/>',
  tool: '<path d="M14.5 4.5a4.5 4.5 0 00-4 6.6L4 17.6 6.4 20l6.5-6.5a4.5 4.5 0 006.6-4l-3 1.6-2.6-2.6z"/>',
  warning: '<path d="M12 4l8.5 15h-17z"/><path d="M12 9.5v4.2M12 16.6v.2"/>',
  history: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3.2 2"/>',
  spark: '<path d="M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z"/>',
  world: '<circle cx="12" cy="12" r="6"/><ellipse cx="12" cy="12" rx="10" ry="3.8" transform="rotate(-24 12 12)"/>',
  identity: '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16.2c.7-1.6 2-2.3 3.2-2.3s2.5.7 3.2 2.3M14.5 10h4M14.5 13.5h3"/>',
  creator: '<path d="M4 15.5V6.5a2 2 0 012-2h7"/><path d="M13.6 20.4l6.4-6.4-2.6-2.6-6.4 6.4v2.6z"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  about: '<path d="M3.4 11V3.4A7.7 7.7 0 0111 11z"/><path d="M13 3.4h7.7V11H13z"/><circle cx="7.2" cy="16.8" r="3.8"/><path d="M13 20.6V13a7.7 7.7 0 017.7 7.7z"/>',
  notes: '<path d="M6 3h9l4 4v12a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2z"/><path d="M8 11h8M8 15h6"/>',
  tv: '<rect x="3" y="5" width="18" height="12" rx="2.5"/><path d="M8 21h8M12 17v4M10.5 9.5l4 2-4 2z"/>',
  timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 3h5M12 3v3"/>',
  convert: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  todo: '<rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M8 9l1.6 1.6L12.5 7.5M8 15l1.6 1.6 2.9-3.1M15 9h2M15 15h2"/>',
  // A dial with a pointer: the program that owns the switches, drawn differently from Settings
  // (workshop) and from Network (web) so three control-ish screens are not one picture.
  system: '<circle cx="12" cy="12" r="7.6"/><path d="M12 12l3.6-3.6"/><path d="M12 4.4v1.8M19.6 12h-1.8M12 19.6v-1.8M4.4 12h1.8"/>',
  accounts: '<circle cx="9" cy="9" r="3"/><path d="M3.5 19c.9-3.2 3-4.6 5.5-4.6s4.6 1.4 5.5 4.6"/><circle cx="17" cy="8" r="2.2"/><path d="M14.6 13.2c2.4-.6 5 .6 5.9 3.4"/>',
  cloud: '<path d="M7.6 18a4 4 0 01-.4-8 5.5 5.5 0 0110.6 1.2A3.6 3.6 0 0117 18z"/><circle cx="12" cy="11.4" r="1.5"/><path d="M9.7 15.4c.5-1.2 1.3-1.8 2.3-1.8s1.8.6 2.3 1.8"/>',
};
/* The eight system apps used to fall back to the same hexagon. Each now draws its own tool. */
Object.assign(P, {
  system: '<circle cx="12" cy="12" r="8.5"/><path d="M12 12l4.2-3"/><circle cx="12" cy="12" r="1.4"/><path d="M12 3.5v2M20.5 12h-2M12 20.5v-2M3.5 12h2"/>',
  network: '<circle cx="12" cy="5.5" r="2.4"/><circle cx="5.5" cy="17" r="2.4"/><circle cx="18.5" cy="17" r="2.4"/><path d="M10.6 7.6L7 14.9M13.4 7.6L17 14.9M8 17h8"/>',
  packages: '<rect x="4" y="9.5" width="10.5" height="10.5" rx="2.6"/><path d="M14.5 7.2a5 5 0 013.9 5.6"/><path d="M18.9 8.2v4.6h-4.6"/>',
  developer: '<path d="M14.5 4.5a4.5 4.5 0 00-4 6.6L4 17.6 6.4 20l6.5-6.5a4.5 4.5 0 006.6-4l-3 1.6-2.6-2.6z"/>',
  runtime: '<rect x="3.6" y="8" width="16.8" height="11" rx="2.8" stroke-dasharray="3 2.4"/><path d="M7 4.8h10"/><path d="M10.6 11.6l4.2 2.3-4.2 2.3z"/>',
  marketplace: '<path d="M3.5 9.5h17L19 4.5H5z"/><path d="M5.5 9.5V20h13V9.5"/><path d="M9.5 20v-5.5h5V20"/>',
  accounts: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19c.6-3.2 2.8-4.8 5.5-4.8S14 15.8 14.6 19"/><path d="M15.5 5.6a3 3 0 010 5.6M17 14.6c2 .5 3.2 2.1 3.5 4.4"/>',
  cloud: '<path d="M7.6 18a4 4 0 01-.4-8 5.5 5.5 0 0110.6 1.2A3.6 3.6 0 0117 18z"/><circle cx="12" cy="11.4" r="1.5"/><path d="M9.7 15.4c.5-1.2 1.3-1.8 2.3-1.8s1.8.6 2.3 1.8"/>',
});
Object.assign(G, {
  system: ['#6ee7b7', '#0f766e'], network: ['#34d399', '#0b7a55'], packages: ['#fbbf24', '#b45309'],
  developer: ['#fcd34d', '#c98a10'], runtime: ['#5eead4', '#0d9488'], marketplace: ['#a3e635', '#3f9b2a'],
  accounts: ['#a7f3d0', '#059669'], cloud: ['#7fb8a2', '#2f5d4e'],
});
const KIND = { community: 'campus', education: 'campus', commerce: 'gallery', entertainment: 'stage', science: 'lab' };
/* Every place that used to print an app's icon field as text goes through here instead. A field that names a
   glyph in this file renders as that glyph, in the same stroke language as the tiles; anything else (an image
   URL, a name this file does not draw yet) is returned empty so the caller can keep what it had. An emoji is
   drawn by the operating system's font, so the same tile is a different picture on Windows, macOS, Android and
   each Linux desktop, and none of those pictures is ours. */
export function glyph(name) {
  if (M[name]) return mark(name);
  /* A tile glyph is drawn in the same family, so a name the tile set owns renders here too instead of
     printing the name as text. */
  const p = P[name];
  if (!p) return '';
  return `<svg class="mk" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}
export function mark(name, cls = '') {
  const p = M[name] || M[KIND[name]] || M.app;
  return `<svg class="mk ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}
