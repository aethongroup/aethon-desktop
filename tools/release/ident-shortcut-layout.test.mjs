/* IDENT's shortcuts are the keys a person presses, not the letters their layout produces.
 *
 * The measurement is behavioural: the tree the product serves is opened in a browser, the editor is reached
 * through the app's own "no accounts configured" path, and a real keydown is dispatched with the code of the
 * physical key and the key value an Arabic layout produces for it. Before the fix, Ctrl+Z arrives as Ctrl+ئ and
 * the handler compares 'ئ', so it does nothing; after, it compares 'KeyZ' and the event is handled.
 *
 * The only thing faked is /api/auth-status, answered "no accounts configured" - a mode the console supports, so
 * the editor mounts without an account. Nothing else about the page is touched.
 *
 * MEASURED 2026-12-29, on the live console, in an editor with a flow open: a throwaway account created through
 * /api/signup (zz-kbd-1798533332@example.com, user 941bf9d59214), signed in by setting sx-key, the flow
 * kbd-probe opened, and a real keydown dispatched on the document. Ctrl+Z with key 'ئ' and code 'KeyZ' was
 * handled (defaultPrevented true), and so was the latin 'z' - where the same probe on the pre-fix bytes of
 * ident-web/index.html handled the latin key and let the Arabic one through (defaultPrevented false, measured by
 * running the shipped handler block against stood-in editor state). The account was deleted through DELETE
 * /api/me afterwards: {"deleted":"941bf9d59214","workspaces":["a31f6fde52cd"]}, the login answered 401 "wrong
 * email or password", and the old token was refused. Nothing was left behind.
 *
 * Usage:
 *   node tools/release/ident-shortcut-layout.test.mjs                 the tree in ident-web/ - both layouts handled
 *   node tools/release/ident-shortcut-layout.test.mjs --tree DIR      another copy of the tree
 *   node tools/release/ident-shortcut-layout.test.mjs --expect-before the tree BEFORE the fix: the Arabic
 *                                                                    layout must be handled by nobody
 */
import fs from 'node:fs';
import path from 'node:path';
import { chrome, connect, serve } from './lift-press.mjs';

const arg = (name, dflt) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : dflt;
};
const TREE = path.resolve(arg('--tree', 'ident-web'));
const EXPECT_BEFORE = process.argv.includes('--expect-before');
const STUB = `<script>(function(){var o=window.fetch;window.fetch=function(u,p){var s=String(u&&u.url||u);
  if(s.indexOf('/api/auth-status')>=0){return Promise.resolve(new Response(JSON.stringify({usersEnabled:false,apiKeyRequired:false,users:[]}),{status:200,headers:{'content-type':'application/json'}}));}
  return o.apply(this,arguments)};})();</script>`;

const probe = `(function(){
  const fire=(key,code)=>{const ev=new KeyboardEvent('keydown',{key:key,code:code,ctrlKey:true,bubbles:true,cancelable:true});document.dispatchEvent(ev);return ev.defaultPrevented};
  return JSON.stringify({mounted: !!document.querySelector('svg'),
    latin: fire('z','KeyZ'), arabic: fire('ئ','KeyZ')});
})()`;

let server, browser;
const out = [];
const fail = (why) => { out.push('FAIL: ' + why); };
try {
  if (!fs.existsSync(path.join(TREE, 'index.html'))) {
    console.log('COULD-NOT-RUN: ' + TREE + ' carries no index.html'); process.exit(3);
  }
  server = await serve(TREE, (rel, text) => (rel === '/index.html' ? text.replace('</head>', STUB + '</head>') : text));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  browser = await chrome();
  const { send } = await connect(browser.wsUrl);
  // A page target, attached flat: connect() speaks to the browser endpoint, where Page.* does not exist.
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => send(m, p, sessionId);
  await s('Page.enable'); await s('Runtime.enable');
  await s('Page.navigate', { url });
  await new Promise((r) => setTimeout(r, 4000));

  // The editor mounts after the app's own boot; ask until the handler is attached, bounded.
  let last = null;
  for (let i = 0; i < 20; i++) {
    const r = await s('Runtime.evaluate', { expression: probe, returnByValue: true });
    last = JSON.parse(r.result.value);
    if (last.latin) break;                 // the handler is attached and a layout-independent key is handled
    await new Promise((r2) => setTimeout(r2, 500));
  }
  if (!last || !last.mounted) fail('the editor never mounted, so nothing about the shortcuts was measured');
  else if (EXPECT_BEFORE) {
    if (last.latin !== true) fail('the latin layout was not handled on the tree before the fix, so this tree is not the one this test describes');
    if (last.arabic !== false) fail('the arabic layout WAS handled on the tree before the fix - either the fix is already in this tree or the probe is wrong');
  } else {
    if (last.latin !== true) fail('Ctrl+Z on a latin layout is not handled');
    if (last.arabic !== true) fail('Ctrl+Z on an arabic layout (key ؤ code KeyZ) is not handled - the shortcut still reads the letter');
  }
  out.push(JSON.stringify(last));
} catch (e) {
  out.push('COULD-NOT-RUN: ' + e.message);
} finally {
  try { server?.close(); } catch {}
  try { browser?.child?.kill('SIGKILL'); } catch {}
}

console.log(out.join('\n'));
const bad = out.filter((l) => l.startsWith('FAIL') || l.startsWith('COULD-NOT-RUN'));
if (bad.length) process.exit(out.some((l) => l.startsWith('COULD-NOT-RUN')) ? 3 : 1);
console.log(EXPECT_BEFORE ? 'PASS: before the fix, the arabic layout was handled by nobody' : 'PASS: both layouts handle Ctrl+Z');
