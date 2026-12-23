'use strict';

const { app, BrowserWindow, ipcMain, shell, clipboard } = require('electron');
const path = require('path');
const { listPorts, killProcess } = require('./portService');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1120,
    height: 740,
    minWidth: 860,
    minHeight: 560,
    backgroundColor: '#0f1217',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#0f1217',
      symbolColor: '#e5e9f0',
      height: 40,
    },
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });
}

ipcMain.handle('ports:list', async () => listPorts());
ipcMain.handle('ports:kill', async (_e, pid) => killProcess(pid));
ipcMain.handle('ports:openUrl', async (_e, url) => {
  if (/^https?:\/\/localhost:\d+/i.test(url)) {
    await shell.openExternal(url);
    return true;
  }
  return false;
});
ipcMain.handle('ports:copy', (_e, text) => {
  clipboard.writeText(String(text ?? ''));
  return true;
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
