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

// 5. The card press, which is what the 03:04 run crashed on: the heading elements were mapped through norm()
//    instead of their text, so norm() got an element and called .replace on it. This drives the real
//    PRESS_IN_CARD_JS against a fake card, so that class of mistake fails here instead of on a device.
const cardSrc = src.match(/PRESS_IN_CARD_JS = """([\s\S]*?)"""/);
if (!cardSrc) { console.error('FAIL: PRESS_IN_CARD_JS not found'); process.exit(1); }

function runCard(cards, cardName, btnLabel) {
  const made = cards.map(c => {
    const buttons = c.buttons.map(text => ({
      tagName: 'BUTTON', textContent: text, offsetParent: {},
      getAttribute: () => null, scrollIntoView: () => {}, click: () => { clicked.push(text); },
    }));
    const heads = c.heads.map(text => ({ textContent: text }));
    const clicked = [];
    const card = {
      offsetParent: {},
      querySelectorAll: sel => (/h1/.test(sel) ? heads : buttons),
      click: () => {},
    };
    return { card, clicked };
  });
  return made;
}

// A single card whose heading is "Approval gate" and whose only control is "Run here".
const clickedCards = [];
{
  const heads = [{ textContent: 'Approval gate' }];
  const btn = { tagName: 'BUTTON', textContent: 'Run here', offsetParent: {}, getAttribute: () => null,
                scrollIntoView: () => {}, click: () => clickedCards.push('Run here') };
  const card = { offsetParent: {}, querySelectorAll: sel => (/h1/.test(sel) ? heads : [btn]) };
  globalThis.document = { querySelectorAll: () => [card] };
  const js = cardSrc[1].replace('%s', JSON.stringify('Approval gate')).replace('%s', JSON.stringify('Run here'));
  let out;
  try { out = eval(js); } catch (e) { out = { ok: false, reason: 'THREW ' + e.message }; }
  want('a card control is pressed inside its own card', out.ok === true && clickedCards[0] === 'Run here',
       JSON.stringify(out));
}

console.log(`press rules: ${bad} failure(s)`);
process.exit(bad === 0 ? 0 : 1);
