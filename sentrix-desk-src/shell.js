'use strict';
// Shared window shell: frameless window, custom IDENT title bar (min/max/close chips) on top, app content below.
const { app, BaseWindow, WebContentsView, ipcMain, shell, Menu, nativeTheme } = require('electron');
const path = require('path'), fs = require('fs');
const BAR = 36;
function createShell({ title, bg, icon, externalOk, contentPreload }) {
  Menu.setApplicationMenu(null);
  const win = new BaseWindow({ width: 1360, height: 880, minWidth: 720, minHeight: 480, frame: false, title, icon: path.join(__dirname, 'icon.png'), backgroundColor: bg || '#0b0d12', show: false });
  const bar = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'titlebar-preload.js'), contextIsolation: true, sandbox: true } });
  const content = new WebContentsView({ webPreferences: { contextIsolation: true, sandbox: true, ...(contentPreload ? { preload: contentPreload } : {}) } }); content.setBackgroundColor(bg || '#0b0d12');
  win.contentView.addChildView(content); win.contentView.addChildView(bar);
  // Opening screen: a view over the whole window, hidden when the app reports its first paint.
  var splash = null;
  try {
    const b64 = fs.readFileSync(path.join(__dirname, 'icon.png')).toString('base64');
    /* The shared AETHON opening screen: the mark in a square box of 0.296 of the short side, contained,
       on the program's own #06070d, settling by half a second. It is not hidden on a timer - it hides
       when the app reports its first paint (ceiling 2.5 s), because a timer that fires before the app
       has painted leaves a flat dark window that every instrument still calls green. Motion moves the
       mark; it never touches its opacity. */
    const html = '<!doctype html><meta charset=utf-8><style>html,body{margin:0;height:100%;background:#06070d;overflow:hidden}'
      + '#s{position:fixed;inset:0;display:flex;align-items:center;justify-content:center}'+ '#s.out{animation:fo .20s linear forwards}'
      + '#b{width:29.6vmin;height:29.6vmin;display:flex;align-items:center;justify-content:center;animation:mv .50s cubic-bezier(.2,.7,.2,1) both}'
      + '#i{max-width:100%;max-height:100%;display:block}'
      + '@keyframes mv{0%{transform:translateY(6px) scale(.985)}100%{transform:none}}'
      + '@keyframes fo{to{opacity:0;visibility:hidden}}'
      + '</style><div id=s><div id=b><img id=i src="data:image/png;base64,' + b64 + '"></div></div>'
      /* The opening layer must never eat the first interaction. It is a separate view, so it cannot
         pass a click through; instead any input at all takes it away, and the input that took it
         away is the one that is lost. A pointer moving toward a button always arrives before the
         click, so the view is gone by the time the click lands and the app gets it. The page reports
         its first input by setting its title, which the main process can see without a preload. */
      + '<script>(function(){var f=function(){document.title="splash-input"};["mousemove","mousedown","wheel","touchstart","keydown"].forEach(function(t){addEventListener(t,f,{once:true,capture:true})})})()</script>';
    splash = new WebContentsView({ webPreferences: { contextIsolation: true, sandbox: true } });
    splash.setBackgroundColor('#06070d');
    win.contentView.addChildView(splash);
    splash.webContents.once('did-finish-load', () => { try { win.show(); } catch (e) {} });
    splash.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    /* The splash hides when the app reports its first paint, not on a timer: a timer that fires
       before the app has painted leaves a flat dark window, which reads as a broken launch even
       though every instrument says the splash went away on time.
       The 2.5 s ceiling is measured from the app's paint, not from the splash's start, so a cold
       launch that takes 3.5 s keeps its mark for 3.5 s. The 8 s backstop is the last resort for a
       page that never loads at all, and a backstop hide is a failure wherever it is read.
       A floor of 650 ms stops a fast load from flashing the mark, and a hold past 2.5 s freezes the
       mark's motion, because a mark still moving at four seconds looks stuck. */
    const startAt = Date.now();
    let fading = false, backstopFired = false, frozen = false, paintedAt = null;
    const kill = () => { try { if (splash) { win.contentView.removeChildView(splash); splash.webContents.close(); } } catch (e) {} splash = null; };
    let dismissedBy = null;
    const startAtRef = { get v() { return startAt; } };
    const record = (hiddenAt, by) => {
      dismissedBy = by || (backstopFired ? 'backstop' : 'paint');
      const rec = { startAt: startAt, paintedAt: paintedAt, hiddenAt: hiddenAt, backstop: backstopFired, by: dismissedBy };
      try { global.__sentrixOpen = rec; } catch (e) {}
      try { if (process.env.SX_OPEN_RECORD) fs.writeFileSync(process.env.SX_OPEN_RECORD, JSON.stringify(rec)); } catch (e) {}
      console.log('[open] ' + JSON.stringify(rec));
    };
    const fadeSplash = (fromPaint) => {
      if (!splash || fading) return;
      const now = Date.now();
      if (fromPaint && now - startAt < 650) { setTimeout(() => fadeSplash(true), 650 - (now - startAt)); return; }
      fading = true;
      if (now - startAt > 2500 && !frozen) {
        frozen = true;
        try { splash.webContents.executeJavaScript("(function(){var b=document.getElementById('b');if(b){b.style.animation='none';b.style.transform='none'}})()").catch(() => {}); } catch (e) {}
      }
      record(now, backstopFired ? 'backstop' : 'paint');
      try { splash.webContents.executeJavaScript("(document.getElementById('s')||{classList:{add:function(){}}}).classList.add('out')").catch(() => {}); } catch (e) {}
      setTimeout(kill, 220);
    };
    /* An input only ends the opening screen once the screen has actually painted. A time window is a
       guess about how slow a machine can be, and the machine people use is the slow one. An input that
       arrives before that is not a person reaching for a button: the pointer sitting over a window
       that has just appeared produces a move event on its own, and that event was taking the opening
       screen away 0.4 s in, before the app had painted anything. If the paint report never arrives the
       bounded fallback takes over and says so in the log. */
    const inputDismiss = (kind) => {
      if (!splash || fading) return;
      if (!paintedAt) { console.log('[open] input ignored: the opening screen has not painted yet (' + kind + ')'); return; }
      const now = Date.now();
      fading = true;
      record(now, 'input:' + kind);
      try { splash.webContents.executeJavaScript("(document.getElementById('s')||{classList:{add:function(){}}}).classList.add('out')").catch(() => {}); } catch (e) {}
      setTimeout(kill, 120);
    };
    splash.webContents.on('page-title-updated', (e, t) => { if (t === 'splash-input') { try { e.preventDefault(); } catch (x) {} inputDismiss('pointer'); } });
    splash.webContents.on('before-input-event', (e, input) => { if (input && (input.type === 'keyDown' || input.type === 'rawKeyDown')) inputDismiss('key'); });
    /* The page reports its own opening layer once that layer has painted. That report, not document
       load, is the handover: document load fires before anything is on screen, so hiding the native
       layer on it can uncover an interface the page has not drawn its own opening over yet. */
    content.webContents.on('page-title-updated', (e, t) => {
      if (t !== 'sx-splash-painted') return;
      try { e.preventDefault(); } catch (x) {}
      if (!paintedAt) paintedAt = Date.now();
      fadeSplash(true);
      /* The sentinel has done its job: the shell has seen it and the opening screen is fading. Put the
         document's own name back. Without this the page's title stays "sx-splash-painted" for the life of
         the window - preventDefault above keeps it off the OS window, but everything that reads
         document.title (the desktop app tests on the Windows and macOS lanes, a screen reader, a future
         window menu) then reads a splash sentinel instead of the product's name. Found on 14 December when
         both catch-up cuts went red on "the app page is not the console: title sx-splash-painted" while
         the app itself rendered the console correctly. */
      try { content.webContents.executeJavaScript('try{document.title=' + JSON.stringify(title) + '}catch(e){}').catch(() => {}); } catch (x) {}
    });
    content.webContents.once('did-finish-load', () => { if (!paintedAt) paintedAt = Date.now(); fadeSplash(true); });
    setTimeout(() => { backstopFired = true; fadeSplash(false); }, 8000);
  } catch (e) { splash = null; }

  const layout = () => { const b = win.getContentBounds(); if (typeof splash !== 'undefined' && splash) splash.setBounds({ x: 0, y: 0, width: b.width, height: b.height }); bar.setBounds({ x: 0, y: 0, width: b.width, height: BAR }); content.setBounds({ x: 0, y: BAR, width: b.width, height: Math.max(0, b.height - BAR) }); };
  const state = () => { if (!bar.webContents.isDestroyed()) bar.webContents.send('tb:state', { maximized: win.isMaximized(), focused: win.isFocused() }); };
  for (const ev of ['resize', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) win.on(ev, () => { layout(); state(); });
  for (const ev of ['focus', 'blur', 'restore']) win.on(ev, state);
  layout();
  const log = (m) => { if (process.env.SX_TEST) console.log('[tb]', m); };
  /* Close means close. The shell is a BaseWindow with WebContentsViews, not a BrowserWindow, so
     Electron's window-all-closed never fires and closing the window used to leave the whole app
     alive with no window to reach it - measured on the packaged 2.2.9 AppImage: window gone at
     +2s and +10s, 59 processes still running. macOS keeps the app in the dock, so there the
     window hides and the dock brings it back; everywhere else closing the window quits. */
  ipcMain.on('tb:close', (e) => { if (e.sender === bar.webContents) { log('close'); if (process.platform === 'darwin') { win.hide(); } else { win.close(); app.quit(); } } });
  if (process.platform === 'darwin') app.on('activate', () => { if (!win.isDestroyed()) win.show(); });
  ipcMain.on('tb:minimize', (e) => { if (e.sender === bar.webContents) { log('minimize'); win.minimize(); } });
  ipcMain.on('tb:toggle', (e) => { if (e.sender === bar.webContents) { log('toggle'); win.isMaximized() ? win.unmaximize() : win.maximize(); } });
  bar.webContents.on('did-finish-load', () => { bar.webContents.send('tb:init', { title, icon: icon || null }); state(); });
  bar.webContents.loadFile(path.join(__dirname, 'titlebar.html'));
  const ext = (url) => /^(https?:|mailto:)/.test(url) && !(externalOk && externalOk(url));
  content.webContents.setWindowOpenHandler(({ url }) => { if (/^(https?:|mailto:)/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  content.webContents.on('will-navigate', (e, url) => { if (ext(url)) { e.preventDefault(); shell.openExternal(url); } });
  /* The window stays hidden until there is something to show. Both paths are bounded and both say so
     in the log: a silent fallback is how the next flash hides. */
  if (!splash) {
    content.webContents.once('did-finish-load', () => win.show());
    setTimeout(() => { if (!win.isVisible()) { console.log('[open] show-fallback: no opening layer and the page did not load in 1500 ms, showing the window anyway'); try { win.show(); } catch (e) {} } }, 1500);
  } else {
    setTimeout(() => { if (!win.isVisible()) { console.log('[open] show-fallback: the opening layer never finished loading, showing the window anyway'); try { win.show(); } catch (e) {} } }, 2500);
  }
  return { win, bar, content };
}
module.exports = { createShell, BAR };
