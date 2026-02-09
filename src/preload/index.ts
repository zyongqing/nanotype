import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  getApiKey: () => ipcRenderer.invoke('get-api-key'),
  injectText: (text: string) => ipcRenderer.invoke('inject-text', text),
  saveAudioChunk: (buffer: ArrayBuffer, sampleRate: number) =>
    ipcRenderer.send('save-audio-chunk', { buffer, sampleRate }),
  onToggleDictation: (callback: () => void) => ipcRenderer.on('toggle-dictation', callback),
  getCaretPosition: () => ipcRenderer.invoke('get-caret-position'),
  getContext: () => ipcRenderer.invoke('get-context'),
  getScaleFactor: () => ipcRenderer.invoke('get-scale-factor'),
  setIgnoreMouse: (ignore: boolean) => ipcRenderer.send('set-ignore-mouse', ignore),
  setFocusable: (focusable: boolean) => ipcRenderer.send('set-focusable', focusable),
  refineText: (text: string, context: string | null) =>
    ipcRenderer.invoke('refine-text', { text, context }),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  updateSettings: (settings: any) => ipcRenderer.invoke('update-settings', settings),
});
