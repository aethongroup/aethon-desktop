'use strict';
// Shared window shell: frameless window, custom Sentrix title bar (min/max/close chips) on top, app content below.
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
      + '</style><div id=s><div id=b><img id=i src="data:image/png;base64,' + b64 + '"></div></div>';
    splash = new WebContentsView({ webPreferences: { contextIsolation: true, sandbox: true } });
    splash.setBackgroundColor('#06070d');
    win.contentView.addChildView(splash);
    splash.webContents.once('did-finish-load', () => { try { win.show(); } catch (e) {} });
    splash.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    /* The splash hides when the app reports its first paint, not on a timer: a timer that fires
       before the app has painted leaves a flat dark window, which reads as a broken launch even
       though every instrument says the splash went away on time. Ceiling 2.5 s for a page that never
       paints. */
    let fading = false;
    const kill = () => { try { if (splash) { win.contentView.removeChildView(splash); splash.webContents.close(); } } catch (e) {} splash = null; };
    const fadeSplash = () => {
      if (!splash || fading) return;
      fading = true;
      try { splash.webContents.executeJavaScript("(document.getElementById('s')||{classList:{add:function(){}}}).classList.add('out')").catch(() => {}); } catch (e) {}
      setTimeout(kill, 220);
    };
    content.webContents.once('did-finish-load', fadeSplash);
    setTimeout(fadeSplash, 2500);
  } catch (e) { splash = null; }

  const layout = () => { const b = win.getContentBounds(); if (typeof splash !== 'undefined' && splash) splash.setBounds({ x: 0, y: 0, width: b.width, height: b.height }); bar.setBounds({ x: 0, y: 0, width: b.width, height: BAR }); content.setBounds({ x: 0, y: BAR, width: b.width, height: Math.max(0, b.height - BAR) }); };
  const state = () => { if (!bar.webContents.isDestroyed()) bar.webContents.send('tb:state', { maximized: win.isMaximized(), focused: win.isFocused() }); };
  for (const ev of ['resize', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) win.on(ev, () => { layout(); state(); });
  for (const ev of ['focus', 'blur', 'restore']) win.on(ev, state);
  layout();
  const log = (m) => { if (process.env.SX_TEST) console.log('[tb]', m); };
  ipcMain.on('tb:close', (e) => { if (e.sender === bar.webContents) { log('close'); win.close(); } });
  ipcMain.on('tb:minimize', (e) => { if (e.sender === bar.webContents) { log('minimize'); win.minimize(); } });
  ipcMain.on('tb:toggle', (e) => { if (e.sender === bar.webContents) { log('toggle'); win.isMaximized() ? win.unmaximize() : win.maximize(); } });
  bar.webContents.on('did-finish-load', () => { bar.webContents.send('tb:init', { title, icon: icon || null }); state(); });
  bar.webContents.loadFile(path.join(__dirname, 'titlebar.html'));
  const ext = (url) => /^(https?:|mailto:)/.test(url) && !(externalOk && externalOk(url));
  content.webContents.setWindowOpenHandler(({ url }) => { if (/^(https?:|mailto:)/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  content.webContents.on('will-navigate', (e, url) => { if (ext(url)) { e.preventDefault(); shell.openExternal(url); } });
  if (!splash) { content.webContents.once('did-finish-load', () => win.show()); setTimeout(() => win.show(), 1500); } else setTimeout(() => win.show(), 2500);
  return { win, bar, content };
}
module.exports = { createShell, BAR };
