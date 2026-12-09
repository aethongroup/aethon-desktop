// An app id written into a screen is a reference to the registry. When the registry drops that app the
// reference does not become a dead link, it throws, and the screen that owned it renders blank: the
// Browser start page did exactly that when the standalone Market app was removed, reading
// APPS['market'].nameKey out of a hardcoded row. This guard makes the class impossible to ship.
// It reads the registry keys from src/main.js and fails on any literal app id in src/ that the
// registry does not carry, so the check cannot go stale the way a hand-maintained list would.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../src/', import.meta.url).pathname;
const main = readFileSync(join(root, 'main.js'), 'utf8');
const block = main.slice(main.indexOf('const APPS'), main.indexOf('window.__omni.core'));
const ids = new Set([...block.matchAll(/^\s{2}([a-zA-Z0-9_]+):\s*\{/gm)].map(m => m[1]));
// Ids the registry adds at runtime from the applet table, plus the home screen itself.
const RUNTIME = new Set(['home']);

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.js')) files.push(p);
  }
})(root);

const bad = [];
for (const f of files) {
  const s = readFileSync(f, 'utf8');
  for (const m of s.matchAll(/APPS\[['"]([a-zA-Z0-9_]+)['"]\]/g)) {
    const id = m[1];
    if (ids.has(id) || RUNTIME.has(id)) continue;
    bad.push(`${f.replace(root, 'src/')}: APPS['${id}'] is not in the app registry`);
  }
}
if (bad.length) {
  console.error('app-id guard FAILED: a screen references an app the registry does not have');
  for (const b of bad) console.error('  ' + b);
  process.exit(1);
}
console.log(`app-id guard: ${files.length} source files reference only registered apps (${ids.size} ids)`);
