// This is used for to control the songs
import { type BrowserWindow, ipcMain } from 'electron';

import { LikeType } from '@/types/datahost-get-state';

// see protocol-handler.ts
type ArgsType<T> = T | string | string[] | undefined;

const parseNumberFromArgsType = (args: ArgsType<number>): number | null => {
  let raw: string | number | undefined;
  if (typeof args === 'number') {
    raw = args;
  } else if (typeof args === 'string') {
    raw = args;
  } else if (Array.isArray(args)) {
    raw = args[0];
  } else {
    return null;
  }

  if (typeof raw === 'string' && raw.trim() === '') {
    return null;
  }

  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
};

const parseBooleanFromArgsType = (args: ArgsType<boolean>): boolean | null => {
  if (typeof args === 'boolean') {
    return args;
  }
  const raw =
    typeof args === 'string' ? args : Array.isArray(args) ? args[0] : undefined;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return null;
};

const parseStringFromArgsType = (args: ArgsType<string>): string | null => {
  if (typeof args === 'string') {
    return args;
  }
  if (Array.isArray(args) && typeof args[0] === 'string') {
    return args[0];
  }
  return null;
};

const ALLOWED_QUEUE_POSITIONS = new Set([
  'INSERT_AT_END',
  'INSERT_AFTER_CURRENT_VIDEO',
]);
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export const getSongControls = (win: BrowserWindow) => {
  const sendSafe = (channel: string, ...args: unknown[]) => {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send(channel, ...args);
    }
  };

  return {
    // Playback
    previous: () => sendSafe('peard:previous-video'),
    next: () => sendSafe('peard:next-video'),
    play: () => sendSafe('peard:play'),
    pause: () => sendSafe('peard:pause'),
    playPause: () => sendSafe('peard:toggle-play'),
    like: () => sendSafe('peard:update-like', LikeType.Like),
    dislike: () => sendSafe('peard:update-like', LikeType.Dislike),
    seekTo: (seconds: ArgsType<number>) => {
      const secondsNumber = parseNumberFromArgsType(seconds);
      if (secondsNumber !== null && secondsNumber >= 0) {
        sendSafe('peard:seek-to', secondsNumber);
      }
    },
    goBack: (seconds: ArgsType<number>) => {
      const secondsNumber = parseNumberFromArgsType(seconds);
      if (secondsNumber !== null) {
        sendSafe('peard:seek-by', -Math.abs(secondsNumber));
      }
    },
    goForward: (seconds: ArgsType<number>) => {
      const secondsNumber = parseNumberFromArgsType(seconds);
      if (secondsNumber !== null) {
        sendSafe('peard:seek-by', secondsNumber);
      }
    },
    requestShuffleInformation: () => {
      sendSafe('peard:get-shuffle');
    },
    shuffle: () => sendSafe('peard:shuffle'),
    switchRepeat: (n: ArgsType<number> = 1) => {
      const repeat = parseNumberFromArgsType(n);
      if (repeat !== null && repeat >= 1) {
        sendSafe('peard:switch-repeat', Math.min(10, Math.floor(repeat)));
      }
    },
    // General
    setVolume: (volume: ArgsType<number>) => {
      const volumeNumber = parseNumberFromArgsType(volume);
      if (volumeNumber !== null) {
        sendSafe(
          'peard:update-volume',
          Math.min(100, Math.max(0, volumeNumber)),
        );
      }
    },
    setFullscreen: (isFullscreen: ArgsType<boolean>) => {
      const isFullscreenValue = parseBooleanFromArgsType(isFullscreen);
      if (isFullscreenValue !== null && !win.isDestroyed()) {
        win.setFullScreen(isFullscreenValue);
        sendSafe('peard:click-fullscreen-button', isFullscreenValue);
      }
    },
    requestFullscreenInformation: () => {
      sendSafe('peard:get-fullscreen');
    },
    requestQueueInformation: () => {
      sendSafe('peard:get-queue');
    },
    muteUnmute: () => sendSafe('peard:toggle-mute'),
    openSearchBox: () => {
      if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
        win.webContents.sendInputEvent({
          type: 'keyDown',
          keyCode: '/',
        });
      }
    },
    // Queue
    addSongToQueue: (videoId: string, queueInsertPosition: string) => {
      const videoIdValue = parseStringFromArgsType(videoId);
      if (videoIdValue === null || !VIDEO_ID_RE.test(videoIdValue)) return;

      const safePosition = ALLOWED_QUEUE_POSITIONS.has(queueInsertPosition)
        ? queueInsertPosition
        : 'INSERT_AT_END';

      sendSafe('peard:add-to-queue', videoIdValue, safePosition);
    },
    moveSongInQueue: (
      fromIndex: ArgsType<number>,
      toIndex: ArgsType<number>,
    ) => {
      const fromIndexValue = parseNumberFromArgsType(fromIndex);
      const toIndexValue = parseNumberFromArgsType(toIndex);
      if (fromIndexValue === null || toIndexValue === null) return;

      sendSafe(
        'peard:move-in-queue',
        Math.max(0, Math.floor(fromIndexValue)),
        Math.max(0, Math.floor(toIndexValue)),
      );
    },
    removeSongFromQueue: (index: ArgsType<number>) => {
      const indexValue = parseNumberFromArgsType(index);
      if (indexValue === null) return;

      sendSafe('peard:remove-from-queue', Math.max(0, Math.floor(indexValue)));
    },
    setQueueIndex: (index: ArgsType<number>) => {
      const indexValue = parseNumberFromArgsType(index);
      if (indexValue === null) return;

      sendSafe('peard:set-queue-index', Math.max(0, Math.floor(indexValue)));
    },
    clearQueue: () => sendSafe('peard:clear-queue'),

    search: (query: string, params?: string, continuation?: string) =>
      new Promise((resolve) => {
        if (win.isDestroyed() || win.webContents.isDestroyed()) {
          resolve(undefined);
          return;
        }
        let settled = false;
        const finish = (value: unknown) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          ipcMain.removeListener('peard:search-results', onResult);
          resolve(value);
        };
        const onResult = (_: Electron.IpcMainEvent, result: unknown) => {
          finish(result);
        };
        const timer = setTimeout(() => finish(undefined), 5000);
        ipcMain.once('peard:search-results', onResult);
        sendSafe('peard:search', query, params, continuation);
      }),
  };
};
