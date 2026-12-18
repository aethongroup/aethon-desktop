import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(process.argv[2] || new URL('../src/063-console_default.mjs', import.meta.url), 'utf8');
const boot = source.match(/<script>([^<]*localStorage\.getItem\("sx-theme"\)[^<]*)<\/script><style>/)?.[1];
const toggle = source.match(/<script>(document\.getElementById\('thm'\)\.onclick=[^<]*)<\/script>/)?.[1];
assert.ok(boot && toggle, 'run the actual theme scripts, with migration before the first style block');

function open(saved, prefersLight, denied = false) {
  const root = new Map(), button = {}, meta = { content: '#06070d' };
  let stored = saved;
  const localStorage = {
    getItem() { if (denied) throw Error('storage denied'); return stored; },
    setItem(key, next) { if (denied) throw Error('storage denied'); assert.equal(key, 'sx-theme'); stored = next; },
  };
  const document = {
    documentElement: { setAttribute: (k, v) => root.set(k, v), getAttribute: k => root.get(k) },
    getElementById: () => button, querySelector: () => meta,
  };
  const ctx = vm.createContext({ localStorage, matchMedia: () => ({ matches: prefersLight }), document });
  vm.runInContext(boot, ctx);
  const rendered = () => root.get('data-theme');
  const barColor = () => meta.content;
  const first = rendered();
  vm.runInContext(toggle, ctx);
  return { first, rendered, barColor, stored: () => stored, click: () => button.onclick() };
}

for (const [saved, osLight, result, denied] of [
  ['aurora', true, 'dark'], ['aurora-light', false, 'light'],
  ['dark', true, 'dark'], ['light', false, 'light'],
  [null, true, 'light'], [null, false, 'dark'], ['unexpected', true, 'light'],
  [null, false, 'dark', true], [null, true, 'light', true],
]) {
  const t = open(saved, osLight, denied);
  const opposite = result === 'light' ? 'dark' : 'light';
  assert.equal(t.first, result, `pre-style appearance for ${saved} / OS light ${osLight}`);
  assert.equal(t.barColor(), result === 'light' ? '#f4f6fc' : '#06070d');
  if (!denied && saved?.startsWith('aurora')) assert.equal(t.stored(), result, 'persist migrated preference');
  for (const expected of [opposite, result, opposite, result]) {
    t.click();
    assert.equal(t.rendered(), expected);
    assert.equal(t.barColor(), expected === 'light' ? '#f4f6fc' : '#06070d');
    if (!denied) assert.equal(t.stored(), expected);
  }
}
console.log('PASS: pre-style Dark and Light migration, system fallback, theme bar, persistence and two-state toggle');
