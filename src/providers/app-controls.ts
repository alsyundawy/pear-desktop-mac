import { app, BrowserWindow, ipcMain } from 'electron';

import * as config from '@/config';

const ALLOWED_RELOAD_HOSTS = new Set([
  'music.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com',
  'www.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com',
  '\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com',
]);

const getSafeReloadUrl = (): string => {
  const candidate = config.get('url');
  try {
    const parsed = new URL(candidate);
    if (
      parsed.protocol === 'https:' &&
      ALLOWED_RELOAD_HOSTS.has(parsed.hostname)
    ) {
      return parsed.toString();
    }
  } catch {
    // Fall back to default URL
  }
  return config.defaultConfig.url;
};

export const restart = () => restartInternal();

export const setupAppControls = () => {
  ipcMain.on('peard:restart', restart);
  ipcMain.handle('peard:get-downloads-folder', () => app.getPath('downloads'));
  ipcMain.on('peard:reload', () => {
    const win = BrowserWindow.getFocusedWindow();
    if (win && !win.isDestroyed()) {
      void win.webContents.loadURL(getSafeReloadUrl());
    }
  });
};

function restartInternal() {
  app.relaunch({ execPath: process.env.PORTABLE_EXECUTABLE_FILE });
  // ExecPath will be undefined if not running portable app, resulting in default behavior
  app.quit();
}

function sendToFrontInternal(channel: string, ...args: unknown[]) {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send(channel, ...args);
  }
}

export const sendToFront =
  process.type === 'browser'
    ? sendToFrontInternal
    : () => {
        console.error('sendToFront called from renderer');
      };
