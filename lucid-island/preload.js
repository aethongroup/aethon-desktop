'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const fs = require('fs');
const path = require('path');

const on = (channel) => (cb) => {
  const h = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, h);
  return () => ipcRenderer.removeListener(channel, h);
};

contextBridge.exposeInMainWorld('lucid', {
  onState: on('island:state'),
  onSettings: on('island:settings'),
  onTheme: on('island:theme'),
  onGeometry: on('island:geometry'),
  onView: on('island:view'),
  onCollapse: on('island:collapse'),
  onOpenSettings: on('island:open-settings'),
  onOpenChat: on('island:open-chat'),
  onAgentAction: on('island:agent-action'),
  onVolume: on('island:volume'),

  setSetting: (key, value) => ipcRenderer.invoke('island:set-setting', { key, value }),
  dismiss: (id) => ipcRenderer.invoke('island:notify-dismiss', { id }),
  timer: (action, seconds) => ipcRenderer.invoke('island:timer', { action, seconds }),
  media: (action, extra) => ipcRenderer.invoke('island:media', { action, ...(extra || {}) }),
  openLucid: (query) => ipcRenderer.send('island:open-lucid', { query }),
  agentAction: (action, extra) => ipcRenderer.send('island:agent-action-send', Object.assign({ action }, extra || {})),

  pointer: (over) => ipcRenderer.send('island:pointer', { over }),
  resize: (w, h) => ipcRenderer.send('island:resize', { w, h }),
  focus: (on2) => ipcRenderer.send('island:focus', { on: on2 }),

  // Dropped files: the renderer only gets a File object; the path and size come
  // from the main-side filesystem.
  fileInfo: (file) => {
    try {
      const p = webUtils.getPathForFile(file);
      const st = p ? fs.statSync(p) : null;
      return { path: p || '', name: file.name, size: st ? st.size : (file.size || 0), isDir: st ? st.isDirectory() : false };
    } catch (_) {
      return { path: '', name: file.name, size: file.size || 0, isDir: false };
    }
  },
  openPath: (p) => ipcRenderer.send('island:open-path', { path: p }),
  platform: process.platform,
});
