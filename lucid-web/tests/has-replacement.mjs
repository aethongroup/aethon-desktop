// The questions the stylesheets used to ask with :has(), and whether the script answers them the same way on
// every path that changes the answer. A WebView older than Chrome 105 refuses to parse a :has()
// selector, so the CSS cannot ask; the attributes have to be right on every open, close and minimise.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const HERE = dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(join(HERE, '..', 'index.html'), 'utf8');
const m = html.match(/\(function\(\)\{\s*function sync\(\)\{[\s\S]*?\}\)\(\);/);
if (!m) { console.log('FAIL: the sync script is not in index.html'); process.exit(1); }

// A DOM just big enough: the sync function only queries and sets attributes.
function el(tag, attrs = {}) {
  return { tag, attrs, children: [], get childElementCount() { return this.children.length; },
    setAttribute(k, v) { this.attrs[k] = String(v); }, removeAttribute(k) { delete this.attrs[k]; },
    hasAttribute(k) { return k in this.attrs; } };
}
let tree = { overlay: null, call: null, card: null, cards: [] };
const document = {
  body: el('body'),
  querySelector(sel) {
    if (sel.includes('.sheet')) return tree.overlay;
    if (sel.includes('.call-btn.live')) return tree.call;
    if (sel.includes('#otacard.up')) return tree.card;
    return null;
  },
  querySelectorAll(sel) { return sel === '.modal-card' ? tree.cards : []; },
  readyState: 'complete',
  addEventListener() {},
};
const window = {};
const fn = new Function('document', 'window', 'MutationObserver', 'setInterval', m[0].replace(/^\(function\(\)\{/, '').replace(/\}\)\(\);$/, ''));
const MO = function () { this.observe = () => {}; };
// The app exposes no handle on the sync function, on purpose: a gate that can call the thing it is judging
// is agreeing with itself. The IIFE returns it, which is how this harness gets it; nothing on the page can.
if (/window\.__lucidWinSync\s*=/.test(html)) { console.log('FAIL: the page exposes a forcing path for the state a gate judges'); process.exit(1); }
const sync = fn(document, window, MO, () => {});
if (typeof sync !== 'function') { console.log('FAIL: the script did not return its sync function'); process.exit(1); }

let pass = 0, fail = 0;
const check = (name, got, want) => { if (got === want) { console.log('PASS: ' + name); pass++; } else { console.log('FAIL: ' + name + ' got ' + got + ' want ' + want); fail++; } };

sync();
check('nothing open, nothing live, no cards: no attributes', document.body.hasAttribute('data-overlay'), false);
check('  and no call attribute', document.body.hasAttribute('data-call-live'), false);

tree.overlay = el('div'); sync();
check('a sheet is open: body says so', document.body.attrs['data-overlay'], 'open');
tree.overlay = null; sync();
check('the sheet is closed: the attribute is removed', document.body.hasAttribute('data-overlay'), false);

tree.call = el('button'); sync();
check('a call control is live: body says so', document.body.attrs['data-call-live'], '1');
tree.call = null; sync();
check('the call ends: the attribute is removed', document.body.hasAttribute('data-call-live'), false);

tree.card = el('div'); sync();
check('the update card is up: body says so', document.body.attrs['data-otacard-up'], '1');
tree.card = null; sync();
check('the card goes away: the attribute is removed', document.body.hasAttribute('data-otacard-up'), false);

const empty = el('div'), full = el('div'); full.children.push(el('p'));
tree.cards = [empty, full]; sync();
check('an empty card is marked', empty.attrs['data-empty'], '1');
check('a card with content is not', full.hasAttribute('data-empty'), false);
full.children.push(el('p')); sync();
check('a card that gains content keeps the mark off', full.hasAttribute('data-empty'), false);
empty.children.push(el('p')); sync();
check('a card that gains content loses the mark', empty.hasAttribute('data-empty'), false);

console.log(fail ? `FAIL: ${fail} of ${pass + fail}` : `PASS: all ${pass + fail} cases`);
process.exit(fail ? 1 : 0);
