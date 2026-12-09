// Extract translatable strings: t('...') calls in src plus HTML data-t attributes.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'fs';
import { join } from 'path';

const strings = new Set();
function scan(file) {
  const src = readFileSync(file, 'utf8');
  const re = /\bt\(\s*'((?:[^'\\]|\\.)*)'/g;
  let m;
  while ((m = re.exec(src))) strings.add(m[1].replace(/\\'/g, "'"));
  // key literals passed to t() indirectly (nameKey:, descKey:, titleKey:, bodyKey:)
  const re2 = /(?:nameKey|descKey|titleKey|bodyKey):\s*'((?:[^'\\]|\\.)*)'/g;
  while ((m = re2.exec(src))) strings.add(m[1].replace(/\\'/g, "'"));
}
function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.js')) scan(p);
  }
}
walk('src');
const html = readFileSync('public/index.html', 'utf8');
for (const m of html.matchAll(/data-t="([^"]+)"/g)) strings.add(m[1]);

const list = [...strings].sort();
// extras: map values used through t() indirectly
for (const e of ['App', 'World', 'File', 'Address', 'Aurora (default)', 'Deep Space', 'Dune',
  'A space in CORTEX.', 'Opening app…']) list.includes(e) || list.push(e);
const DATA_STRINGS = [
  'CORTEX Notes', 'CORTEX Weather', 'CORTEX Player',
  'A lightweight notes app package.', 'A weather dashboard package.', 'A local media player package.',
  'Initialized', 'Online', 'Offline', 'Connection changed', 'Task queued', 'Task completed',
  'Task retry', 'Task cancelled', 'Task abandoned', 'Task not confirmed', 'Queue processed',
  'Queue full', 'History cleared', 'Already processing', 'Duplicate task', 'Invalid task',
  'Change',
  'Web pages plus the CORTEX Network directory.', 'Your files, kept on this device.',
  'Search apps, worlds, files, notes and tasks.', '2D maps, the 3D world, places and portals.',
  'Your cortex:// identity and profile.', 'Build a space from a template and get a shareable address.',
  'Templates and the Freemium plans preview.', 'Play your own M3U or JSON playlists.',
  'Language, appearance, layout, permissions and data.', 'What CORTEX is, version, credits and the app list.',
  'Processes, memory, storage, backups and recovery.', 'Connection status, request queue and diagnostics.',
  'Installed packages, updates and rollback history.', 'App manifests, starter projects and validation.',
  'Run developer HTML in an isolated sandbox and manage sessions.',
  'Local listings: submit, review, install and rate.', 'Local publisher profiles for projects and listings.',
  'Cloud endpoint, sign-in, devices and sync.',
  'Apps you can install', 'System apps — always available',
  'These ship with CORTEX and stay on the device. They cannot be removed.', 'Built in',
  'Gallery', 'Library', 'Workshop', 'Avatar', 'Playlist format example',
  'This page is outside CORTEX. It opens in a separate, sandboxed browser window.',
  'Genesis Plaza', 'Digital Souk',
  'Auto', 'Classic', 'Orbit', 'Lanes', 'Deck', 'Mosaic', 'Carousel', 'Panels',
  'Core', 'Resources', 'Kernel', 'Security', 'Processes', 'Memory', 'Storage', 'Recovery',
  'All apps on home', 'Only my picked apps', 'Drawer only',
  'Bottom', 'Top', 'Vertical', 'Horizontal pages', 'Off', 'Different on each page', 'My choice per page', 'Slideshow',
  'Slide', 'Cube', 'Fade', 'Zoom', 'Cards', 'Wave',
  'Fill', 'Fit', 'Desktop', 'Small', 'Large', 'Pill', 'Side bar', 'Ring',
  'Internet', 'Bluetooth', 'Airplane', 'Hotspot', 'Do not disturb', 'Display',
  'Campus',
  'Emerald Gold', 'Aurora Glass', 'Midnight Neon', 'Light Frost', 'Sunset', 'Forest', 'Ocean', 'AMOLED Black',
  'Sakura', 'Crimson Arena', 'Royal Gold', 'Mint Fresh', 'Lavender', 'Graphite', 'Cyber Yellow',
  'Desert Sand', 'Arctic Blue'
];
for (const d of DATA_STRINGS) list.includes(d) || list.push(d);
list.sort();
writeFileSync('i18n-src.json', JSON.stringify(list, null, 1));
console.log(list.length, 'strings extracted');
