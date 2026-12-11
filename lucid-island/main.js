'use strict';
/* An uncaught exception in the main process is a modal alert by default: Electron shows "A JavaScript
   error occurred in the main process" and waits for a click. On a person's machine that is visible, if
   useless; on any headless runner it is invisible and indistinguishable from a hang. Run 48700017198
   is the evidence - a main thread sampled sitting in -[NSAlert runModal], process alive, no window, no
   debug port and 0 bytes on stderr, so telling a throw from a hang took a sample of a live process.
   This writes the stack to a file first and then exits non-zero, so the same defect reports itself.
   fs, os and path only, and above the Electron import, so a throw in that import is caught too. The
   same block is in every Electron app we ship; lucid-desk-src/main.js carries the original, 9848c9be. */
try {
  const _fs0 = require('fs'), _os0 = require('os'), _path0 = require('path');
  const _crashLog = process.env.LUCID_ISLAND_CRASH_LOG || _path0.join(_os0.tmpdir(), 'lucid-island-main-crash.log');
  process.on('uncaughtException', (e) => {
    const line = JSON.stringify({
      at: new Date().toISOString(), pid: process.pid, platform: process.platform, arch: process.arch,
      argv: process.argv.slice(1), message: String((e && e.message) || e), stack: String((e && e.stack) || '')
    }) + '\n';
    try { _fs0.appendFileSync(_crashLog, line); } catch (_) { /* a crash log that cannot be written must not change the crash */ }
    try { process.stderr.write('[lucid-island] main process threw: ' + line); } catch (_) {}
    process.exit(1);
  });
} catch (e) { /* nothing here may stop the app from starting */ }
// LUCID Island - main process.
// One process, one entry point. The island is a surface of LUCID: it renders
// LUCID's state, and LUCID's desktop shell drives it over the named pipe
// (see src/pipe.js) or by spawning this executable.

const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, nativeTheme, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const Island = require('./src/state');
const Settings = require('./src/settings');
const Pipe = require('./src/pipe');
const { AgentLink } = require('./src/agentlink');
const Calendar = require('./src/calendar');
const Paths = require('./src/paths');

const MOCK = process.env.LUCID_ISLAND_MOCK === '1' || process.argv.includes('--mock');

let win = null;
let tray = null;
let pipe = null;
let agentLink = null;
let calendar = null;
let settings = null;
let island = null;
let mouseOver = false;


function displayFor() {
  const displays = screen.getAllDisplays();
  const mode = settings.get('monitor');
  if (mode && mode !== 'primary') {
    const found = displays.find((d) => String(d.id) === String(mode));
    if (found) return found;
  }
  return screen.getPrimaryDisplay();
}

let desired = { w: 156, h: 56 };

function place() {
  if (!win) return;
  const d = displayFor();
  const wa = d.workArea;
  const w = Math.max(80, Math.min(desired.w, wa.width));
  const h = Math.max(40, Math.min(desired.h, wa.height));
  const x = Math.round(wa.x + (wa.width - w) / 2);
  const y = Math.round(wa.y);
  win.setBounds({ x, y, width: w, height: h });
  win.webContents.send('island:geometry', { workArea: wa, scale: d.scaleFactor });
}

function createWindow() {
  win = new BrowserWindow({
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    backgroundColor: '#00000000',
    type: process.platform === 'linux' ? 'toolbar' : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });

  win.setAlwaysOnTop(true, 'screen-saver');
  if (process.platform === 'darwin') win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  win.once('ready-to-show', () => {
    place();
    if (settings.get('visible') !== false) win.showInactive();
    sendAll();
    // Screenshot harness only: a backdrop so captures show the glass over
    // something. The shipped window is transparent and has no backdrop.
    if (process.env.LUCID_ISLAND_DEMO_BG) {
      try {
        const b64 = fs.readFileSync(process.env.LUCID_ISLAND_DEMO_BG).toString('base64');
        const mime = process.env.LUCID_ISLAND_DEMO_BG.endsWith('.jpg') ? 'image/jpeg' : 'image/png';
        win.webContents.executeJavaScript(`document.body.style.background = 'url(data:${mime};base64,${b64}) center/cover no-repeat';`);
      } catch (_) {}
    }
  });

  win.on('closed', () => { win = null; });
}

function sendAll() {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('island:state', island.snapshot());
  win.webContents.send('island:settings', settings.all());
  win.webContents.send('island:theme', { dark: nativeTheme.shouldUseDarkColors, platform: process.platform });
}

function broadcast(event, data) {
  sendAll();
  if (pipe) pipe.emitEvent(event, data);
}

// ---------- mouse pass-through ----------
// The window covers the whole top strip of the screen. It stays click-through
// except while the pointer is inside the island's own rectangle, which the
// renderer measures and reports.
ipcMain.on('island:pointer', (_e, { over }) => {
  if (!win) return;
  mouseOver = !!over;
});

// The window is exactly the island plus a shadow margin, so the rest of the
// screen is never covered and no click-through trickery is needed.
ipcMain.on('island:resize', (_e, { w, h }) => {
  desired = { w: Math.ceil(Number(w) || 156), h: Math.ceil(Number(h) || 56) };
  place();
});

// The card's stop button travels back over the same channel the card came in
// on, so whoever pushed it hears about it once.
ipcMain.on('island:agent-action-send', (_e, msg) => {
  const m = msg || {};
  const action = m.action || 'stop';
  if (action === 'decide') {
    const decision = island.decideAgent(m.decision);
    if (pipe) pipe.emitEvent('agent', { op: 'agent', action: 'decide', request_id: m.requestId || (island.agent && island.agent.confirm && island.agent.confirm.requestId) || 'agent', decision: decision == null ? m.decision : decision });
    return;
  }
  if (pipe) pipe.emitEvent('agent', { op: 'agent', action, id: m.id || (island.agent && island.agent.id) || 'agent' });
});

// Typing in the Ask bar needs real keyboard focus. Nothing else does.
ipcMain.on('island:focus', (_e, { on }) => {
  if (!win) return;
  win.setFocusable(!!on);
  if (on) { win.show(); win.focus(); } else { win.setFocusable(false); }
});

// Screenshot harness: captures the real window contents (used for review
// shots; not part of the product surface).
async function capture(name) {
  if (!win) return { ok: false };
  const dir = process.env.LUCID_ISLAND_SHOT_DIR || '/tmp/shots';
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) {}
  const img = await win.webContents.capturePage();
  const file = path.join(dir, `${name || 'shot'}.png`);
  fs.writeFileSync(file, img.toPNG());
  const b = win.getBounds();
  return { ok: true, file, bounds: b, scale: screen.getPrimaryDisplay().scaleFactor, view: 'capture' };
}

// ---------- tray ----------
function trayIcon() {
  const p = path.join(__dirname, 'assets', 'tray.png');
  const img = nativeImage.createFromPath(p);
  return img.isEmpty() ? nativeImage.createEmpty() : img;
}

function buildTray() {
  tray = new Tray(trayIcon());
  tray.setToolTip('LUCID Island');
  const rebuild = () => {
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Open LUCID', click: () => openLucid() },
      { label: 'Show island', click: () => setVisible(true) },
      { label: 'Hide island', click: () => setVisible(false) },
      { type: 'separator' },
      { label: 'Settings', click: () => { setVisible(true); win && win.webContents.send('island:open-settings'); } },
      { type: 'separator' },
      { label: 'Quit LUCID Island', click: () => app.quit() },
    ]));
  };
  rebuild();
  tray.on('click', () => setVisible(true));
}

function setVisible(v) {
  settings.set('visible', !!v);
  if (!win) return;
  if (v) { place(); win.showInactive(); } else { win.hide(); }
  broadcast('visible', { visible: !!v });
}

function openLucid(query) {
  const target = settings.get('lucidUrl') || 'https://lucid-aethon.pages.dev';
  const url = query ? `${target}${target.includes('?') ? '&' : '?'}q=${encodeURIComponent(query)}` : target;
  shell.openExternal(url).catch(() => {});
}

ipcMain.on('island:open-lucid', (_e, { query }) => {
  openLucid(query);
  if (win) win.webContents.send('island:collapse');
});

ipcMain.handle('island:set-setting', (_e, { key, value }) => {
  settings.set(key, value);
  if (key === 'monitor') place();
  if (key === 'hideWhenIdle') sendAll();
  broadcast('settings', settings.all());
  return settings.all();
});

ipcMain.handle('island:notify-dismiss', (_e, { id }) => {
  island.dismiss(id);
  broadcast('notify', { notifications: island.snapshot().notifications });
  return true;
});

ipcMain.handle('island:timer', (_e, msg) => {
  island.timerAction(msg.action, msg.seconds);
  broadcast('timer', island.snapshot().timer);
  return island.snapshot().timer;
});

ipcMain.handle('island:media', async (_e, payload) => {
  // Transport goes to the agent, which owns the media session, not to a second
  // copy of it inside the shell.
  const msg = payload || {};
  const r = await askAgent('media', msg);
  return r;
});

// One op to the agent, and an answer either way. A shell that gets silence cannot
// tell a broken agent from a typo, so every failure comes back named.
function askAgent(op, msg) {
  const payload = Object.assign({}, msg || {});
  if (!agentLink) return Promise.resolve({ accepted: false, error: 'agent_not_created' });
  return agentLink.request(op, payload).then((r) => {
    if (r && r.ok) return r.result || {};
    return { accepted: false, error: (r && (r.reason || r.error)) || 'agent_unavailable', op };
  });
}

// ---------- lifecycle ----------
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  // A second copy must never paint a second island. Ask the first one to show.
  app.quit();
} else {
  app.on('second-instance', () => { setVisible(true); });

  app.whenReady().then(() => {
    settings = new Settings(Paths.settingsFile());
    island = new Island(Paths.stateFile());
    nativeTheme.themeSource = settings.get('theme') === 'system' ? 'system' : (settings.get('theme') || 'dark');

    createWindow();
    buildTray();

    // One agent, one pipe. The countdown and the media session live in the agent, so
    // the strip renders what the agent reports instead of holding a second copy that
    // can disagree with it.
    agentLink = new AgentLink({
      onEvent: (evt) => {
        if (!evt || !evt.event) return;
        if (evt.event === 'timer' && evt.data) {
          island.setTimer(evt.data);
          broadcast('timer', island.snapshot().timer);
          return;
        }
        if (evt.event === 'media') {
          const np = evt.data || null;
          const changedTrack = !island.snapshot().nowPlaying || (island.snapshot().nowPlaying || {}).title !== ((np || {}).title);
          island.setNowPlaying(np);
          broadcast('media', island.snapshot().nowPlaying);
          if (changedTrack && np) {
            island.push({ source: np.source || 'media', title: np.title, body: np.artist || '', kind: 'media', ttlMs: 6000 });
            broadcast('notify', { notifications: island.snapshot().notifications });
          }
          return;
        }
        if (evt.event === 'volume' && evt.data) {
          if (win && !win.isDestroyed()) win.webContents.send('island:volume', evt.data);
          return;
        }
        if (evt.event === 'notify' && evt.data) {
          island.push(Object.assign({ kind: 'push' }, evt.data));
          broadcast('notify', { notifications: island.snapshot().notifications });
        }
      },
      onState: (st) => { if (process.env.LUCID_ISLAND_DEBUG) console.log('[agentlink] ' + JSON.stringify(st)); }
    });
    agentLink.start().then((r) => {
      if (!r.ok) console.error('[island] agent did not start: ' + (r.reason || '') + ' ' + (r.detail || ''));
    }).catch((e) => console.error('[island] agent start threw: ' + (e && e.message)));

    calendar = new Calendar({
      getUrl: () => settings.get('calendarUrl'),
      onEvents: (events) => {
        island.setCalendar(events);
        broadcast('calendar', events);
      },
    });
    calendar.start();

    pipe = new Pipe({
      name: 'lucid-island-v1',
      island,
      settings,
      handlers: {
        show: () => { setVisible(true); return { visible: true }; },
        hide: () => { setVisible(false); return { visible: false }; },
        notify: (msg) => { island.push({ source: msg.source || msg.app || 'LUCID', title: msg.title, body: msg.body, kind: 'push' }); broadcast('notify', { notifications: island.snapshot().notifications }); return { accepted: true }; },
        calendar: (msg) => { island.setCalendar(msg.events || []); broadcast('calendar', island.snapshot().calendar); return { accepted: true }; },
        view: (msg) => { if (win) win.webContents.send('island:view', { mode: msg.mode }); return { mode: msg.mode }; },
        focus: (msg) => { if (win) win.webContents.send('island:open-chat', { query: msg.query || '' }); return { opened: true }; },
        agent: (msg) => {
          if (msg.action === 'stop') { win && win.webContents.send('island:agent-action', { action: 'stop', id: msg.id }); return { ok: true }; }
          if (msg.action === 'decide') {
            // Accepted on the same channel the card was pushed on. If it answers
            // the card that is open, the card settles to that decision.
            const open = island.agent && island.agent.confirm;
            const settled = open && (!msg.request_id || msg.request_id === open.requestId) ? island.decideAgent(msg.decision) : null;
            broadcast('agent', island.snapshot().agent);
            return { accepted: true, request_id: msg.request_id || (open && open.requestId) || null, decision: settled };
          }
          island.setAgent(msg.agent || msg);
          broadcast('agent', island.snapshot().agent);
          return { accepted: true };
        },
        shot: (msg) => capture(msg.name),
        eval: async (msg) => (process.env.LUCID_ISLAND_DEBUG ? { value: await win.webContents.executeJavaScript(String(msg.js)) } : { error: 'disabled' }),
      },
      onLog: (line) => { if (process.env.LUCID_ISLAND_DEBUG) console.log('[pipe]', line); },
    });
    pipe.start();

    island.on('change', () => {
      sendAll();
      Paths.writeState(island.snapshot());
    });

    screen.on('display-metrics-changed', place);
    screen.on('display-added', place);
    screen.on('display-removed', place);

    nativeTheme.on('updated', () => { if (win) win.webContents.send('island:theme', { dark: nativeTheme.shouldUseDarkColors, platform: process.platform }); });

    app.on('activate', () => { if (!win) createWindow(); });
  });

  app.on('window-all-closed', (e) => { e.preventDefault && e.preventDefault(); });
  app.on('before-quit', () => { try { agentLink && agentLink.stop(); } catch (_) {} try { pipe && pipe.stop(); } catch (_) {} });
}
