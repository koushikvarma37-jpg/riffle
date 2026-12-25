const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('riffleDesktop', {
  read: () => ipcRenderer.invoke('keys:read'),
  write: (keys) => ipcRenderer.invoke('keys:write', keys),
  ink: (dark) => ipcRenderer.send('chrome:ink', dark),
});
