import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  getApiKey: () => ipcRenderer.invoke('get-api-key'),
  injectText: (text: string) => ipcRenderer.invoke('inject-text', text),
  saveAudioChunk: (buffer: ArrayBuffer) => ipcRenderer.send('save-audio-chunk', buffer),
});
