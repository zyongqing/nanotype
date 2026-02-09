import { spawn, ChildProcess } from 'child_process';
import * as path from 'path';
import * as readline from 'readline';
import * as fs from 'fs';

let bridgeProcess: ChildProcess | null = null;
let rl: readline.Interface | null = null;
const commandQueue: { cmd: object; resolve: (res: any) => void }[] = [];
let isProcessing = false;

// Determine bridge path based on environment
const getBridgePath = () => {
  const devPath = path.join(
    __dirname,
    '../../src-native/bridge/target/release/nanotype-bridge.exe'
  );
  const debugPath = path.join(
    __dirname,
    '../../src-native/bridge/target/debug/nanotype-bridge.exe'
  );

  if (fs.existsSync(devPath)) return devPath;
  if (fs.existsSync(debugPath)) return debugPath;
  return 'nanotype-bridge.exe'; // Fallback to PATH
};

const processQueue = () => {
  if (isProcessing || commandQueue.length === 0 || !bridgeProcess) return;
  isProcessing = true;

  const { cmd, resolve } = commandQueue.shift()!;

  const timeoutId = setTimeout(() => {
    cleanupAndResolve(null);
  }, 2000);

  const cleanupAndResolve = (result: any) => {
    clearTimeout(timeoutId);
    rl?.removeAllListeners('line');
    resolve(result);
    isProcessing = false;
    processQueue();
  };

  rl?.once('line', (line) => {
    try {
      const resp = JSON.parse(line.trim());
      if (resp.status === 'ok') {
        cleanupAndResolve(resp.data || 'OK');
      } else if (resp.status === 'fallback') {
        cleanupAndResolve('FALLBACK');
      } else {
        cleanupAndResolve(null);
      }
    } catch (e) {
      cleanupAndResolve(null);
    }
  });

  bridgeProcess.stdin?.write(JSON.stringify(cmd) + '\n');
};

const startBridge = () => {
  if (bridgeProcess) return;

  const bridgePath = getBridgePath();
  console.log(`[Bridge] Starting native bridge: ${bridgePath}`);

  bridgeProcess = spawn(bridgePath, [], {
    stdio: ['pipe', 'pipe', 'inherit'],
  });

  rl = readline.createInterface({ input: bridgeProcess.stdout!, terminal: false });

  bridgeProcess.on('exit', (code) => {
    console.log(`[Bridge] Native bridge exited with code ${code}`);
    bridgeProcess = null;
    rl = null;
    isProcessing = false;
  });

  bridgeProcess.on('error', (err) => {
    console.error(`[Bridge] Failed to start native bridge: ${err.message}`);
  });

  processQueue();
};

export const getCaretPosition = (): Promise<{ x: number; y: number; height: number } | null> => {
  return new Promise((resolve) => {
    if (!bridgeProcess) startBridge();
    commandQueue.push({ cmd: { cmd: 'get' }, resolve });
    processQueue();
  });
};

export const getContext = (): Promise<string | null> => {
  return new Promise((resolve) => {
    if (!bridgeProcess) startBridge();
    commandQueue.push({
      cmd: { cmd: 'get_context' },
      resolve: (res: any) => {
        if (res && typeof res === 'string') {
          const safe = res.replace(/\r/g, '\\r').replace(/\n/g, '\\n');
          console.log(
            `[Bridge] Context Found (${res.length} chars): "${safe.substring(Math.max(0, safe.length - 30))}..."`
          );
        }
        resolve(res);
      },
    });
    processQueue();
  });
};

export const injectTextDirect = (text: string): Promise<'OK' | 'FALLBACK'> => {
  return new Promise((resolve) => {
    if (!bridgeProcess) startBridge();
    commandQueue.push({
      cmd: { cmd: 'inject', text },
      resolve: (res: any) => resolve(res || 'FALLBACK'),
    });
    processQueue();
  });
};
