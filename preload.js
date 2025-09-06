const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fotoflip', {
  selectPhotos: () => ipcRenderer.invoke('select-photos'),
  importPhotos: (filePaths) => ipcRenderer.invoke('import-photos', filePaths),
  processPhotos: (photoIds) => ipcRenderer.invoke('process-photos', photoIds),
  getPhotos: () => ipcRenderer.invoke('get-photos'),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
  clearQueue: () => ipcRenderer.invoke('clear-queue'),
  
  // Event listeners
  onProgress: (callback) => {
    ipcRenderer.on('processing-progress', (event, data) => callback(data));
  },
  onPhotoComplete: (callback) => {
    ipcRenderer.on('photo-complete', (event, data) => callback(data));
  },
  onPhotoError: (callback) => {
    ipcRenderer.on('photo-error', (event, data) => callback(data));
  },
  onOpenPreferences: (callback) => {
    ipcRenderer.on('open-preferences', () => callback());
  }
});