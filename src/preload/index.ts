import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  getApiKey: () => ipcRenderer.invoke('get-api-key'),
  injectText: (text: string) => ipcRenderer.invoke('inject-text', text),
  saveAudioChunk: (buffer: ArrayBuffer, sampleRate: number) =>
    ipcRenderer.send('save-audio-chunk', { buffer, sampleRate }),
  onToggleDictation: (callback: () => void) => ipcRenderer.on('toggle-dictation', callback),
});
