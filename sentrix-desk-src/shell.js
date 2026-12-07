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
  // Icon-only 3D splash: a view over the whole window, removed after the spin.
  var splash = null;
  try {
    const b64 = fs.readFileSync(path.join(__dirname, 'icon.png')).toString('base64');
    /* The shared AETHON rhythm: first painted frame 0.00 (the mark in a square box of 0.296 of the
       short side, contained, on the program's own #06070d), settled 0.50, fade 0.70-0.90, gone 1.15.
       Both the motion and the fade are CSS animations, so the clock starts on the first painted frame
       and never in a constructor, and a busy main process cannot hold the screen up. Motion moves the
       mark; it never touches its opacity. */
    const html = '<!doctype html><meta charset=utf-8><style>html,body{margin:0;height:100%;background:#06070d;overflow:hidden}'
      + '#s{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;animation:fo .20s linear .70s forwards}'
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
    setTimeout(() => { try { win.contentView.removeChildView(splash); splash.webContents.close(); } catch (e) {} splash = null; }, 1150);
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
