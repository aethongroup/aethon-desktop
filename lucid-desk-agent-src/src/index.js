'use strict';
// Composition root. LUCID's desktop shell spawns this as one process and talks
// to it over the pipe; the shell never imports the agent's internals.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createBridge } = require('./bridge');
const { defaultPipePath } = require('./pipe-path');
const { Agent } = require('./agent');
const { Permissions } = require('./permissions');
const planner = require('./planner');
const ps = require('./win/ps');
const screen = require('./win/screen');
const uia = require('./win/uia');
const input = require('./win/input');
const clipboard = require('./win/clipboard');
const apps = require('./win/apps');
const excel = require('./win/excel');
const pdfBridge = require('./win/pdf');
const composeMod = require('./compose');
const winCompose = require('./win/compose');
const contactsMod = require('./contacts');
const { ContactStore } = require('./contactstore');
const winContacts = require('./win/contacts');
const hotkeyMod = require('./hotkey');
const winHotkey = require('./win/hotkey');
const notify = require('./win/notify');
const { Timer } = require('./timer');
const { createMedia } = require('./media');

const VERSION = '0.1.0';
const DEFAULT_PIPE = process.platform === 'win32' ? '\\\\.\\pipe\\lucid-agent-v1' : path.join(os.tmpdir(), 'lucid-agent-v1.sock');

// Three sources, strongest first: the numbers he taught LUCID and confirmed,
// then whatever Windows itself knows, then a JSON supplement for anything he
// curates by hand. A taught name shadows an imported one on purpose.
function makeContacts(config) {
  const c = config || {};
  const store = new ContactStore({ file: c.contactsFile, fs });
  let winCache = null;
  let winCacheAt = 0;
  const winList = async () => {
    if (!c.useWindowsContacts) return [];
    const now = Date.now();
    if (winCache && now - winCacheAt < 5 * 60 * 1000) return winCache;
    try {
      const r = await winContacts.list();
      winCache = r && r.ok ? r.contacts : [];
    } catch (e) {
      winCache = [];
    }
    winCacheAt = now;
    return winCache;
  };
  const supplement = async () => {
    if (!c.contactsFile) return [];
    try { return JSON.parse(await fs.promises.readFile(c.contactsFile, 'utf8')); }
    catch { return []; }
  };
  const fn = async () => contactsMod.mergeSources([await store.all(), await winList(), await supplement()]);
  fn.learn = (entry) => store.learn(entry);
  fn.probe = async () => ({ store: await store.all(), windows: await winContacts.list() });
  return fn;
}

// LibreOffice / Word conversion, through the same one-PowerShell-script path.
function makeConverter() {
  return async ({ path: p, to }) => {
    const r = await ps.run('convert.ps1', { Path: p, To: to || 'pdf', OutDir: path.dirname(p) }, { timeoutMs: 120000 });
    return r;
  };
}

function createAgent(config) {
  const c = config || {};
  const emit = c.emit || (() => {});
  // The island's countdown and transport live in this agent, not in the shell, so
  // a timer set over the pipe and a timer drawn on the strip are the same timer.
  const timer = c.timer || new Timer({
    onChange: (t) => emit({ event: 'timer', data: t }),
    onNotify: (n) => emit({ event: 'notify', data: n })
  });
  const media = c.media !== undefined ? c.media : createMedia({
    mock: c.mediaMock,
    onChange: (np) => emit({ event: 'media', data: np }),
    onVolume: (v) => emit({ event: 'volume', data: v })
  });
  /* THE ASK HAS TO LEAVE THE AGENT. This callback was an empty function, so `perms.request` waited its
   * full 120 seconds and then resolved 'deny' - and nothing was ever emitted, so no page, no strip and no
   * row could know a plan had stopped to ask. Measured on Windows run 51521439561 (1.10.153): the step
   * went 'running', the agent card updated, and then ninety seconds of nothing, with no permission event
   * in the trace. A gate nobody can see is a gate that reads as a plan that did nothing. The agent is
   * built below, so the ask is forwarded through a holder set the moment it exists. */
  let agentRef = null;
  const perms = new Permissions({ onRequest: (req) => { if (agentRef) agentRef.emitPermission(req); } });
  if (c.grantsFile) {
    try { perms.load(JSON.parse(fs.readFileSync(c.grantsFile, 'utf8'))); } catch {}
  }
  const deps = {
    emit,
    timer,
    media,
    planner,
    perms,
    contacts: makeContacts(c),
    workspace: c.workspace || process.cwd(),
    downloadsFolder: c.downloadsFolder || path.join(os.homedir(), 'Downloads'),
    defaultChannel: c.defaultChannel || 'compose',
    llm: c.llm || null,
    vision: c.vision || null,
    convert: c.convert || makeConverter(),
    // Compose-only sending is the default because it is the only one that needs
    // nothing from the user's accounts. It opens the app with the approved words
    // ready and stops; the last press is his. A missing opener is a failure, not
    // a quiet success.
    compose: c.compose || composeMod.makeComposer({ open: winCompose.open }),
    summarize: c.summarize || null,
    deck: c.deck || null,
    telegramBotToken: c.telegramBotToken || null,
    telegramSend: c.telegramSend || (async () => ({ ok: false, reason: 'no_telegram' })),
    win: c.win || { screen, uia, input, clipboard, apps, excel, pdf: pdfBridge }
  };
  const agent = new Agent(deps);
  agentRef = agent;
  return agent;
}

// The stop chord is the one control that has to work while a game owns the
// screen. It is a global low-level hook, it lives in its own process, and a
// chord that cannot be parsed is reported rather than silently left unbound.
function startHotkeys(config) {
  const c = config || {};
  const agent = c.agent;
  const broadcast = c.broadcast || (() => {});
  const startListener = c.startListener || winHotkey.start;
  const stopRaw = c.stopChord || process.env.LUCID_STOP_CHORD || 'ctrl+alt+s';
  const stop = hotkeyMod.parseChord(stopRaw);
  if (!stop.ok) {
    const bad = { ok: false, reason: 'stop_chord_invalid', chord: stopRaw, detail: stop };
    broadcast(Object.assign({ v: 1, event: 'hotkey' }, bad));
    return Object.assign({ running: false }, bad);
  }
  const summon = hotkeyMod.parseChord(c.summonChord || process.env.LUCID_SUMMON_CHORD || 'ctrl+alt+l');
  const listener = startListener({
    args: hotkeyMod.toListenerArgs(stop, summon),
    onEvent: (which, msg) => {
      if (which === 'stop') {
        if (agent) agent.handle({ op: 'stop' });
        // Over a fullscreen game a card cannot be seen, so the stop is heard.
        Promise.resolve(notify.stopHeard()).then(
          (r) => broadcast({ v: 1, event: 'hotkey_stop', heard: Boolean(r && r.ok), reason: (r && r.reason) || null }),
          (e) => broadcast({ v: 1, event: 'hotkey_stop', heard: false, reason: String((e && e.message) || e) })
        );
        return;
      }
      if (which === 'summon') { if (agent) agent.handle({ op: 'state' }); return; }
      if (which === 'ready') {
        broadcast({ v: 1, event: 'hotkey', ok: true, stop: stop.chord, summon: summon.ok ? summon.chord : null });
        return;
      }
      if (which === 'error' || which === 'exit') {
        broadcast({ v: 1, event: 'hotkey', ok: false, reason: (msg && msg.reason) || which, error: (msg && msg.error) || null });
      }
    }
  });
  return { ok: true, running: true, stop: stop.chord, summon: summon.ok ? summon.chord : null, listener };
}

function startServer(config) {
  const c = config || {};
  const pipePath = c.pipePath || DEFAULT_PIPE;
  let agent;
  const bridge = createBridge({
    handshake: {
      app: 'lucid-agent',
      version: VERSION,
      caps: ['plan', 'screen', 'input', 'files', 'clipboard', 'send', 'stop', 'permissions', 'timer', 'media'],
      protocol: 'ndjson',
      surfaces: ['windows']
    },
    onMessage: (msg, reply) => {
      // Every op answers, and the answer carries the op's own id. Without the id a
      // caller cannot tell its reply from an event, and a late duplicate can be read
      // as the answer to the next request.
      const id = msg && msg.id;
      // A COMMAND NOTHING DID MUST NOT REPORT SUCCESS. handle() answers an op it does not know with
      // {accepted:false, error:'unknown_op'} and a refused task with ok:false, and both used to be wrapped
      // in ok:true with the refusal hidden inside result. The Windows gate read exactly that on 10 Dec:
      // an unknown op came back as ok:true, and it refused the build - correctly, because a shell cannot
      // tell a refusal from a command that ran.
      Promise.resolve(agent.handle(msg)).then(
        (result) => {
          // THE REPLY IS WRITTEN, OR IT IS NOT - AND THE SHELL CAN SEE WHICH. The agent's stderr reaches the shell's own
          // state (agent-client.js note()), so this line lands in agentState.lastError even when nothing else does.
          if (msg && msg.op === 'deny') {
            try { process.stderr.write('LUCID-AGENT deny reply id=' + String(id) + '\n'); } catch (e) {}
          }
          if (id === undefined || id === null) return;
          const body = result === undefined ? {} : result;
          const refused = Boolean(body && (body.accepted === false || body.ok === false));
          if (refused) {
            // The refusal keeps its own shape inside result, so a caller that wants the detail still has
            // it; what changes is that the envelope no longer says success.
            reply({ id, ok: false, error: String(body.error || body.code || 'refused'), result: body });
          } else {
            reply({ id, ok: true, result: body });
          }
        },
        (e) => { if (id !== undefined && id !== null) reply({ id, ok: false, error: String((e && e.message) || e) }); }
      );
    }
  });
  agent = createAgent(Object.assign({}, c, { emit: (e) => bridge.broadcast(e) }));
  return bridge.listen(pipePath).then(() => {
    // The global hook is a long-lived child process. It is started only when the
    // caller asks for it: a server that always started one kept every test
    // process alive on Windows until the job timed out, because the hook never
    // exits and the runner waits for it. The CLI below asks for it; a test does
    // not.
    let hotkeys = { ok: true, running: false, reason: 'not_requested' };
    if (c.hotkeys) {
      hotkeys = startHotkeys({ agent, broadcast: (e) => bridge.broadcast(e), stopChord: c.stopChord, summonChord: c.summonChord });
    }
    return { bridge, agent, pipePath, hotkeys };
  });
}

if (require.main === module) {
  const pipePath = process.env.LUCID_AGENT_PIPE || DEFAULT_PIPE;
  startServer({
    hotkeys: true,
    pipePath,
    workspace: process.env.LUCID_WORKSPACE || process.cwd(),
    contactsFile: process.env.LUCID_CONTACTS || null,
    useWindowsContacts: process.env.LUCID_WINDOWS_CONTACTS !== '0',
    grantsFile: process.env.LUCID_GRANTS || null
  }).then(({ pipePath }) => {
    process.stdout.write('lucid-agent listening on ' + pipePath + '\n');
  }).catch((e) => {
    process.stderr.write('lucid-agent failed to start: ' + (e && e.message) + '\n');
    process.exit(1);
  });
  process.on('SIGINT', () => process.exit(0));
}

module.exports = { createAgent, startServer, startHotkeys, VERSION, DEFAULT_PIPE, makeContacts };
