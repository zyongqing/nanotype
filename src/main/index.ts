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

dotenv.config();

function createWindow(): void {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const windowWidth = 120;
  const windowHeight = 180;

  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: windowWidth,
    height: windowHeight,
    x: width - windowWidth - 20,
    y: height - windowHeight - 20,
    show: false,
    autoHideMenuBar: true,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false, // Prevents focus stealing
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
    },
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow.showInactive(); // Show without taking focus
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
  const ret = globalShortcut.register('CommandOrControl+Space', () => {
    console.log('Global Hotkey Pressed: Ctrl+Space');
    mainWindow.webContents.send('toggle-dictation');
  });

  if (!ret) {
    console.error('Registration failed for Ctrl+Space');
  }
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

    ipcMain.handle('inject-text', async (_, text: string) => {
      console.log(`[Main] Attempting to inject text: "${text}"`);
      const oldText = clipboard.readText();
      clipboard.writeText(text);
      console.log(`[Main] Clipboard now contains: "${clipboard.readText()}"`);

      // Using WScript.Shell via PowerShell as it's often more reliable in some environments
      const command = `powershell -Command "$wshell = New-Object -ComObject WScript.Shell; $wshell.SendKeys('^v')"`;

      exec(command, (error, stdout, stderr) => {
        if (error) {
          console.error(`[Main] Error injecting text: ${error}`);
          return;
        }
        if (stderr) {
          console.warn(`[Main] PowerShell stderr: ${stderr}`);
        }

        // Small delay before restoring clipboard
        setTimeout(() => {
          clipboard.writeText(oldText);
          console.log(`[Main] Text injection complete and clipboard restored.`);
        }, 500);
      });
    });

    // Debug: Save audio chunks to WAV
    const fs = require('fs');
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
