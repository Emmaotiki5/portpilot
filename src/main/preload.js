'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('portPilot', {
  listPorts: () => ipcRenderer.invoke('ports:list'),
  killProcess: (pid) => ipcRenderer.invoke('ports:kill', pid),
  openUrl: (url) => ipcRenderer.invoke('ports:openUrl', url),
  copyText: (text) => ipcRenderer.invoke('ports:copy', text),
});
