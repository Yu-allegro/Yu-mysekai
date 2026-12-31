const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mysekaiDesktop', {
  getInfo: () => ipcRenderer.invoke('app:getInfo'),
  loadConfig: () => ipcRenderer.invoke('config:load'),
  saveConfig: (cfg) => ipcRenderer.invoke('config:save', cfg),
  importServerJson: () => ipcRenderer.invoke('config:importServerJson'),
  loadCachedState: (region) => ipcRenderer.invoke('state:load', region),
  saveCachedState: (stateObj, region) => ipcRenderer.invoke('state:save', stateObj, region),
  syncFromServer: (cfg, region) => ipcRenderer.invoke('sync:pull', cfg, region),
  uploadSuiteToHaruki: (cfg, opts) => ipcRenderer.invoke('haruki:uploadSuite', cfg, opts),
  openArchiveDir: () => ipcRenderer.invoke('app:openArchiveDir'),
  checkUpdate: (cfg) => ipcRenderer.invoke('update:check', cfg),
  applyWebUpdate: (cfg, manifest) => ipcRenderer.invoke('update:applyWeb', cfg, manifest),
  downloadShellUpdate: (cfg, manifest) => ipcRenderer.invoke('update:downloadShell', cfg, manifest),
  resetOta: () => ipcRenderer.invoke('update:resetOta'),
});
