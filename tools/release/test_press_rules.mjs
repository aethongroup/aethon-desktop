// The press rules, run against the real PRESS_JS and a fake DOM, because the bug they just had was a rule and
// not a device: the want was compared to a lowercased label without being lowercased itself, so "Templates"
// never matched "templates" and every capitalised control on the console was unreachable. A Python mirror of
// the rules cannot catch that - it lowercases both sides by construction. This evaluates the JavaScript the
// device runs.
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('./ident-webview.py', import.meta.url), 'utf8');
const m = src.match(/PRESS_JS = """([\s\S]*?)"""/);
if (!m) { console.error('FAIL: PRESS_JS not found in ident-webview.py'); process.exit(1); }
const template = m[1];

function run(labels, wantLabel) {
  const els = labels.map(text => ({
    tagName: 'BUTTON', textContent: text, value: '', title: '', offsetParent: {},
    getBoundingClientRect: () => ({ width: 80, height: 30 }),
    getAttribute: () => null,
    scrollIntoView: () => {},
    click: () => { clicked.push(text); },
  }));
  const clicked = [];
  globalThis.document = { querySelectorAll: () => els };
  const js = template.replace('%s', JSON.stringify(wantLabel));
  return { result: eval(js), clicked };
}

let bad = 0;
const want = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`);
  if (!ok) bad++;
};

// 1. The 02:30 failure, exactly as the device reported it: the tab buttons carry the names with their
//    capitals, and the press asks for one of them.
const tabs = ['Workflows', 'Templates', 'Nodes', 'Dashboard', 'Runs', 'Approvals', 'Data', 'Audit'];
let r = run(tabs, 'Templates');
want('a capitalised tab is pressed by its own name', r.result.ok === true && r.clicked[0] === 'Templates',
     JSON.stringify(r.result));

// 2. The request may come in either case, so both directions have to work.
r = run(['templates', 'nodes'], 'Templates');
want('a lowercased label answers a capitalised request', r.result.ok === true, JSON.stringify(r.result));

// 3. A control that is not there is still a refusal, and the refusal says what the page offers - the rule that
//    keeps a near-match from producing a verdict about the wrong screen.
r = run(tabs, 'Runs on this device');
want('a missing label is refused, and the refusal lists the page',
     r.result.ok === false && /page offers/.test(r.result.reason || ''), JSON.stringify(r.result));

// 4. A tab with a count still answers, by the short-tail rule.
r = run(['Templates 12', 'Nodes'], 'Templates');
want('a tab with a short tail is pressed', r.result.ok === true && /short tail/.test(r.result.rule || ''),
     JSON.stringify(r.result));

console.log(`press rules: ${bad} failure(s)`);
process.exit(bad === 0 ? 0 : 1);
