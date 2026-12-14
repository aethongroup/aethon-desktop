// Proves tools/ui/two-press.js behaves, on an element-shaped fake, without a browser.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const here = path.dirname(new URL(import.meta.url).pathname);
const TP = require(path.join(here, 'two-press.js'));

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log(`PASS ${name}`); } else { fail++; console.log(`FAIL ${name}${extra ? ': ' + extra : ''}`); } };

const fake = (label = 'Delete') => ({
  id: 'del', textContent: label, title: '', dataset: {}, attrs: {},
  setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; },
  contains() { return false; }, addEventListener() {},
});

// 1. one press arms and runs nothing
let el = fake(), ran = 0;
let armed = TP.ask(el, 'Delete this?', () => ran++);
ok('first press arms, does not run', armed === false && ran === 0 && el.textContent === TP.AGAIN && el.attrs['aria-pressed'] === 'true');

// 2. the second press runs the action
armed = TP.ask(el, 'Delete this?', () => ran++);
ok('second press runs the action', armed === true && ran === 1);
ok('the label is restored after it runs', el.textContent === 'Delete' && !el.attrs['aria-pressed']);

// 3. two controls arm independently: arming one and confirming the other runs only the other's action
let a = fake('Delete'), b = fake('Rename'); b.id = 'ren';
let ranA = 0, ranB = 0;
TP.ask(a, 'q', () => ranA++);
TP.ask(b, 'q', () => ranB++);
TP.ask(b, 'q', () => ranB++);
ok('two controls arm independently', ranB === 1 && ranA === 0 && a.dataset.armKey === 'del' && b.textContent === 'Rename');

// 4. the arm expires
el = fake(); ran = 0;
TP.ask(el, 'q', () => ran++);
await new Promise(r => setTimeout(r, TP.ARM_MS + 50));
ok('the arm expires on its own', el.textContent === 'Delete' && !el.attrs['aria-pressed']);
TP.ask(el, 'q', () => ran++);
ok('after expiry the next press arms again instead of running', ran === 0 && el.textContent === TP.AGAIN);

// 5. the file itself never calls a blocked dialog
const src = fs.readFileSync(path.join(here, 'two-press.js'), 'utf8');
const calls = (src.match(/(^|[^.\w$])(confirm|alert|prompt)\s*\(/g) || []).length;
ok('the reference calls no confirm/alert/prompt', calls === 0, `${calls} found`);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
