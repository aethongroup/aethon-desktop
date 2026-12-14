// Press through the rename prompt at phone width and photograph it.
// window.prompt returns null in a WebView, so renaming a chat or a folder on the phone silently did nothing.
// Every leg asserts the dialog actually opened before it acts on it: a leg that presses a control which
// never drew anything would otherwise report "cancelled, name unchanged" and look like a pass.
const { spawn } = require('child_process');
const fs = require('fs');

const CHROME = '/usr/bin/google-chrome';
const PORT = 9223;
const URL_APP = 'http://127.0.0.1:8099/index.html';
const OUT = '/tmp/prompt-frames';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const fails = [];
function check(label, ok, got) {
  console.log((ok ? 'PASS ' : 'FAIL ') + label + (ok ? '' : ' :: got ' + JSON.stringify(got)));
  if (!ok) fails.push(label);
}

async function getWs() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:' + PORT + '/json')).json();
      const page = list.find((t) => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch (e) {}
    await sleep(250);
  }
  throw new Error('chrome did not open a debugging port');
}

function cdp(ws) {
  let id = 0;
  const waiting = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
  });
  return (method, params = {}) => new Promise((resolve, reject) => {
    const myId = ++id;
    waiting.set(myId, (m) => (m.error ? reject(new Error(method + ': ' + JSON.stringify(m.error))) : resolve(m.result)));
    ws.send(JSON.stringify({ id: myId, method, params }));
  });
}

(async () => {
  const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/cdp-prompt-profile', '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
  try {
    const ws = new WebSocket(await getWs());
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    const send = cdp(ws);
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

    const evalJs = async (expr) => {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const shot = async (name) => {
      const r = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(OUT + '/' + name + '.png', Buffer.from(r.data, 'base64'));
      console.log('frame: ' + OUT + '/' + name + '.png');
    };

    // Seed one chat before the app boots. Chats live in IndexedDB (lucid-db, store 'chats', keyPath 'id'),
    // so the seed goes there, in the app's own record shape, not into localStorage.
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => { try {
        const r = indexedDB.open('lucid-db', 1);
        r.onupgradeneeded = () => { const d = r.result;
          for (const st of ['chats','blobs','drafts']) if (!d.objectStoreNames.hasOwnProperty && !d.objectStoreNames.contains(st)) d.createObjectStore(st, st === 'chats' ? { keyPath: 'id' } : undefined); };
        r.onsuccess = () => { try { const tx = r.result.transaction('chats','readwrite');
          tx.objectStore('chats').put({ id: 'proof-chat', title: 'Draft about the sea', messages: [], updatedAt: Date.now(), pinned: false, folder: '' });
        } catch (e) {} };
      } catch (e) {} })();`
    });
    await send('Page.navigate', { url: URL_APP });
    await sleep(3500);

    const rows = () => evalJs("[...document.querySelectorAll('.chat-item .t')].map(x => x.textContent)");
    const openMenu = async () => {
      await evalJs("document.querySelector('.chat-item .more')?.click()");
      await sleep(600);
      return evalJs("[...document.querySelectorAll('.model-row .m-t')].map(x => x.textContent.trim())");
    };
    const dialog = () => evalJs(`(() => { const m = document.querySelector('.confirm-modal');
      if (!m) return { shown: false };
      const i = m.querySelector('.confirm-modal input, input.confirm-input');
      return { shown: true,
        title: (m.querySelector('h2') || {}).textContent || null,
        body: (m.querySelector('.confirm-body') || {}).textContent || null,
        value: i ? i.value : null,
        selected: i ? (i.selectionEnd - i.selectionStart) : null,
        focused: i ? document.activeElement === i : null,
        buttons: [...m.querySelectorAll('.confirm-actions button')].map(b => b.textContent.trim()),
        pressedOn: !!document.querySelector('.is-pending') }; })()`);

    // ---- Leg A: chat rename, typed and saved ----
    check('sidebar seeded one chat', (await rows()).length === 1, await rows());
    const menu = await openMenu();
    await shot('0-chat-menu');
    check('chat menu opened with rows', menu.length >= 4, menu);
    await evalJs("(() => { const b = [...document.querySelectorAll('.model-row')].find(x => /rename/i.test(x.textContent)); b && b.click(); })()");
    await sleep(500);
    const d1 = await dialog();
    await shot('1-prompt-open');
    check('rename prompt drawn', d1.shown === true, d1);
    check('prompt heading names the action', /rename/i.test(d1.title || ''), d1.title);
    check('prompt message names its object and its name', d1.body === 'Chat: Draft about the sea', d1.body);
    check('prompt pre-fills the current name', d1.value === 'Draft about the sea', d1.value);
    check('prompt selects the whole name', d1.selected === 'Draft about the sea'.length, d1.selected);
    check('prompt focuses the field', d1.focused === true, d1.focused);
    check('prompt offers Cancel and Save', JSON.stringify(d1.buttons) === JSON.stringify(['Cancel', 'Save']), d1.buttons);
    check('pressed state on the control that asked', d1.pressedOn === true, d1.pressedOn);

    await send('Input.insertText', { text: 'Sea notes, renamed on the phone' });
    await sleep(300);
    await shot('2-prompt-typed');
    check('typed text landed in the field', (await dialog()).value === 'Sea notes, renamed on the phone', (await dialog()).value);
    await evalJs("(() => { const b = [...document.querySelectorAll('.confirm-actions button')].find(x => /save/i.test(x.textContent)); b && b.click(); })()");
    await sleep(700);
    const afterSave = await evalJs(`(() => ({ gone: !document.querySelector('.confirm-modal'), rows: [...document.querySelectorAll('.chat-item .t')].map(x => x.textContent), pressed: !!document.querySelector('.is-pending') }))()`);
    await shot('3-after-save');
    check('prompt closed after Save', afterSave.gone === true, afterSave);
    check('saved name is on the sidebar row', afterSave.rows[0] === 'Sea notes, renamed on the phone', afterSave.rows);
    check('pressed state cleared after Save', afterSave.pressed === false, afterSave.pressed);

    // ---- Leg B: Escape cancels and leaves the name alone ----
    await openMenu();
    await evalJs("(() => { const b = [...document.querySelectorAll('.model-row')].find(x => /rename/i.test(x.textContent)); b && b.click(); })()");
    await sleep(500);
    const beforeEsc = await dialog();
    check('Escape leg: prompt actually opened first', beforeEsc.shown === true, beforeEsc);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(500);
    const afterEsc = await evalJs(`(() => ({ gone: !document.querySelector('.confirm-modal'), rows: [...document.querySelectorAll('.chat-item .t')].map(x => x.textContent), pressed: !!document.querySelector('.is-pending') }))()`);
    check('Escape closed the prompt', afterEsc.gone === true, afterEsc);
    check('Escape left the name alone', afterEsc.rows[0] === 'Sea notes, renamed on the phone', afterEsc.rows);
    check('Escape cleared the pressed state', afterEsc.pressed === false, afterEsc.pressed);

    // ---- Leg C: folder rename, the other call site of the same prompt ----
    await openMenu();
    const chipBefore = await evalJs("(() => { const b = document.querySelector('[data-rn]'); return b ? { id: b.dataset.rn, name: b.parentElement.querySelector('.folder-chip').textContent } : null; })()");
    check('folder chip with a rename control is present', !!chipBefore, chipBefore);
    await evalJs("document.querySelector('[data-rn]')?.click()");
    await sleep(500);
    const d2 = await dialog();
    await shot('4-folder-prompt');
    check('folder rename prompt drawn', d2.shown === true, d2);
    check('folder prompt message names the folder and its name', d2.body === 'Folder: ' + chipBefore.name, { got: d2.body, want: 'Folder: ' + chipBefore.name });
    check('folder prompt pre-fills the folder name', d2.value === chipBefore.name, { got: d2.value, want: chipBefore.name });
    await send('Input.insertText', { text: 'Sea work' });
    await sleep(200);
    await evalJs("(() => { const b = [...document.querySelectorAll('.confirm-actions button')].find(x => /save/i.test(x.textContent)); b && b.click(); })()");
    await sleep(700);
    // The sheet closes with the prompt (the menu item owns it), so the new name is read by opening the menu
    // again - the chip that comes back is the app's stored state, not the DOM the prompt left behind.
    const gone = await evalJs("!document.querySelector('.confirm-modal')");
    check('folder prompt closed after Save', gone === true, gone);
    await openMenu();
    const folderAfter = await evalJs("(() => { const b = document.querySelector('[data-rn]'); return b ? b.parentElement.querySelector('.folder-chip').textContent : null; })()");
    await shot('5-folder-after');
    check('renamed folder shows the new name', folderAfter === 'Sea work', folderAfter);

    console.log(fails.length ? 'RESULT: FAIL (' + fails.length + ') ' + JSON.stringify(fails) : 'RESULT: PASS (all checks)');
    ws.close();
    if (fails.length) process.exitCode = 1;
  } finally {
    chrome.kill('SIGKILL');
  }
})().catch((e) => { console.error('FAIL: ' + e.message); process.exit(1); });
