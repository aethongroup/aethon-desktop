const {app, BaseWindow, WebContentsView, Menu, protocol, net, shell, ipcMain, session} = require('electron');
const path = require('path');
const fs = require('fs');
const {pathToFileURL} = require('url');
if (process.env.AETHON_NOGPU === '1') { app.commandLine.appendSwitch('disable-gpu'); app.commandLine.appendSwitch('disable-gpu-compositing'); app.commandLine.appendSwitch('in-process-gpu'); app.disableHardwareAcceleration(); }
protocol.registerSchemesAsPrivileged([{scheme: 'app', privileges: {standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true}}]);
const ROOT = path.join(__dirname, 'app');
const BACKEND = 'https://aethonforge.pages.dev';
const BAR = 36;
let win = null;
function openExternal(url) {
  if (!/^https?:/i.test(url)) return;
  try { if (process.env.FORGE_TEST_OPENLOG) fs.appendFileSync(process.env.FORGE_TEST_OPENLOG, 'openExternal ' + new URL(url).host + '\n'); } catch (e) {}
  shell.openExternal(url);
}
let ICON = ''; try { ICON = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'icon.png')).toString('base64'); } catch (e) {}
const BAR_HTML = '<!doctype html><meta charset="utf-8"><style>' +
  ':root{--bg:#0b0d12;--fg:#e5e7eb;--mut:#9ca3af;--bd:#1d2a14;--ac:#a3e635}' +
  '*{box-sizing:border-box;margin:0;user-select:none;-webkit-user-select:none}' +
  'html,body{height:36px;overflow:hidden;background:var(--bg);font:600 12.5px/1 system-ui,-apple-system,"Segoe UI",Ubuntu,sans-serif;color:var(--fg)}' +
  '#appbar{height:36px;display:flex;align-items:stretch;-webkit-app-region:drag;position:relative}' +
  '#appbar::after{content:"";position:absolute;inset-inline:0;bottom:0;height:1px;background:linear-gradient(90deg,transparent,var(--bd) 18%,var(--bd) 82%,transparent)}' +
  '#t{display:flex;align-items:center;gap:9px;padding-inline-start:13px;min-width:0;flex:1;letter-spacing:.3px}' +
  '#t img{width:17px;height:17px;border-radius:4.5px;box-shadow:0 0 0 1px color-mix(in srgb,var(--ac) 38%,transparent)}' +
  '#t b{font-weight:700;letter-spacing:.14em;color:var(--fg);white-space:nowrap}' +
  '#t span{opacity:.6;font-weight:400;letter-spacing:.04em;white-space:nowrap}' +
  '#t i{width:3px;height:14px;border-radius:2px;background:var(--ac);display:block}' +
  '#wc{display:flex;-webkit-app-region:no-drag;z-index:2}' +
  'button{width:46px;height:36px;border:0;padding:0;background:transparent;display:grid;place-items:center;cursor:default;color:var(--mut);position:relative;transition:background .14s ease,color .14s ease}' +
  'button::after{content:"";position:absolute;inset:0 0 auto 0;height:2px;background:var(--ac);transform:scaleX(0);transition:transform .16s ease}' +
  'button:hover{background:color-mix(in srgb,var(--ac) 13%,transparent);color:var(--fg)}' +
  'button:hover::after{transform:scaleX(1)}' +
  'button:active{background:color-mix(in srgb,var(--ac) 24%,transparent)}' +
  '#x:hover{background:var(--ac);color:#0b0d12}' +
  '#x:active{background:color-mix(in srgb,var(--ac) 78%,#000)}' +
  '.g{position:relative;display:block}' +
  '.g-min{width:12px;height:2px;border-radius:1px;background:currentColor}' +
  '.g-max{width:10px;height:10px;border:1.6px solid currentColor;border-radius:2px}' +
  '.g-close{width:13px;height:13px}' +
  '.g-close::before,.g-close::after{content:"";position:absolute;left:0;top:5.6px;width:13px;height:1.7px;border-radius:1px;background:currentColor}' +
  '.g-close::before{transform:rotate(45deg)}.g-close::after{transform:rotate(-45deg)}' +
  '</style><div id="appbar"><div id="t"><img id="ic" src="' + ICON + '" alt=""><b>FORGE</b><span>by AETHON</span><i></i></div>' +
  '<div id="wc"><button id="mn" title="Minimize" aria-label="Minimize"><span class="g g-min"></span></button><button id="mx" title="Maximize" aria-label="Maximize"><span class="g g-max"></span></button><button id="x" title="Close" aria-label="Close"><span class="g g-close"></span></button></div></div>' +
  '<script>const b=window.forgeBar;document.getElementById("mn").onclick=()=>b("min");document.getElementById("mx").onclick=()=>b("max");document.getElementById("x").onclick=()=>b("close");document.getElementById("t").ondblclick=()=>b("max");</script>';
function layout() {
  if (!win) return;
  const b = win.getContentBounds();
  win.bar.setBounds({x: 0, y: 0, width: b.width, height: BAR});
  win.view.setBounds({x: 0, y: BAR, width: b.width, height: Math.max(0, b.height - BAR)});
}
function createWindow() {
  win = new BaseWindow({width: 1280, height: 800, minWidth: 900, minHeight: 600, backgroundColor: '#0b0d12', title: 'FORGE', frame: false, icon: path.join(__dirname, 'icon.png')});
  win.bar = new WebContentsView({webPreferences: {preload: path.join(__dirname, 'barpreload.js'), contextIsolation: true, nodeIntegration: false}});
  win.view = new WebContentsView({webPreferences: {preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false}});
  win.contentView.addChildView(win.view);
  win.contentView.addChildView(win.bar);
  Menu.setApplicationMenu(null);
  win.view.webContents.setWindowOpenHandler(({url}) => { openExternal(url); return {action: 'deny'}; });
  win.view.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://')) { e.preventDefault(); openExternal(url); } });
  win.bar.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(BAR_HTML));
  win.view.webContents.loadURL('app://forge/index.html');
  win.on('resize', layout); win.on('maximize', layout); win.on('unmaximize', layout);
  win.on('closed', () => { win = null; });
  layout();
}
ipcMain.on('forge:setuplang', (e) => {
  let v = '';
  try { v = fs.readFileSync(path.join(path.dirname(process.execPath), 'setup-language.txt'), 'utf8').trim(); } catch (x) {}
  e.returnValue = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(v) ? v : '';
});
ipcMain.on('forge:bar', (e, what) => {
  if (!win) return;
  if (what === 'min') win.minimize();
  else if (what === 'max') { if (win.isMaximized()) win.unmaximize(); else win.maximize(); }
  else if (what === 'close') win.close();
});
app.whenReady().then(() => {
  // Publish server answers other origins only; let the app's own origin call it (Publish / Unpublish).
  session.defaultSession.webRequest.onBeforeSendHeaders({urls: ['https://*/*']}, (d, cb) => {
    let p = ''; try { p = new URL(d.url).pathname; } catch (e) {}
    const h = d.requestHeaders || {};
    // The publish server only accepts browser origins; the desktop app presents Forge's own site origin.
    if (/^\/(publish|unpublish|site)(\/|$)/.test(p) && h['Origin'] === 'app://forge') h['Origin'] = 'https://aethonforge.pages.dev';
    cb({requestHeaders: h});
  });
  session.defaultSession.webRequest.onHeadersReceived({urls: ['https://*/*']}, (d, cb) => {
    let p = ''; try { p = new URL(d.url).pathname; } catch (e) {}
    const h = d.responseHeaders || {};
    if (/^\/(publish|unpublish|site)(\/|$)/.test(p)) {
      for (const k of Object.keys(h)) if (/^access-control-/i.test(k)) delete h[k];
      h['access-control-allow-origin'] = ['app://forge'];
      h['access-control-allow-methods'] = ['GET, POST, OPTIONS'];
      h['access-control-allow-headers'] = ['content-type'];
    }
    cb({responseHeaders: h});
  });
  protocol.handle('app', async (req) => {
    let p = decodeURIComponent(new URL(req.url).pathname);
    if (p === '/' || p === '') p = '/index.html';
    if (p.startsWith('/api/') || p.startsWith('/i18n/')) {
      try {
        const headers = {};
        const ct = req.headers.get('content-type'); if (ct) headers['content-type'] = ct;
        let body;
        if (req.method !== 'GET' && req.method !== 'HEAD') body = Buffer.from(await req.arrayBuffer());
        return await net.fetch(BACKEND + p, {method: req.method, headers, body});
      } catch (e) {
        return new Response(JSON.stringify({error: 'backend unreachable'}), {status: 502, headers: {'content-type': 'application/json'}});
      }
    }
    const f = path.normalize(path.join(ROOT, p));
    if (!f.startsWith(ROOT)) return new Response('Forbidden', {status: 403});
    return net.fetch(pathToFileURL(f).toString());
  });
  createWindow();
  app.on('activate', () => { if (BaseWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
