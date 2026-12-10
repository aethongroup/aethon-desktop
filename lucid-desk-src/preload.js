const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('aethonDesktop', {
  fetch: (url, method, auth, body) => ipcRenderer.invoke('aethon:fetch', { url, method, auth, body }),
  beginAuth: () => ipcRenderer.invoke('aethon:beginAuth'),
  setTheme: (t) => ipcRenderer.invoke('lucid:theme', t),
  micStatus: () => ipcRenderer.invoke('lucid:micStatus'),
  askMic: () => ipcRenderer.invoke('lucid:askMic'),
  openPrivacy: () => ipcRenderer.invoke('lucid:openPrivacy'),
  winClose: () => ipcRenderer.send('lucid:winClose'),
  winMinimize: () => ipcRenderer.send('lucid:winMinimize'),
  winToggleMax: () => ipcRenderer.send('lucid:winToggleMax'),
  update: {
    state: () => ipcRenderer.invoke('lucid:update:state'),
    check: () => ipcRenderer.invoke('lucid:update:check'),
    download: () => ipcRenderer.invoke('lucid:update:download'),
    onState: (cb) => { ipcRenderer.on('lucid:update:state', (_e, s) => { try { cb(s); } catch (e) {} }); }
  },
  /* The desk agent: the part of LUCID that operates the machine. state() says whether it is running,
     start() brings it up, request() sends one op and returns the agent's own answer - including a
     refusal. Nothing here reports success on the agent's behalf. */
  agent: {
    state: () => ipcRenderer.invoke('lucid:agent:state'),
    start: () => ipcRenderer.invoke('lucid:agent:start'),
    request: (op, payload, timeoutMs) => ipcRenderer.invoke('lucid:agent:request', { op, payload, timeoutMs })
  },
  platform: process.platform
});
