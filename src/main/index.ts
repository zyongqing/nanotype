import {
  app,
  BrowserWindow,
  shell,
  ipcMain,
  clipboard,
  systemPreferences,
  globalShortcut,
  screen,
} from 'electron';
import { join } from 'path';
import { electronApp, optimizer, is } from '@electron-toolkit/utils';
import * as dotenv from 'dotenv';
import { exec } from 'child_process';
import * as fs from 'fs';
import { getCaretPosition, getContext, injectTextDirect } from './windows-interop';
import { loadSettings, saveSettings, Settings } from './config';
import { GoogleGenAI } from '@google/genai';
import { HttpsProxyAgent } from 'https-proxy-agent';

dotenv.config();

// Initialize Gemini with the new @google/genai SDK
let genAI: any = null;
const modelName = process.env.GEMINI_MODEL_NAME || 'gemini-flash-latest';
const systemInstruction = fs.readFileSync(
  join(__dirname, '../../src/main/gemini-instructions.md'),
  'utf-8'
);

if (process.env.GEMINI_API_KEY) {
  const proxyUrl = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;

  if (proxyUrl) {
    console.log(`[Main] Using Proxy for Gemini: ${proxyUrl}`);
    const agent = new HttpsProxyAgent(proxyUrl);
    const nodeFetch = require('node-fetch');

    global.fetch = (url: any, options: any) => {
      return nodeFetch(url, { ...options, agent });
    };
  }

  genAI = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
  });
}

// Settings and Hotkey state
let currentSettings = loadSettings();

function registerGlobalHotkey(mainWindow: BrowserWindow): void {
  globalShortcut.unregisterAll();
  const ret = globalShortcut.register(currentSettings.hotkey, () => {
    console.log(`Global Hotkey Pressed: ${currentSettings.hotkey}`);
    mainWindow.webContents.send('toggle-dictation');
  });

  if (!ret) {
    console.error(`Registration failed for hotkey: ${currentSettings.hotkey}`);
  } else {
    console.log(`Hotkey registered: ${currentSettings.hotkey}`);
  }
}

function createWindow(): void {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.bounds;

  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: width,
    height: height,
    x: 0,
    y: 0,
    show: false,
    autoHideMenuBar: true,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false, // Prevents focus stealing - essential for injection
    hasShadow: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
    },
  });

  // Make the window click-through by default, but allow hover detection
  mainWindow.setIgnoreMouseEvents(true, { forward: true });

  ipcMain.on('set-ignore-mouse', (_, ignore: boolean) => {
    mainWindow.setIgnoreMouseEvents(ignore, { forward: true });
  });

  ipcMain.on('set-focusable', (_, focusable: boolean) => {
    mainWindow.setFocusable(focusable);
    if (focusable) {
      mainWindow.focus();
    }
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow.showInactive();
    if (is.dev) {
      mainWindow.webContents.openDevTools({ mode: 'detach' });
    }
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: 'deny' };
  });

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL']);
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }

  // Register Global Hotkey
  registerGlobalHotkey(mainWindow);
}

const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const mainWindow = BrowserWindow.getAllWindows()[0];
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    // Set app user model id for windows
    electronApp.setAppUserModelId('com.electron');

    if (process.platform === 'darwin') {
      await systemPreferences.askForMediaAccess('microphone');
    }

    // Default open or close DevTools by F12 in development
    // and ignore CommandOrControl + R in production.
    // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
    app.on('browser-window-created', (_, window) => {
      optimizer.watchWindowShortcuts(window);
    });

    ipcMain.handle('get-api-key', () => process.env.DEEPGRAM_API_KEY);

    ipcMain.handle('get-scale-factor', () => {
      return screen.getPrimaryDisplay().scaleFactor;
    });

    ipcMain.handle('get-settings', () => currentSettings);

    ipcMain.handle('update-settings', (_, newSettings: Settings) => {
      currentSettings = newSettings;
      saveSettings(currentSettings);

      // Update Hotkey dynamically
      const mainWindow = BrowserWindow.getAllWindows()[0];
      if (mainWindow) {
        registerGlobalHotkey(mainWindow);
      }
      return { success: true };
    });

    ipcMain.handle('refine-text', async (_, { text, context }) => {
      if (!genAI) return { text, error: 'No Model' };
      try {
        const fullPrompt = context
          ? `CONTEXT:\n"""\n${context}\n"""\n\nUSER_INPUT: "${text}"`
          : text;

        if (context) {
          // Escape all control chars for safe terminal logging
          const safeContext = context
            .replace(/\r/g, '\\r')
            .replace(/\n/g, '\\n')
            .replace(/\t/g, '\\t');
          console.log(`[Main] Gemini Context: "${safeContext}"`);
        }
        console.log(`[Main] Gemini Input: "${text}"`);

        const result = await Promise.race([
          genAI.models.generateContent({
            model: modelName,
            contents: [{ role: 'user', parts: [{ text: fullPrompt }] }],
            config: {
              systemInstruction: systemInstruction,
            },
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Gemini Timeout')), 5000)),
        ]);

        const refined = result.text || '';
        const cleaned = refined.trim().replace(/^"|"$/g, '');

        if (!cleaned) {
          console.warn('[Main] Gemini returned empty text');
          return { text }; // Fallback to raw
        }

        console.log(`[Main] Gemini Refined: "${cleaned}"`);
        return { text: cleaned };
      } catch (e: any) {
        const msg = e.message || e;
        console.error('[Main] Gemini Error:', msg);
        return { text, error: msg };
      }
    });

    ipcMain.handle('get-caret-position', async () => {
      try {
        return await getCaretPosition();
      } catch (_e) {
        console.error(_e);
        return null;
      }
    });

    ipcMain.handle('get-context', async () => {
      try {
        return await getContext();
      } catch (e) {
        return null;
      }
    });

    const injectionQueue: string[] = [];

    let isProcessingQueue = false;

    let sessionOriginalClipboard: string | null = null;

    let restoreTimeout: any = null;

    const processQueue = async () => {
      if (isProcessingQueue) return;

      isProcessingQueue = true;

      if (restoreTimeout) clearTimeout(restoreTimeout);

      // Capture original clipboard ONLY at the start of a session

      if (sessionOriginalClipboard === null) {
        sessionOriginalClipboard = clipboard.readText();

        console.log('[Main] Session started. Captured original clipboard.');
      }

      while (injectionQueue.length > 0) {
        const text = injectionQueue.shift()!;

        const startTime = Date.now();

        // Step 1: Try Direct UIA Injection

        console.log(`[Main] Attempting Direct UIA Injection for: "${text}"`);

        const directResult = await injectTextDirect(text);

        if (directResult === 'OK') {
          console.log(`[Main] Direct Injection SUCCESS (${Date.now() - startTime}ms).`);

          // Tiny pacing delay

          await new Promise((resolve) => setTimeout(resolve, 20));

          continue;
        }

        console.log('[Main] Direct Injection failed. Falling back to Clipboard Dance.');

        // Step 2: Fallback to Clipboard Dance

        const oldText = clipboard.readText();

        clipboard.writeText(text);

        // Wait for clipboard to settle

        await new Promise((resolve) => setTimeout(resolve, 50));

        // Send Paste Command

        await new Promise<void>((resolve) => {
          const command = `powershell -Command "(New-Object -ComObject WScript.Shell).SendKeys('^v')"`;

          exec(command, (error) => {
            if (error) console.error(`[Main] Injection Error: ${error}`);

            // Mandatory wait for target app to finish pasting before we restore or move on

            setTimeout(() => {
              clipboard.writeText(oldText);

              resolve();
            }, 600);
          });
        });
      }

      // Schedule restoration of the original session clipboard

      if (sessionOriginalClipboard !== null) {
        if (restoreTimeout) clearTimeout(restoreTimeout);

        restoreTimeout = setTimeout(() => {
          if (injectionQueue.length === 0 && sessionOriginalClipboard !== null) {
            console.log('[Main] Session finished. Restoring original clipboard.');

            clipboard.writeText(sessionOriginalClipboard);

            sessionOriginalClipboard = null;
          }
        }, 800);
      }

      isProcessingQueue = false;
    };

    ipcMain.handle('inject-text', async (_, text: string) => {
      console.log(`[Main] Queueing text: "${text}"`);
      injectionQueue.push(text);
      processQueue();
    });

    // Debug: Save audio chunks to WAV
    const debugWavPath = join(app.getPath('userData'), 'debug_audio.wav');
    let audioStream: any = null;
    let totalDataSize = 0;
    let currentSampleRate = 16000;

    // Simple WAV Header Writer
    function writeWavHeader(sampleRate: number, dataSize: number = 0) {
      const buffer = Buffer.alloc(44);
      const fileSize = 44 + dataSize;
      // RIFF chunk
      buffer.write('RIFF', 0);
      buffer.writeUInt32LE(fileSize - 8, 4);
      buffer.write('WAVE', 8);
      // fmt sub-chunk
      buffer.write('fmt ', 12);
      buffer.writeUInt32LE(16, 16); // Subchunk1Size
      buffer.writeUInt16LE(1, 20); // AudioFormat (PCM)
      buffer.writeUInt16LE(1, 22); // NumChannels (Mono)
      buffer.writeUInt32LE(sampleRate, 24); // SampleRate
      buffer.writeUInt32LE(sampleRate * 2, 28); // ByteRate (SampleRate * NumChannels * BitsPerSample/8)
      buffer.writeUInt16LE(2, 32); // BlockAlign
      buffer.writeUInt16LE(16, 34); // BitsPerSample
      // data sub-chunk
      buffer.write('data', 36);
      buffer.writeUInt32LE(dataSize, 40);
      return buffer;
    }

    ipcMain.on('save-audio-chunk', (_, { buffer, sampleRate }) => {
      if (!audioStream) {
        currentSampleRate = sampleRate || 16000;
        audioStream = fs.createWriteStream(debugWavPath);
        audioStream.write(writeWavHeader(currentSampleRate));
      }

      const chunk = Buffer.from(buffer);
      audioStream.write(chunk);
      totalDataSize += chunk.length;
    });

    // Finalize WAV header on exit
    const finalizeWav = () => {
      if (audioStream) {
        audioStream.end(() => {
          const fd = fs.openSync(debugWavPath, 'r+');
          const header = writeWavHeader(currentSampleRate, totalDataSize);
          fs.writeSync(fd, header, 0, 44, 0);
          fs.closeSync(fd);
          console.log(`Debug audio finalized: ${debugWavPath}`);
        });
        audioStream = null;
      }
    };

    app.on('will-quit', () => {
      finalizeWav();
      // Unregister all shortcuts
      globalShortcut.unregisterAll();
    });

    createWindow();

    app.on('activate', function () {
      // On macOS it's common to re-create a window in the app when the
      // dock icon is clicked and there are no other windows open.
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
