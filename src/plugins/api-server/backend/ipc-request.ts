import { Mutex } from 'async-mutex';
import { type BrowserWindow, ipcMain } from 'electron';

const DEFAULT_TIMEOUT_MS = 5000;
const channelMutexes = new Map<string, Mutex>();

const getMutex = (channel: string): Mutex => {
  let mutex = channelMutexes.get(channel);
  if (!mutex) {
    mutex = new Mutex();
    channelMutexes.set(channel, mutex);
  }
  return mutex;
};

/**
 * Serialized request/reply over Electron IPC with a bounded timeout and
 * guaranteed listener cleanup so concurrent HTTP/MCP callers never steal
 * each other's responses or leak `ipcMain.once` listeners.
 */
export const requestIpcResponse = async <T>(
  window: BrowserWindow,
  requestChannel: string,
  responseChannel: string,
  args: unknown[] = [],
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<T | undefined> => {
  if (window.isDestroyed() || window.webContents.isDestroyed()) {
    return undefined;
  }

  return getMutex(responseChannel).runExclusive(
    () =>
      new Promise<T | undefined>((resolve) => {
        if (window.isDestroyed() || window.webContents.isDestroyed()) {
          resolve(undefined);
          return;
        }

        let settled = false;
        const finish = (value: T | undefined) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          ipcMain.removeListener(responseChannel, handler);
          resolve(value);
        };

        const handler = (_event: Electron.IpcMainEvent, payload: T) => {
          finish(payload);
        };

        const timer = setTimeout(() => {
          finish(undefined);
        }, timeoutMs);

        ipcMain.once(responseChannel, handler);
        try {
          window.webContents.send(requestChannel, ...args);
        } catch {
          finish(undefined);
        }
      }),
  );
};
