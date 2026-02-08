import { exec } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

const tempDir = process.env.TEMP || process.env.TMP || 'C:\\Windows\\Temp';
const scriptPath = path.join(tempDir, 'nanotype_caret.ps1');

const caretScript = `
Add-Type -TypeDefinition @"
  using System;
  using System.Runtime.InteropServices;
  public struct RECT { public int Left, Top, Right, Bottom; }
  public struct GUITHREADINFO {
      public int cbSize;
      public int flags;
      public IntPtr hwndActive;
      public IntPtr hwndFocus;
      public IntPtr hwndCapture;
      public IntPtr hwndMenuOwner;
      public IntPtr hwndMoveSize;
      public IntPtr hwndCaret;
      public RECT rcCaret;
  }
  public class Win32 {
      [DllImport("user32.dll")]
      public static extern bool GetGUIThreadInfo(uint idThread, ref GUITHREADINFO lpgui);
      [DllImport("user32.dll")]
      public static extern bool ClientToScreen(IntPtr hWnd, ref System.Drawing.Point lpPoint);
  }
"@ -ReferencedAssemblies System.Drawing

try {
  # 1. Try UI Automation (VS Code, Chrome, Word)
  Add-Type -AssemblyName UIAutomationClient -ErrorAction SilentlyContinue
  Add-Type -AssemblyName UIAutomationTypes -ErrorAction SilentlyContinue
  $element = [System.Windows.Automation.AutomationElement]::FocusedElement
  $pattern = $null
  if ($null -ne $element -and $element.TryGetCurrentPattern([System.Windows.Automation.TextPattern]::Pattern, [ref]$pattern)) {
    $selection = $pattern.GetSelection()
    if ($selection.Length -gt 0) {
      $rects = $selection[0].GetBoundingRectangles()
      if ($rects.Length -gt 0) {
        $r = $rects[0]
        Write-Output "$($r.X),$($r.Y),$($r.Height)"
        exit
      }
    }
  }
} catch { }

try {
  # 2. Fallback to Win32 (Notepad, Legacy)
  $gui = New-Object GUITHREADINFO
  $gui.cbSize = [System.Runtime.InteropServices.Marshal]::SizeOf($gui)
  if ([Win32]::GetGUIThreadInfo(0, [ref]$gui)) {
      $pt = New-Object System.Drawing.Point($gui.rcCaret.Left, $gui.rcCaret.Top)
      if ([Win32]::ClientToScreen($gui.hwndFocus, [ref]$pt)) {
          Write-Output "$($pt.X),$($pt.Y),$($gui.rcCaret.Bottom - $gui.rcCaret.Top)"
          exit
      }
  }
} catch { }

Write-Output "null"
`;

// Pre-write the script once
try {
  fs.writeFileSync(scriptPath, caretScript);
} catch (e) {
  console.error('Failed to write caret script:', e);
}

export const getCaretPosition = (): Promise<{ x: number; y: number; height: number } | null> => {
  return new Promise((resolve) => {
    // We run the script file directly
    const command = `powershell.exe -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}"`;

    exec(command, (error, stdout) => {
      if (error || !stdout) {
        resolve(null);
        return;
      }

      const output = stdout.trim();
      if (output === 'null' || !output.includes(',')) {
        resolve(null);
        return;
      }

      const parts = output.split(',');
      if (parts.length === 3) {
        resolve({
          x: Math.round(parseFloat(parts[0])),
          y: Math.round(parseFloat(parts[1])),
          height: Math.round(parseFloat(parts[2])),
        });
      } else {
        resolve(null);
      }
    });
  });
};
