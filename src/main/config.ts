import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';

export interface Settings {
  hotkey: string;
  geminiModel: string;
  deepgramModelEN: string;
  deepgramModelZH: string;
  restoreDelay: number;
}

const DEFAULT_SETTINGS: Settings = {
  hotkey: 'CommandOrControl+Space',
  geminiModel: 'gemini-flash-latest',
  deepgramModelEN: 'nova-3',
  deepgramModelZH: 'nova-2',
  restoreDelay: 800,
};

const configPath = path.join(app.getPath('userData'), 'settings.json');

export const loadSettings = (): Settings => {
  try {
    if (fs.existsSync(configPath)) {
      const data = fs.readFileSync(configPath, 'utf-8');
      return { ...DEFAULT_SETTINGS, ...JSON.parse(data) };
    }
  } catch (e) {
    console.error('[Config] Failed to load settings:', e);
  }
  return DEFAULT_SETTINGS;
};

export const saveSettings = (settings: Settings) => {
  try {
    fs.writeFileSync(configPath, JSON.stringify(settings, null, 2), 'utf-8');
    console.log('[Config] Settings saved to:', configPath);
  } catch (e) {
    console.error('[Config] Failed to save settings:', e);
  }
};
