import { spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';

let psProcess: ChildProcess | null = null;
let rl: readline.Interface | null = null;
const commandQueue: { cmd: string; resolve: (res: any) => void }[] = [];
let isProcessing = false;

const tempDir = process.env.TEMP || process.env.TMP || 'C:\\Windows\\Temp';
const sidecarScriptPath = path.join(tempDir, 'nanotype_sidecar.ps1');

const sidecarScript = `
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$ErrorActionPreference = "SilentlyContinue"

while ($true) {
    $cmd = [Console]::In.ReadLine()
    if ($null -eq $cmd) { break }
    
    try {
        $element = [System.Windows.Automation.AutomationElement]::FocusedElement
        if ($null -ne $element) {
            # Chromium/VSCode Drilling
            if ($element.Current.ClassName -match "Chrome" -or $element.Current.ClassName -match "Codelens") {
                $docCond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::IsTextPatternAvailableProperty, $true)
                $child = $element.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $docCond)
                if ($null -ne $child) { $element = $child }
            }

            $pattern = $null
            if ($element.TryGetCurrentPattern([System.Windows.Automation.TextPattern]::Pattern, [ref]$pattern)) {
                $selection = $pattern.GetSelection()
                if ($selection.Length -gt 0) {
                    if ($cmd -eq "get") {
                        $r = $selection[0].GetBoundingRectangles()[0]
                        if ($r.X -gt 1 -and $r.Y -gt 1 -and $r.Width -lt 500) {
                            [Console]::Out.WriteLine("$($r.X),$($r.Y),$($r.Height)")
                            continue
                        }
                    } elseif ($cmd -eq "get_context") {
                        $range = $selection[0].Clone()
                        $range.MoveEndpointByUnit([System.Windows.Automation.Text.TextPatternRangeEndpoint]::Start, [System.Windows.Automation.Text.TextUnit]::Character, -500)
                        $text = $range.GetText(-1)
                        
                        if ($null -ne $text) {
                            $bytes = [System.Text.Encoding]::UTF8.GetBytes($text)
                            [Console]::Out.WriteLine("CTX:$([Convert]::ToBase64String($bytes))")
                            continue
                        }
                    }
                }
            }
        }
    } catch {}
    
    [Console]::Out.WriteLine("null")
}
`;

const processQueue = () => {
  if (isProcessing || commandQueue.length === 0 || !psProcess) return;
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
    const output = line.trim();
    if (output === 'null' || output === '') {
      cleanupAndResolve(null);
    } else if (output.startsWith('CTX:')) {
      try {
        const decoded = Buffer.from(output.substring(4), 'base64').toString('utf8');
        cleanupAndResolve(decoded);
      } catch (_e) {
        cleanupAndResolve(null);
      }
    } else if (output.includes(',')) {
      const p = output.split(',');
      cleanupAndResolve({ x: parseFloat(p[0]), y: parseFloat(p[1]), height: parseFloat(p[2]) });
    } else {
      cleanupAndResolve(null);
    }
  });

  psProcess.stdin?.write(`${cmd}\n`);
};

const startSidecar = () => {
  if (psProcess) return;
  try {
    fs.writeFileSync(sidecarScriptPath, sidecarScript, 'utf8');
  } catch (_e) {
    // Ignore script write errors
  }
  psProcess = spawn('powershell.exe', [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    sidecarScriptPath,
  ]);
  rl = readline.createInterface({ input: psProcess.stdout!, terminal: false });
  psProcess.on('exit', () => {
    psProcess = null;
    rl = null;
    isProcessing = false;
  });
  processQueue();
};

export const getCaretPosition = (): Promise<{ x: number; y: number; height: number } | null> => {
  return new Promise((resolve) => {
    if (!psProcess) startSidecar();
    commandQueue.push({ cmd: 'get', resolve });
    processQueue();
  });
};

export const getContext = (): Promise<string | null> => {
  return new Promise((resolve) => {
    if (!psProcess) startSidecar();
    commandQueue.push({
      cmd: 'get_context',
      resolve: (res: any) => {
        if (res) {
          const safe = res.replace(/\r/g, '\\r').replace(/\n/g, '\\n');
          console.log(
            `[Sidecar] Context Found (${res.length} chars): "${safe.substring(Math.max(0, safe.length - 30))}..."`
          );
        }
        resolve(res);
      },
    });
    processQueue();
  });
};
