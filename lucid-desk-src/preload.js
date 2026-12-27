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
    open: () => ipcRenderer.invoke('lucid:update:open'),
    onState: (cb) => { ipcRenderer.on('lucid:update:state', (_e, s) => { try { cb(s); } catch (e) {} }); }
  },
  /* The desk agent: the part of LUCID that operates the machine. state() says whether it is running,
     start() brings it up, request() sends one op and returns the agent's own answer - including a
     refusal. Nothing here reports success on the agent's behalf. */
  agent: {
    state: () => ipcRenderer.invoke('lucid:agent:state'),
    start: () => ipcRenderer.invoke('lucid:agent:start'),
    /* A DENY LEAVES THE RENDERER OR IT DOES NOT, AND NOTHING SAID WHICH. Measured 2026-12-27, run 52072447900: the page wrote
       LUCID-DENY sent and the agent's event count stayed at zero, so the command never reached the agent - but "sent" is
       written when the handler CALLS this, not when the invoke leaves. This line is written inside the bridge, so it appears
       in the page console the probe already captures, and it carries the op and the planId the page sent. */
    request: (op, payload, timeoutMs) => {
      try { if (op === 'deny') console.log('LUCID-DENY preload ' + op + ' ' + ((payload && payload.planId) || '')); } catch (e) {}
      return ipcRenderer.invoke('lucid:agent:request', { op, payload, timeoutMs });
    },
    /* onEvent is the agent talking while it works: state, plan, step, progress, result. It returns a
       function that stops listening, because a window that reloads must not stack listeners. */
    onEvent: (cb) => {
      const h = (_e, evt) => { try { cb(evt); } catch (e) {} };
      ipcRenderer.on('lucid:agent:event', h);
      return () => { try { ipcRenderer.removeListener('lucid:agent:event', h); } catch (e) {} };
    }
  },
  platform: process.platform
});
