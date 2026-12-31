import path from 'node:path';

import { app, type BrowserWindow } from 'electron';

import { getSongControls } from './song-controls';

export const APP_PROTOCOL =
  '\u0079\u006f\u0075\u0074\u0075\u0062\u0065\u006d\u0075\u0073\u0069\u0063';

let protocolHandler: ((cmd: string, ...args: string[]) => void) | undefined;

const ALLOWED_PROTOCOL_COMMANDS = new Set([
  'previous',
  'next',
  'play',
  'pause',
  'playPause',
  'like',
  'dislike',
  'seekTo',
  'goBack',
  'goForward',
  'shuffle',
  'switchRepeat',
  'setVolume',
  'setFullscreen',
  'muteUnmute',
  'openSearchBox',
  'addSongToQueue',
  'moveSongInQueue',
  'removeSongFromQueue',
  'setQueueIndex',
  'clearQueue',
]);

export function setupProtocolHandler(win: BrowserWindow) {
  if (process.defaultApp && process.argv.length >= 2) {
    app.setAsDefaultProtocolClient(APP_PROTOCOL, process.execPath, [
      path.resolve(process.argv[1]),
    ]);
  } else {
    app.setAsDefaultProtocolClient(APP_PROTOCOL);
  }

  const songControls = getSongControls(win);

  protocolHandler = (cmd: string, ...args: string[]) => {
    if (!ALLOWED_PROTOCOL_COMMANDS.has(cmd)) {
      return;
    }
    switch (cmd) {
      case 'previous':
        songControls.previous();
        break;
      case 'next':
        songControls.next();
        break;
      case 'play':
        songControls.play();
        break;
      case 'pause':
        songControls.pause();
        break;
      case 'playPause':
        songControls.playPause();
        break;
      case 'like':
        songControls.like();
        break;
      case 'dislike':
        songControls.dislike();
        break;
      case 'seekTo':
        songControls.seekTo(Number(args[0]));
        break;
      case 'goBack':
        songControls.goBack(Number(args[0]));
        break;
      case 'goForward':
        songControls.goForward(Number(args[0]));
        break;
      case 'shuffle':
        songControls.shuffle();
        break;
      case 'switchRepeat':
        songControls.switchRepeat(Number(args[0]));
        break;
      case 'setVolume':
        songControls.setVolume(Number(args[0]));
        break;
      case 'setFullscreen':
        songControls.setFullscreen(args[0] === 'true');
        break;
      case 'muteUnmute':
        songControls.muteUnmute();
        break;
      case 'openSearchBox':
        songControls.openSearchBox();
        break;
      case 'addSongToQueue':
        songControls.addSongToQueue(args[0] ?? '', args[1] ?? 'INSERT_AT_END');
        break;
      case 'moveSongInQueue':
        songControls.moveSongInQueue(Number(args[0]), Number(args[1]));
        break;
      case 'removeSongFromQueue':
        songControls.removeSongFromQueue(Number(args[0]));
        break;
      case 'setQueueIndex':
        songControls.setQueueIndex(Number(args[0]));
        break;
      case 'clearQueue':
        songControls.clearQueue();
        break;
      default:
        break;
    }
  };
}

export function handleProtocol(cmd: string, ...args: string[]) {
  protocolHandler?.(cmd, ...args);
}

export function changeProtocolHandler(
  f: (cmd: string, ...args: string[]) => void,
) {
  protocolHandler = f;
}
