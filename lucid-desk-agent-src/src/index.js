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

const VERSION = '0.1.0';
const DEFAULT_PIPE = process.platform === 'win32' ? '\\\\.\\pipe\\lucid-agent-v1' : path.join(os.tmpdir(), 'lucid-agent-v1.sock');

function readContacts(file) {
  return async () => {
    if (!file) return [];
    try { return JSON.parse(await fs.promises.readFile(file, 'utf8')); }
    catch { return []; }
  };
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
  const perms = new Permissions({ onRequest: () => {} });
  if (c.grantsFile) {
    try { perms.load(JSON.parse(fs.readFileSync(c.grantsFile, 'utf8'))); } catch {}
  }
  const deps = {
    emit,
    planner,
    perms,
    contacts: readContacts(c.contactsFile),
    workspace: c.workspace || process.cwd(),
    downloadsFolder: c.downloadsFolder || path.join(os.homedir(), 'Downloads'),
    defaultChannel: c.defaultChannel || 'compose',
    llm: c.llm || null,
    vision: c.vision || null,
    convert: c.convert || makeConverter(),
    compose: c.compose || (async (d) => ({ ok: true, prepared: true, note: 'compose adapter not configured' })),
    telegramBotToken: c.telegramBotToken || null,
    telegramSend: c.telegramSend || (async () => ({ ok: false, reason: 'no_telegram' })),
    win: c.win || { screen, uia, input, clipboard, apps }
  };
  return new Agent(deps);
}

function startServer(config) {
  const c = config || {};
  const pipePath = c.pipePath || DEFAULT_PIPE;
  let agent;
  const bridge = createBridge({
    handshake: {
      app: 'lucid-agent',
      version: VERSION,
      caps: ['plan', 'screen', 'input', 'files', 'clipboard', 'send', 'stop', 'permissions'],
      protocol: 'ndjson',
      surfaces: ['windows']
    },
    onMessage: (msg, reply) => agent.handle(msg)
  });
  agent = createAgent(Object.assign({}, c, { emit: (e) => bridge.broadcast(e) }));
  return bridge.listen(pipePath).then(() => ({ bridge, agent, pipePath }));
}

if (require.main === module) {
  const pipePath = process.env.LUCID_AGENT_PIPE || DEFAULT_PIPE;
  startServer({
    pipePath,
    workspace: process.env.LUCID_WORKSPACE || process.cwd(),
    contactsFile: process.env.LUCID_CONTACTS || null,
    grantsFile: process.env.LUCID_GRANTS || null
  }).then(({ pipePath }) => {
    process.stdout.write('lucid-agent listening on ' + pipePath + '\n');
  }).catch((e) => {
    process.stderr.write('lucid-agent failed to start: ' + (e && e.message) + '\n');
    process.exit(1);
  });
  process.on('SIGINT', () => process.exit(0));
}

module.exports = { createAgent, startServer, VERSION, DEFAULT_PIPE };
