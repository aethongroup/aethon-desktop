const {app, BaseWindow, WebContentsView, Menu, protocol, net, shell, ipcMain, session} = require('electron');
const path = require('path');
const fs = require('fs');
const {pathToFileURL} = require('url');
if (process.env.AETHON_NOGPU === '1') { app.commandLine.appendSwitch('disable-gpu'); app.commandLine.appendSwitch('disable-gpu-compositing'); app.commandLine.appendSwitch('in-process-gpu'); app.disableHardwareAcceleration(); }
protocol.registerSchemesAsPrivileged([{scheme: 'app', privileges: {standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true}}]);
const ROOT = path.join(__dirname, 'app');
const BACKEND = 'https://aethonforge.pages.dev';
const BAR = 34;
let win = null;
function openExternal(url) {
  if (!/^https?:/i.test(url)) return;
  try { if (process.env.FORGE_TEST_OPENLOG) fs.appendFileSync(process.env.FORGE_TEST_OPENLOG, 'openExternal ' + new URL(url).host + '\n'); } catch (e) {}
  shell.openExternal(url);
}
const BAR_HTML = '<!doctype html><meta charset="utf-8"><style>' +
  'html,body{margin:0;height:100%;background:#0b0d12;overflow:hidden;font:12px "Segoe UI",system-ui,sans-serif;user-select:none}' +
  '#appbar{display:flex;align-items:center;height:' + BAR + 'px;border-bottom:1px solid #1d2a14;-webkit-app-region:drag}' +
  '#t{flex:1;padding-left:12px;color:#a3e635;font-weight:700;letter-spacing:.14em}' +
  '#t span{color:#6b7280;font-weight:400;letter-spacing:.04em;margin-left:8px}' +
  'button{-webkit-app-region:no-drag;width:46px;height:' + BAR + 'px;border:0;background:transparent;color:#d1d5db;font-size:13px;cursor:pointer}' +
  'button:hover{background:#1a2410}#x:hover{background:#c42b1c;color:#fff}' +
  '</style><div id="appbar"><div id="t">FORGE<span>by AETHON</span></div>' +
  '<button id="mn" title="Minimize">&#8211;</button><button id="mx" title="Maximize">&#9633;</button><button id="x" title="Close">&#10005;</button></div>' +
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
