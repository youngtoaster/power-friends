const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('powerFriendsDesktop', {
  isDesktop: true,
  quit: () => ipcRenderer.send('pf-quit'),
  toggleFullscreen: () => ipcRenderer.send('pf-toggle-fullscreen'),
});
