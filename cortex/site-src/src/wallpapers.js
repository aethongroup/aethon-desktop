import { store } from './store.js';
import { listPhotos, photoCss } from './mywalls.js';
// Original wallpapers, generated in code (CSS gradients + procedural SVG). No third-party images.
const svg = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' preserveAspectRatio='xMidYMid slice'>${body}</svg>`)}") center/cover no-repeat`;
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const lin = (id, a, b, x2 = 0, y2 = 1) => `<linearGradient id='${id}' x1='0' y1='0' x2='${x2}' y2='${y2}'><stop offset='0' stop-color='${a}'/><stop offset='1' stop-color='${b}'/></linearGradient>`;
function poly(c1, c2, seed) {
  const r = rng(seed), W = 360, H = 640, cols = 7, rows = 12, pts = [];
  for (let j = 0; j <= rows; j++) { pts.push([]); for (let i = 0; i <= cols; i++) pts[j].push([i * W / cols + (i && i < cols ? (r() - .5) * 40 : 0), j * H / rows + (j && j < rows ? (r() - .5) * 40 : 0)]); }
  let o = `<defs>${lin('g', c1, c2, 1, 1)}</defs><rect width='${W}' height='${H}' fill='url(#g)'/>`;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = pts[j][i], b = pts[j][i + 1], c = pts[j + 1][i], d = pts[j + 1][i + 1];
    o += `<polygon points='${a} ${b} ${c}' fill='#fff' fill-opacity='${(r() * .14).toFixed(3)}'/><polygon points='${b} ${d} ${c}' fill='#000' fill-opacity='${(r() * .16).toFixed(3)}'/>`; }
  return svg(W, H, o);
}
function waves(c1, c2, c3) {
  let o = `<defs>${lin('g', c1, c2)}</defs><rect width='360' height='640' fill='url(#g)'/>`;
  for (let k = 0; k < 6; k++) { const y = 300 + k * 55; o += `<path d='M0 ${y} C 90 ${y - 50} 180 ${y + 50} 270 ${y - 10} S 340 ${y - 30} 360 ${y} V640 H0Z' fill='${c3}' fill-opacity='${(.12 + k * .08).toFixed(2)}'/>`; }
  return svg(360, 640, o);
}
function mountains(sky1, sky2, m, sun) {
  let o = `<defs>${lin('g', sky1, sky2)}</defs><rect width='360' height='640' fill='url(#g)'/><circle cx='250' cy='250' r='30' fill='${sun}' fill-opacity='.75'/>`;
  const cols = [m[0], m[1], m[2]]; const r = rng(7);
  cols.forEach((c, k) => { let d = `M0 640 L0 ${380 + k * 70}`; let x = 0; while (x < 360) { x += 40 + r() * 40; d += ` L${x.toFixed(0)} ${(330 + k * 70 + r() * 90 - 40).toFixed(0)}`; } d += ' L360 640Z'; o += `<path d='${d}' fill='${c}'/>`; });
  return svg(360, 640, o);
}
function city(sky1, sky2, bld, win) {
  const r = rng(11); let o = `<defs>${lin('g', sky1, sky2)}</defs><rect width='360' height='640' fill='url(#g)'/>`;
  for (let i = 0; i < 40; i++) o += `<circle cx='${r() * 360}' cy='${r() * 300}' r='${(r() * 1.3).toFixed(1)}' fill='#fff' fill-opacity='${(.3 + r() * .6).toFixed(2)}'/>`;
  let x = 0; while (x < 360) { const w = 22 + r() * 34, h = 120 + r() * 260; o += `<rect x='${x}' y='${640 - h}' width='${w}' height='${h}' fill='${bld}'/>`; for (let yy = 640 - h + 10; yy < 630; yy += 14) for (let xx = x + 5; xx < x + w - 6; xx += 9) if (r() > .55) o += `<rect x='${xx}' y='${yy}' width='4' height='6' fill='${win}' fill-opacity='.85'/>`; x += w + 2; }
  return svg(360, 640, o);
}
function hex(c1, c2, stroke) {
  let o = `<defs>${lin('g', c1, c2, 1, 1)}</defs><rect width='360' height='640' fill='url(#g)'/>`; const s = 34, h = s * Math.sqrt(3);
  for (let row = -1; row < 22; row++) for (let col = -1; col < 9; col++) { const cx = col * s * 1.5, cy = row * h / 2 + (col % 2 ? h / 2 : 0) * 0; const y = cy + (col % 2 ? h / 2 : 0); o += `<polygon points='${[0, 1, 2, 3, 4, 5].map(k => (cx + s * .92 * Math.cos(k * Math.PI / 3)).toFixed(1) + ',' + (y + row * h / 2 * 0 + s * .92 * Math.sin(k * Math.PI / 3)).toFixed(1)).join(' ')}' fill='none' stroke='${stroke}' stroke-opacity='.18'/>`; }
  return svg(360, 640, o);
}
function pitch() {
  let o = `<defs>${lin('g', '#0d5a2a', '#063d1c')}<radialGradient id='f' cx='.5' cy='0' r='.9'><stop offset='0' stop-color='#fff' stop-opacity='.35'/><stop offset='1' stop-color='#fff' stop-opacity='0'/></radialGradient></defs><rect width='360' height='640' fill='url(#g)'/>`;
  for (let i = 0; i < 12; i++) if (i % 2) o += `<rect y='${i * 53.3}' width='360' height='53.3' fill='#fff' fill-opacity='.05'/>`;
  o += `<g fill='none' stroke='#fff' stroke-opacity='.55' stroke-width='2'><rect x='24' y='40' width='312' height='560'/><path d='M24 320H336'/><circle cx='180' cy='320' r='54'/><rect x='95' y='40' width='170' height='70'/><rect x='95' y='530' width='170' height='70'/></g><rect width='360' height='640' fill='url(#f)'/>`;
  return svg(360, 640, o);
}
function arena() {
  let o = `<defs>${lin('g', '#12040a', '#3a0a18')}<linearGradient id='b' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#ff2d55'/><stop offset='1' stop-color='#9b0f2b'/></linearGradient></defs><rect width='360' height='640' fill='url(#g)'/>`;
  o += `<polygon points='0,120 360,0 360,140 0,260' fill='url(#b)' fill-opacity='.9'/><polygon points='0,300 360,180 360,230 0,350' fill='#fff' fill-opacity='.9'/><polygon points='0,380 360,260 360,420 0,540' fill='url(#b)' fill-opacity='.55'/>`;
  for (let i = 0; i < 5; i++) o += `<polygon points='${40 + i * 70},0 ${i * 70},640 ${80 + i * 70},640' fill='#fff' fill-opacity='.03'/>`;
  return svg(360, 640, o);
}
function rays(c1, c2, ray) {
  let o = `<defs><radialGradient id='g' cx='.5' cy='.35' r='.9'><stop offset='0' stop-color='${c1}'/><stop offset='1' stop-color='${c2}'/></radialGradient></defs><rect width='360' height='640' fill='url(#g)'/>`;
  for (let i = 0; i < 18; i++) { const a = i * Math.PI / 9, b = a + .1; o += `<polygon points='180,224 ${180 + 900 * Math.cos(a)},${224 + 900 * Math.sin(a)} ${180 + 900 * Math.cos(b)},${224 + 900 * Math.sin(b)}' fill='${ray}' fill-opacity='.1'/>`; }
  return svg(360, 640, o);
}
function stars(a, b) {
  const r = rng(5); let o = `<defs><radialGradient id='n1' cx='.3' cy='.3' r='.6'><stop offset='0' stop-color='${a}' stop-opacity='.7'/><stop offset='1' stop-color='${a}' stop-opacity='0'/></radialGradient><radialGradient id='n2' cx='.75' cy='.7' r='.6'><stop offset='0' stop-color='${b}' stop-opacity='.6'/><stop offset='1' stop-color='${b}' stop-opacity='0'/></radialGradient></defs><rect width='360' height='640' fill='#05030f'/><rect width='360' height='640' fill='url(#n1)'/><rect width='360' height='640' fill='url(#n2)'/>`;
  for (let i = 0; i < 110; i++) o += `<circle cx='${(r() * 360).toFixed(0)}' cy='${(r() * 640).toFixed(0)}' r='${(r() * 1.4 + .2).toFixed(1)}' fill='#fff' fill-opacity='${(.3 + r() * .7).toFixed(2)}'/>`;
  return svg(360, 640, o);
}
function synth() {
  let o = `<defs>${lin('g', '#1a0638', '#ff2e93')}</defs><rect width='360' height='640' fill='url(#g)'/><circle cx='180' cy='330' r='90' fill='#ffd25b' fill-opacity='.9'/><rect y='400' width='360' height='240' fill='#12031f'/>`;
  for (let i = 0; i < 14; i++) o += `<path d='M${180 + (i - 7) * 8} 400 L${180 + (i - 7) * 90} 640' stroke='#ff5bd1' stroke-opacity='.7'/>`;
  for (let i = 1; i < 9; i++) o += `<path d='M0 ${400 + i * i * 3.7} H360' stroke='#ff5bd1' stroke-opacity='.6'/>`;
  return svg(360, 640, o);
}
const mesh = (a, b, c, d) => `radial-gradient(60% 45% at 15% 10%, ${a}, transparent 70%), radial-gradient(55% 40% at 90% 25%, ${b}, transparent 70%), radial-gradient(60% 45% at 20% 95%, ${c}, transparent 70%), radial-gradient(50% 40% at 95% 90%, ${d}, transparent 70%), #0a0a14`;

export const WALLPAPERS = [
  ['mesh-sunrise', 'Sunrise mesh', 'Gradients', mesh('#ff9a5b', '#ff4f81', '#6a3cff', '#ffd25b')],
  ['mesh-lagoon', 'Lagoon mesh', 'Gradients', mesh('#00d4ff', '#2a6bff', '#00c9a7', '#7a4bff')],
  ['mesh-orchid', 'Orchid mesh', 'Gradients', mesh('#c04bff', '#ff6fa8', '#3c3cff', '#00d4ff')],
  ['mesh-ember', 'Ember mesh', 'Gradients', mesh('#ff3d00', '#ffb300', '#8e0e2c', '#ff6f00')],
  ['mesh-mint', 'Mint mesh', 'Gradients', mesh('#2fe0b4', '#9bff7a', '#0b8fd6', '#00b894')],
  ['mesh-night', 'Night mesh', 'Gradients', mesh('#1f2a7a', '#5b2a86', '#0b4d6b', '#2a1a5e')],
  ['poly-blue', 'Low poly blue', 'Geometric', poly('#0a3a8a', '#14c8b4', 3)],
  ['poly-rose', 'Low poly rose', 'Geometric', poly('#8a0a4a', '#ff7a45', 9)],
  ['poly-violet', 'Low poly violet', 'Geometric', poly('#2a0a6a', '#c04bff', 21)],
  ['hex-cyan', 'Hex grid', 'Geometric', hex('#04152e', '#0a6cff', '#7fdcff')],
  ['hex-gold', 'Hex gold', 'Geometric', hex('#1a1205', '#8a5a00', '#ffd25b')],
  ['waves-blue', 'Waves', 'Geometric', waves('#0a2a6a', '#14c8b4', '#fff')],
  ['waves-sunset', 'Sunset waves', 'Geometric', waves('#4a0a5a', '#ff7a45', '#fff')],
  ['mount-dusk', 'Mountains dusk', 'Landscapes', mountains('#2a1a5e', '#ff7a8a', ['#4a2a6a', '#2a1a4a', '#150a2a'], '#ffd9a0')],
  ['mount-ice', 'Mountains ice', 'Landscapes', mountains('#0a2a5a', '#9fd8ff', ['#5a86b8', '#2e5a8a', '#12304f'], '#fff')],
  ['dunes', 'Desert', 'Landscapes', mountains('#3a1a0a', '#ffb347', ['#c8742a', '#8a4a1a', '#4a2a0a'], '#fff2c0')],
  ['city-night', 'City night', 'Landscapes', city('#0a0a2a', '#3a1a6a', '#0a0a1a', '#ffd25b')],
  ['city-cyan', 'City neon', 'Landscapes', city('#02121f', '#0a4a6a', '#03080f', '#7fffff')],
  ['pitch', 'Match night pitch', 'Sports', pitch()],
  ['arena', 'Arena (red and white)', 'Sports', arena()],
  ['victory', 'Victory rays', 'Sports', rays('#ffcf4d', '#4a2a00', '#fff')],
  ['rays-blue', 'Blue rays', 'Sports', rays('#4aa8ff', '#031a3a', '#fff')],
  ['nebula', 'Nebula', 'Space', stars('#7a4bff', '#ff4f81')],
  ['nebula-blue', 'Deep nebula', 'Space', stars('#0a6cff', '#00d4ff')],
  ['galaxy', 'Galaxy', 'Space', 'conic-gradient(from 200deg at 50% 45%, #05030f, #3a1a8a, #ff4f81, #05030f 40%, #0a6cff, #05030f)'],
  ['synth', 'Synthwave', 'Retro', synth()],
  ['stripes', 'Diagonal stripes', 'Retro', 'repeating-linear-gradient(135deg, #14c8b4 0 40px, #0a6cff 40px 80px, #7a4bff 80px 120px)'],
];
export const myWalls = () => listPhotos();
export function allWallIds() { return [...WALLPAPERS.map(w => w[0]), ...listPhotos().map(p => 'my:' + p.id)]; }
export function wallCss(id) {
  if (typeof id === 'string' && id.startsWith('my:')) return photoCss(id.slice(3));
  const w = WALLPAPERS.find(x => x[0] === id); return w ? w[3] : '';
}
