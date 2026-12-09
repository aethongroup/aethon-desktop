/* Pre-deploy check for the Ramadan section's gating.
   Runs the real ramadan-ui.js in a stubbed DOM, with the clock shifted to
   four dates, and fails loudly if the section would show or hide wrongly.
   The section is invisible for most of the year, so this is the only thing
   that exercises it. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, 'ramadan-ui.js'), 'utf8');

function makeSandbox(isoNoon) {
  const target = new Date(isoNoon + 'T12:00:00').getTime();
  const RealDate = Date;
  class ShiftedDate extends RealDate {
    constructor(...a) {
      if (a.length) super(...a);
      else super(RealDate.now() + (target - RealDate.now()));
    }
    static now() { return RealDate.now() + (target - RealDate.now()); }
  }
  const el = () => ({
    innerHTML: '', innerText: '', textContent: '',
    querySelector: () => el(), querySelectorAll: () => [],
    addEventListener() {}, setAttribute() {}, getAttribute() { return null; },
    closest() { return null; }, remove() {}, classList: { add() {}, remove() {} }
  });
  const store = {};
  const sandbox = {
    Date: ShiftedDate,
    Intl,
    Math, JSON, console, parseInt, isNaN,
    window: {},
    document: {
      documentElement: { lang: 'ar', dataset: {} },
      getElementById: el, querySelector: el, querySelectorAll: () => [],
      addEventListener() {}, createElement: el
    },
    localStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; }
    },
    setTimeout, clearTimeout
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  return sandbox;
}

const CASES = [
  { iso: '2027-02-08', mode: 'ramadan', why: '1 Ramadan 1448' },
  { iso: '2027-02-01', mode: 'soon', days: 7, why: '24 Sha\'ban 1448' },
  { iso: '2027-02-14', mode: 'ramadan', why: '7 Ramadan 1448' },
  { iso: '2027-03-10', mode: 'hidden', why: '2 Shawwal 1448' },
  { iso: '2026-12-08', mode: 'hidden', why: '28 Jumada II 1448 (today)' },
  { iso: '2027-01-20', mode: 'hidden', why: '12 Sha\'ban 1448 (before the 15th)' }
];

let bad = 0;
for (const c of CASES) {
  const sb = makeSandbox(c.iso);
  const st = sb.window.MK_RAMADANUI.state();
  const card = sb.window.MK_RAMADANUI.homeCard();
  const okMode = st.mode === c.mode;
  const okDays = c.days === undefined || (st.n && st.n.days === c.days);
  const okCard = (c.mode === 'hidden') ? card === '' : card.length > 0;
  const pass = okMode && okDays && okCard;
  if (!pass) bad++;
  console.log((pass ? 'ok   ' : 'FAIL ') + c.iso + '  ' + c.why +
    '  mode=' + st.mode + (st.n ? ' days=' + st.n.days : '') +
    '  card=' + (card.length ? 'present' : 'empty') +
    (pass ? '' : '   <-- expected mode=' + c.mode + (c.days !== undefined ? ' days=' + c.days : '')));
}
if (bad) {
  console.error('\n' + bad + ' gating case(s) failed - do not deploy.');
  process.exit(1);
}
console.log('\nall gating cases pass');
