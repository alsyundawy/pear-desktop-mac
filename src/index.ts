import path from 'node:path';
import url from 'node:url';
import fs from 'node:fs';

import {
  BrowserWindow,
  app,
  screen,
  globalShortcut,
  session,
  shell,
  dialog,
  ipcMain,
  protocol,
  type BrowserWindowConstructorOptions,
} from 'electron';
import {
  enhanceWebRequest,
  type BetterSession,
} from '@jellybrick/electron-better-web-request';
import is from 'electron-is';
import unhandled from 'electron-unhandled';
import { autoUpdater } from 'electron-updater';
import electronDebug from 'electron-debug';
import { parse } from 'node-html-parser';
import { deepmerge } from 'deepmerge-ts';
import { deepEqual } from 'fast-equals';

import { allPlugins, mainPlugins } from 'virtual:plugins';

import { languageResources } from 'virtual:i18n';

import * as config from '@/config';

import { setApplicationMenu } from '@/menu';
import { fileExists, injectCSS, injectCSSAsFile } from '@/plugins/utils/main';
import { isTesting } from '@/utils/testing';
import { setUpTray } from '@/tray';
import { setupSongInfo } from '@/providers/song-info';
import { restart, setupAppControls } from '@/providers/app-controls';
import { clearStaleCodeCaches } from '@/providers/cache-maintenance';
import {
  APP_PROTOCOL,
  handleProtocol,
  setupProtocolHandler,
} from '@/providers/protocol-handler';

import musicPlayerCss from '@/music-player.css?inline';

import {
  forceLoadMainPlugin,
  forceUnloadMainPlugin,
  getAllLoadedMainPlugins,
  loadAllMainPlugins,
} from '@/loader/main';

import { LoggerPrefix } from '@/utils';
import { APPLICATION_NAME, loadI18n, setLanguage, t } from '@/i18n';

import ErrorHtmlAsset from '@assets/error.html?asset';

import { defaultAuthProxyConfig } from '@/plugins/auth-proxy-adapter/config';

import packageJson from '../package.json';

import type { PluginConfig } from '@/types/plugins';

// Catch errors and log them
unhandled({
  logger: console.error,
  showDialog: false,
});

// Prevent window being garbage collected
let mainWindow: Electron.BrowserWindow | null;
autoUpdater.autoDownload = false;

const gotTheLock = isTesting() || app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.exit();
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'http',
    privileges: {
      standard: true,
      bypassCSP: true,
      allowServiceWorkers: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
      codeCache: true,
    },
  },
  {
    scheme: 'https',
    privileges: {
      standard: true,
      bypassCSP: true,
      allowServiceWorkers: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
      codeCache: true,
    },
  },
  { scheme: 'mailto', privileges: { standard: true } },
]);

// Ozone platform hint: Required for Wayland support
app.commandLine.appendSwitch('ozone-platform-hint', 'auto');

const enabledFeatures = [
  'SharedArrayBuffer',
  'OverlayScrollbar',
  'UseOzonePlatform',
  'WaylandWindowDecorations',
  'MemoryPurgeOnFreeze',
  'ReleaseResourceStrongReferencesOnMemoryPressure',
  'DeferSpeculativeRFHCreation',
];

const disabledFeatures = ['FluentScrollbar', 'BackForwardCache', 'Prerender2'];

if (is.linux() && (await config.plugins.isEnabled('shortcuts'))) {
  // Stops chromium from launching its own MPRIS service
  disabledFeatures.push('MediaSessionService');
}

app.commandLine.appendSwitch('enable-features', enabledFeatures.join(','));
app.commandLine.appendSwitch('disable-features', disabledFeatures.join(','));

if (config.get('options.disableHardwareAcceleration')) {
  if (is.dev()) {
    console.log('Disabling hardware acceleration');
  }

  app.disableHardwareAcceleration();
}

if (is.linux()) {
  // Overrides WM_CLASS for X11 to correspond to icon filename
  app.setName(
    'com.github.th_ch.\u0079\u006f\u0075\u0074\u0075\u0062\u0065\u005f\u006d\u0075\u0073\u0069\u0063',
  );
}

if (config.get('options.proxy')) {
  const authProxyEnabled = await config.plugins.isEnabled('auth-proxy-adapter');

  let proxyToUse = '';
  if (authProxyEnabled) {
    // Use proxy from Auth-Proxy-Adapter plugin
    const authProxyConfig = deepmerge(
      defaultAuthProxyConfig,
      config.get('plugins.auth-proxy-adapter') ?? {},
    ) as typeof defaultAuthProxyConfig;

    const { hostname, port } = authProxyConfig;
    proxyToUse = `socks5://${hostname}:${port}`;
  } else if (config.get('options.proxy')) {
    // Use global proxy settings
    proxyToUse = config.get('options.proxy');
  }
  console.log(LoggerPrefix, `Using proxy: ${proxyToUse}`);
  app.commandLine.appendSwitch('proxy-server', proxyToUse);
}

// Adds debug features like hotkeys for triggering dev tools and reload
electronDebug({
  showDevTools: false, // Disable automatic devTools on new window
});

const iconPath = app.getAppPath();
let icon = path.join(iconPath, 'assets/icon.png');
if (process.platform === 'win32') {
  icon = path.join(iconPath, 'assets/generated/icons/win/icon.ico');
} else if (process.platform === 'darwin') {
  icon = path.join(iconPath, 'assets/generated/icons/mac/icon.icns');
}

function onClosed() {
  // Dereference the window
  // For multiple Windows store them in an array
  mainWindow = null;
}

ipcMain.handle('peard:get-main-plugin-names', async () =>
  Object.keys(await mainPlugins()),
);

// Load renderer script once in production; cache CSS stylesheets so mdui/mdui.css
// and other emitted stylesheets actually load in packaged builds.
let cachedProductionRenderer: {
  fileUrl: string;
  script: string;
  cssList: string[];
} | null = null;

function loadProductionRenderer(): typeof cachedProductionRenderer {
  if (cachedProductionRenderer) {
    return cachedProductionRenderer;
  }
  const rendererPath = path.join(__dirname, '..', 'renderer');
  const indexPath = path.join(rendererPath, 'index.html');
  if (!fs.existsSync(indexPath)) {
    return null;
  }
  const indexHTML = parse(fs.readFileSync(indexPath, 'utf-8'));
  const scriptSrc = indexHTML.querySelector('script');
  const srcAttr = scriptSrc?.getAttribute('src');
  if (!srcAttr) {
    return null;
  }
  const scriptPath = path.join(rendererPath, srcAttr);
  const scriptString = fs.readFileSync(scriptPath, 'utf-8');
  const cssList: string[] = [];
  for (const link of indexHTML.querySelectorAll('link[rel="stylesheet"]')) {
    const href = link.getAttribute('href');
    if (!href) continue;
    const cssPath = path.join(rendererPath, href);
    try {
      cssList.push(fs.readFileSync(cssPath, 'utf-8'));
    } catch {
      // Ignore missing stylesheet asset
    }
  }
  cachedProductionRenderer = {
    fileUrl: url.pathToFileURL(scriptPath).toString(),
    script: `${scriptString};0`,
    cssList,
  };
  return cachedProductionRenderer;
}

const ALLOWED_YTM_ORIGINS = new Set([
  'https://music.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com',
  'https://www.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com',
  'https://\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com',
  'https://consent.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com',
  'https://accounts.google.com',
  'https://myaccount.google.com',
]);

const isAllowedNavigationUrl = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl);
    if (ALLOWED_YTM_ORIGINS.has(parsed.origin)) return true;
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname.endsWith(
        '.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com',
      ) ||
        parsed.hostname.endsWith('.google.com') ||
        parsed.hostname === 'youtu.be')
    );
  } catch {
    return false;
  }
};

const isYouTubeOrGoogleHost = (hostname: string): boolean =>
  hostname === '\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com' ||
  hostname.endsWith('.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com') ||
  hostname === 'google.com' ||
  hostname.endsWith('.google.com') ||
  hostname === 'googlevideo.com' ||
  hostname.endsWith('.googlevideo.com') ||
  hostname === 'googleusercontent.com' ||
  hostname.endsWith('.googleusercontent.com') ||
  hostname === 'ytimg.com' ||
  hostname.endsWith('.ytimg.com') ||
  hostname === 'gstatic.com' ||
  hostname.endsWith('.gstatic.com');

const getSafeStartUrl = (): string => {
  if (!config.get('options.resumeOnStart')) {
    return config.defaultConfig.url;
  }
  const candidate = config.get('url');
  return isAllowedNavigationUrl(candidate)
    ? candidate
    : config.defaultConfig.url;
};

let isAppHookInitialized = false;
let isCspListenerInstalled = false;
let isAppControlsInstalled = false;
let isRenderProcessGoneInstalled = false;
let configWatchUnsubscribe: (() => void) | undefined;

const handlePluginConfigChange = (
  id: string,
  newPluginConfig: unknown,
  oldPluginConfig: unknown,
  allPluginStubs: Awaited<ReturnType<typeof allPlugins>>,
  win: BrowserWindow,
) => {
  if (!Object.hasOwn(allPluginStubs, id)) {
    return;
  }
  if (deepEqual(oldPluginConfig, newPluginConfig)) {
    return;
  }

  const oldConfig = oldPluginConfig as PluginConfig | undefined;
  const stub = allPluginStubs[id];
  const mergedPluginConfig: unknown = deepmerge(
    stub.config ?? { enabled: false },
    (newPluginConfig ?? {}) as Record<string, unknown>,
  );
  const pluginConfig = mergedPluginConfig as PluginConfig;

  if (pluginConfig.enabled !== oldConfig?.enabled) {
    if (pluginConfig.enabled) {
      if (!win.isDestroyed()) {
        win.webContents.send('plugin:enable', id);
      }
      ipcMain.emit('plugin:enable', id);
      forceLoadMainPlugin(id, win).catch((err: unknown) => {
        console.error(LoggerPrefix, `Failed to load plugin ${id}:`, err);
      });
    } else {
      if (!win.isDestroyed()) {
        win.webContents.send('plugin:unload', id);
      }
      ipcMain.emit('plugin:unload', id);
      forceUnloadMainPlugin(id, win).catch((err: unknown) => {
        console.error(LoggerPrefix, `Failed to unload plugin ${id}:`, err);
      });
    }

    if (stub?.restartNeeded) {
      showNeedToRestartDialog(id).catch((err: unknown) => {
        console.error(
          LoggerPrefix,
          `Failed to show restart dialog for ${id}:`,
          err,
        );
      });
    }
  }

  const mainPlugin = getAllLoadedMainPlugins()[id];
  if (
    mainPlugin &&
    pluginConfig.enabled &&
    typeof mainPlugin.backend !== 'function'
  ) {
    Promise.resolve(mainPlugin.backend?.onConfigChange?.(pluginConfig)).catch(
      (err: unknown) => {
        console.error(
          LoggerPrefix,
          `Error in plugin ${id} onConfigChange:`,
          err,
        );
      },
    );
  }

  if (!win.isDestroyed()) {
    win.webContents.send('config-changed', id, pluginConfig);
  }
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const SAFE_PLUGIN_ID_RE = /^[a-z0-9-]+$/;

const initHook = async () => {
  const allPluginStubs = await allPlugins();

  if (!isAppHookInitialized) {
    isAppHookInitialized = true;

    ipcMain.handle('peard:get-config', (_, id: unknown) => {
      if (
        typeof id !== 'string' ||
        !SAFE_PLUGIN_ID_RE.test(id) ||
        !Object.hasOwn(allPluginStubs, id)
      ) {
        return { enabled: false };
      }
      return deepmerge(
        allPluginStubs[id].config ?? { enabled: false },
        config.get(`plugins.${id}`) ?? {},
      ) as PluginConfig;
    });

    ipcMain.handle('peard:set-config', (_, name: unknown, obj: unknown) => {
      if (
        typeof name !== 'string' ||
        !SAFE_PLUGIN_ID_RE.test(name) ||
        !Object.hasOwn(allPluginStubs, name) ||
        !isPlainObject(obj)
      ) {
        return;
      }
      config.setPartial(`plugins.${name}`, obj, allPluginStubs[name].config);
    });
  }

  configWatchUnsubscribe?.();
  configWatchUnsubscribe = config.watch((newValue, oldValue) => {
    const targetWin = mainWindow;
    if (!targetWin || targetWin.isDestroyed()) return;

    const newPluginConfigList = (newValue?.plugins ?? {}) as Record<
      string,
      unknown
    >;
    const oldPluginConfigList = (oldValue?.plugins ?? {}) as Record<
      string,
      unknown
    >;

    const allIds = new Set([
      ...Object.keys(newPluginConfigList),
      ...Object.keys(oldPluginConfigList),
    ]);
    allIds.forEach((id) => {
      handlePluginConfigChange(
        id,
        newPluginConfigList[id],
        oldPluginConfigList[id],
        allPluginStubs,
        targetWin,
      );
    });
  });
};

const showNeedToRestartDialog = async (id: string) => {
  const plugin = (await allPlugins())[id];

  const dialogOptions: Electron.MessageBoxOptions = {
    type: 'info',
    buttons: [
      t('main.dialog.need-to-restart.buttons.restart-now'),
      t('main.dialog.need-to-restart.buttons.later'),
    ],
    title: t('main.dialog.need-to-restart.title'),
    message: t('main.dialog.need-to-restart.message', {
      pluginName: plugin?.name?.() ?? id,
    }),
    detail: t('main.dialog.need-to-restart.detail', {
      pluginName: plugin?.name?.() ?? id,
    }),
    defaultId: 0,
    cancelId: 1,
  };

  let dialogPromise: Promise<Electron.MessageBoxReturnValue>;
  if (mainWindow) {
    dialogPromise = dialog.showMessageBox(mainWindow, dialogOptions);
  } else {
    dialogPromise = dialog.showMessageBox(dialogOptions);
  }

  dialogPromise
    .then((dialogOutput) => {
      if (dialogOutput.response === 0) {
        restart();
      }
    })
    .catch((err: unknown) => {
      console.error(LoggerPrefix, 'Restart dialog error:', err);
    });
};

function initTheme(win: BrowserWindow) {
  injectCSS(win.webContents, musicPlayerCss).catch((err: unknown) => {
    console.error(LoggerPrefix, 'Failed to inject player CSS:', err);
  });
  // Load emitted renderer CSS (e.g., mdui/mdui.css design tokens) in production builds
  if (cachedProductionRenderer?.cssList.length) {
    for (const cssContent of cachedProductionRenderer.cssList) {
      injectCSS(win.webContents, cssContent).catch((err: unknown) => {
        console.error(LoggerPrefix, 'Failed to inject renderer CSS:', err);
      });
    }
  }
  // Load user CSS
  const themes: string[] = config.get('options.themes');
  if (Array.isArray(themes)) {
    for (const cssFile of themes) {
      if (
        typeof cssFile !== 'string' ||
        !cssFile.toLowerCase().endsWith('.css')
      ) {
        continue;
      }
      fileExists(
        cssFile,
        () => {
          injectCSSAsFile(win.webContents, cssFile).catch((err: unknown) => {
            console.error(
              LoggerPrefix,
              `Failed to inject theme ${cssFile}:`,
              err,
            );
          });
        },
        () => {
          console.warn(
            LoggerPrefix,
            t('main.console.theme.css-file-not-found', { cssFile }),
          );
        },
      );
    }
  }

  win.webContents.once('did-finish-load', () => {
    if (is.dev()) {
      console.debug(LoggerPrefix, t('main.console.did-finish-load.dev-tools'));
      win.webContents.openDevTools();
    }
  });
}

function applyWindowPosition(
  win: BrowserWindow,
  windowPosition: Electron.Point,
  windowSize: { width: number; height: number },
) {
  const { x: windowX, y: windowY } = windowPosition;
  const winSize = win.getSize();
  const display = screen.getDisplayNearestPoint(windowPosition);
  const primaryDisplay = screen.getPrimaryDisplay();

  const scaleFactor = is.windows()
    ? primaryDisplay.scaleFactor / display.scaleFactor
    : 1;
  const scaledWidth = Math.floor(windowSize.width * scaleFactor);
  const scaledHeight = Math.floor(windowSize.height * scaleFactor);

  const scaledX = windowX;
  const scaledY = windowY;

  const halfWidth = Math.floor(scaledWidth / 2);
  const halfHeight = Math.floor(scaledHeight / 2);

  const isOffscreen =
    scaledX + halfWidth < display.bounds.x - 8 || // Left
    scaledX + halfWidth > display.bounds.x + display.bounds.width || // Right
    scaledY < display.bounds.y - 8 || // Top
    scaledY + halfHeight > display.bounds.y + display.bounds.height; // Bottom

  if (isOffscreen) {
    // Window is offscreen
    if (is.dev()) {
      console.warn(
        LoggerPrefix,
        t('main.console.window.tried-to-render-offscreen', {
          windowSize: String(winSize),
          displaySize: JSON.stringify(display.bounds),
          position: JSON.stringify(windowPosition),
        }),
      );
    }
  } else {
    win.setSize(scaledWidth, scaledHeight);
    win.setPosition(scaledX, scaledY);
  }
}

async function createMainWindow() {
  const windowSize = config.get('window-size');
  const windowMaximized = config.get('window-maximized');
  const windowPosition: Electron.Point = config.get('window-position');
  const useInlineMenu = await config.plugins.isEnabled('in-app-menu');

  const defaultTitleBarOverlayOptions: Electron.TitleBarOverlay = {
    color: '#00000000',
    symbolColor: '#ffffff',
    height: 32,
  };

  let titleBarStyle: 'hidden' | 'hiddenInset' | 'default' = 'default';
  if (useInlineMenu) {
    titleBarStyle = 'hidden';
  } else if (is.macOS()) {
    titleBarStyle = 'hiddenInset';
  }

  const decorations: Partial<BrowserWindowConstructorOptions> = {
    frame: !is.macOS() && !useInlineMenu,
    titleBarOverlay: defaultTitleBarOverlayOptions,
    titleBarStyle,
    autoHideMenuBar: config.get('options.hideMenu'),
  };

  // Note: on linux, for some weird reason, having these extra properties with 'frame: false' does not work
  if (is.linux() && useInlineMenu) {
    delete decorations.titleBarOverlay;
    delete decorations.titleBarStyle;
  }

  const electronWindowSettings: Electron.BrowserWindowConstructorOptions = {
    icon,
    title:
      '\u0059\u006f\u0075\u0074\u0075\u0062\u0065 \u004D\u0075\u0073\u0069\u0063',
    width: windowSize.width,
    height: windowSize.height,
    minWidth: 325,
    minHeight: 425,
    backgroundColor: '#000',
    show: false,
    webPreferences: {
      contextIsolation: true,
      spellcheck: false,
      preload: path.join(__dirname, '..', 'preload', 'preload.cjs'),
      ...(isTesting()
        ? undefined
        : {
            // Sandbox is only enabled in tests for now
            // See https://www.electronjs.org/docs/latest/tutorial/sandbox#preload-scripts
            sandbox: false,
          }),
    },
    ...decorations,
  };

  const win = new BrowserWindow(electronWindowSettings);

  await initHook();
  initTheme(win);

  await loadAllMainPlugins(win);

  if (windowPosition) {
    applyWindowPosition(win, windowPosition, windowSize);
  }

  if (windowMaximized) {
    win.maximize();
  }

  if (config.get('options.alwaysOnTop')) {
    win.setAlwaysOnTop(true);
  }

  const urlToLoad = getSafeStartUrl();
  win.on('closed', onClosed);

  win.on('move', () => {
    if (win.isMaximized()) {
      return;
    }

    const [x, y] = win.getPosition();
    lateSave('window-position', { x, y });
  });

  let winWasMaximized: boolean;

  win.on('resize', () => {
    const [width, height] = win.getSize();
    const isMaximized = win.isMaximized();

    if (winWasMaximized !== isMaximized) {
      winWasMaximized = isMaximized;
      config.set('window-maximized', isMaximized);
    }

    if (isMaximized) {
      return;
    }

    lateSave('window-size', {
      width,
      height,
    });
  });

  const savedTimeouts: Record<string, NodeJS.Timeout | undefined> = {};

  function lateSave(
    key: string,
    value: unknown,
    fn: (key: string, value: unknown) => void = config.set,
  ) {
    if (savedTimeouts[key]) {
      clearTimeout(savedTimeouts[key]);
    }

    savedTimeouts[key] = setTimeout(() => {
      fn(key, value);
      savedTimeouts[key] = undefined;
    }, 600);
  }

  if (!isRenderProcessGoneInstalled) {
    isRenderProcessGoneInstalled = true;
    app.on('render-process-gone', (_event, _webContents, details) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        showUnresponsiveDialog(mainWindow, details);
      }
    });
  }

  win.once('ready-to-show', () => {
    if (config.get('options.appVisible')) {
      win.show();
    }
  });

  // Hidden to tray: Blink's resource caches (decoded images, fonts) are
  // re-fetchable, so hand them back after a minute hidden instead of holding
  // them for the whole session.
  let hiddenCacheTimer: NodeJS.Timeout | undefined;
  win.on('hide', () => {
    if (hiddenCacheTimer) clearTimeout(hiddenCacheTimer);
    hiddenCacheTimer = setTimeout(() => {
      if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
        win.webContents.send('peard:clear-cache');
      }
    }, 60_000);
  });
  win.on('show', () => {
    if (!hiddenCacheTimer) return;
    clearTimeout(hiddenCacheTimer);
    hiddenCacheTimer = undefined;
  });
  win.on('closed', () => {
    if (hiddenCacheTimer) clearTimeout(hiddenCacheTimer);
    for (const key of Object.keys(savedTimeouts)) {
      if (savedTimeouts[key]) {
        clearTimeout(savedTimeouts[key]);
        savedTimeouts[key] = undefined;
      }
    }
  });

  if (!isCspListenerInstalled) {
    isCspListenerInstalled = true;
    removeContentSecurityPolicy();
  }

  win.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
    if (isAllowedNavigationUrl(targetUrl)) {
      return { action: 'allow' };
    }
    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        void shell.openExternal(parsed.toString()).catch(() => {});
      }
    } catch {
      // Ignore malformed popup URLs
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (isAllowedNavigationUrl(targetUrl)) {
      return;
    }
    event.preventDefault();
    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        void shell.openExternal(parsed.toString()).catch(() => {});
      }
    } catch {
      // Ignore malformed navigation URLs
    }
  });

  win.webContents.on('dom-ready', () => {
    if (useInlineMenu && is.windows()) {
      win.setTitleBarOverlay({
        ...defaultTitleBarOverlayOptions,
        height: Math.floor(
          defaultTitleBarOverlayOptions.height! *
            win.webContents.getZoomFactor(),
        ),
      });
    }
  });
  win.webContents.on('will-redirect', (event) => {
    // Guard against malformed URLs that would throw in the URL constructor
    let url: URL;
    try {
      url = new URL(event.url);
    } catch {
      return;
    }

    const isYouTube =
      url.hostname === '\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com' ||
      url.hostname.endsWith('.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com');

    // Workarounds for regions where YTM is restricted
    if (isYouTube && url.pathname === '/premium') {
      event.preventDefault();

      win.webContents
        .loadURL(
          'https://accounts.google.com/ServiceLogin?ltmpl=music&service=\u0079\u006f\u0075\u0074\u0075\u0062\u0065&continue=https%3A%2F%2Fwww.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com%2Fsignin%3Faction_handle_signin%3Dtrue%26next%3Dhttps%253A%252F%252Fmusic.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com%252F',
        )
        .catch(() => {});
    }
  });

  win.webContents.loadURL(urlToLoad).catch(() => {});

  return win;
}

app.on('browser-window-created', (_event, win) => {
  if (config.get('options.overrideUserAgent')) {
    const originalUserAgent = win.webContents.userAgent;
    const chromeVersion = process.versions.chrome || '140.0.0.0';
    const userAgents = {
      mac: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVersion} Safari/537.36`,
      windows: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVersion} Safari/537.36`,
      linux: `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVersion} Safari/537.36`,
    };

    let updatedUserAgent = userAgents.linux;
    if (is.macOS()) {
      updatedUserAgent = userAgents.mac;
    } else if (is.windows()) {
      updatedUserAgent = userAgents.windows;
    }

    win.webContents.userAgent = updatedUserAgent;
    app.userAgentFallback = updatedUserAgent;

    win.webContents.session.webRequest.onBeforeSendHeaders((details, cb) => {
      // This will only happen if login failed, and "retry" was pressed
      let isAccountsGoogle = false;
      try {
        const currentOrigin = new URL(win.webContents.getURL()).origin;
        const detailsOrigin = new URL(details.url).origin;
        isAccountsGoogle =
          currentOrigin === 'https://accounts.google.com' &&
          detailsOrigin === 'https://accounts.google.com';
      } catch {
        isAccountsGoogle = false;
      }

      if (isAccountsGoogle) {
        details.requestHeaders['User-Agent'] = originalUserAgent;
      }

      cb({ requestHeaders: details.requestHeaders });
    });
  }

  setupSongInfo(win);
  if (!isAppControlsInstalled) {
    isAppControlsInstalled = true;
    setupAppControls();
  }

  win.webContents.on(
    'did-fail-load',
    (
      _event,
      errorCode,
      errorDescription,
      validatedURL,
      isMainFrame,
      frameProcessId,
      frameRoutingId,
    ) => {
      const log = JSON.stringify(
        {
          error: 'did-fail-load',
          errorCode,
          errorDescription,
          validatedURL,
          isMainFrame,
          frameProcessId,
          frameRoutingId,
        },
        null,
        '\t',
      );
      if (is.dev()) {
        console.log(log);
      }

      // Guard against malformed validatedURL strings that would throw in the URL constructor
      let validatedHostname = '';
      try {
        validatedHostname = new URL(validatedURL).hostname;
      } catch {
        // If URL parsing fails, treat as non-doubleclick and show error
      }

      const isDoubleClick =
        validatedHostname === 'doubleclick.net' ||
        validatedHostname.endsWith('.doubleclick.net');

      if (
        isMainFrame &&
        errorCode !== -3 &&
        // Workaround for #2435
        !isDoubleClick
      ) {
        // -3 is a false positive
        win.webContents.send('log', log);
        win.webContents.loadFile(ErrorHtmlAsset).catch(() => {});
      }
    },
  );

  win.webContents.on('will-prevent-unload', (event) => {
    event.preventDefault();
  });

  const customWindowTitle = config.get('options.customWindowTitle');

  if (customWindowTitle) {
    win.on('page-title-updated', (event) => {
      event.preventDefault();
      win.setTitle(customWindowTitle);
    });
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }

  // Unregister all shortcuts.
  globalShortcut.unregisterAll();
});

app.on('activate', async () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (mainWindow === null) {
    mainWindow = await createMainWindow();
  } else if (!mainWindow.isVisible()) {
    mainWindow.show();
  }
});

const getDefaultLocale = async (locale: string) =>
  Object.keys(await languageResources()).includes(locale) ? locale : null;

function setupAboutPanel() {
  const iconPath = path.join(app.getAppPath(), 'assets', 'icon.png');
  app.setAboutPanelOptions({
    applicationName: APPLICATION_NAME,
    applicationVersion: packageJson.version,
    version: packageJson.version,
    copyright: `Copyright © ${new Date().getFullYear()} th-ch\nHardening & Optimize by alsyundawy`,
    credits: 'Hardening & Optimize by alsyundawy',
    authors: ['th-ch', 'alsyundawy'],
    website: 'https://github.com/alsyundawy/pear-desktop-mac',
    iconPath,
  });
}

function setupCacheReset() {
  if (config.get('options.autoResetAppCache')) {
    // Clear cache after 20s
    setTimeout(() => {
      if (is.dev()) {
        console.log(
          LoggerPrefix,
          t('main.console.when-ready.clearing-cache-after-20s'),
        );
      }

      session.defaultSession.clearCache().catch(() => {});
    }, 20_000);
  }
}

function setupWindowsShortcut() {
  if (!is.windows()) {
    return;
  }
  const appID =
    'com.github.th-ch.\u0079\u006f\u0075\u0074\u0075\u0062\u0065\u002d\u006d\u0075\u0073\u0069\u0063';
  app.setAppUserModelId(appID);
  const appLocation = process.execPath;
  const appData = app.getPath('appData');
  // Check shortcut validity if not in dev mode / running portable app
  if (
    !is.dev() &&
    !appLocation.startsWith(path.join(appData, '..', 'Local', 'Temp'))
  ) {
    const shortcutPath = path.join(
      appData,
      'Microsoft',
      'Windows',
      'Start Menu',
      'Programs',
      `${APPLICATION_NAME}.lnk`,
    );
    let operation: 'create' | 'update' | null = null;
    try {
      // Check if shortcut is registered and valid
      const shortcutDetails = shell.readShortcutLink(shortcutPath); // Throw error if it doesn't exist yet
      if (
        shortcutDetails.target !== appLocation ||
        shortcutDetails.appUserModelId !== appID
      ) {
        operation = 'update';
      }
    } catch {
      operation = 'create';
    }

    if (operation) {
      shell.writeShortcutLink(shortcutPath, operation, {
        target: appLocation,
        cwd: path.dirname(appLocation),
        description: `${APPLICATION_NAME} Desktop App - including custom plugins`,
        appUserModelId: appID,
      });
    }
  }
}

function setupAutoUpdates() {
  if (is.dev() || isTesting() || !config.get('options.autoUpdates')) {
    return;
  }
  autoUpdater.setFeedURL({
    provider: 'github',
    owner: 'alsyundawy',
    repo: 'pear-desktop-mac',
  });
  setTimeout(() => {
    autoUpdater.checkForUpdatesAndNotify().catch(() => {});
  }, 2000);
  autoUpdater.on('update-available', async () => {
    const downloadLink =
      'https://github.com/alsyundawy/pear-desktop-mac/releases/latest';
    const dialogOptions: Electron.MessageBoxOptions = {
      type: 'info',
      buttons: [
        t('main.dialog.update-available.buttons.ok'),
        t('main.dialog.update-available.buttons.download'),
        t('main.dialog.update-available.buttons.disable'),
      ],
      title: t('main.dialog.update-available.title'),
      message: t('main.dialog.update-available.message'),
      detail: t('main.dialog.update-available.detail', { downloadLink }),
      defaultId: 1,
      cancelId: 0,
    };

    try {
      const dialogOutput = mainWindow
        ? await dialog.showMessageBox(mainWindow, dialogOptions)
        : await dialog.showMessageBox(dialogOptions);

      if (dialogOutput.response === 1) {
        await shell.openExternal(downloadLink);
      } else if (dialogOutput.response === 2) {
        config.set('options.autoUpdates', false);
      }
    } catch (err: unknown) {
      console.error(LoggerPrefix, 'Update dialog error:', err);
    }
  });
}

// NOSONAR(typescript:S7785) - Top-level await on app.whenReady causes an Electron event loop deadlock
app
  .whenReady()
  .then(async () => {
    session.defaultSession.setSpellCheckerEnabled(false);
    try {
      await clearStaleCodeCaches();
    } catch (error) {
      console.error(LoggerPrefix, 'Failed to clear stale code caches:', error);
    }

    setupAboutPanel();

    if (!config.get('options.language')) {
      const locale = await getDefaultLocale(app.getLocale());
      if (locale) {
        config.set('options.language', locale);
      }
    }

    await loadI18n();
    await setLanguage(config.get('options.language') ?? 'en');
    console.log(LoggerPrefix, t('main.console.i18n.loaded'));

    setupCacheReset();
    setupWindowsShortcut();

    ipcMain.on('get-renderer-script', (event) => {
      // Inject index.html file as string using insertAdjacentHTML
      // In dev mode, get string from process.env.VITE_DEV_SERVER_URL, else use fs.readFileSync
      if (is.dev() && process.env.ELECTRON_RENDERER_URL) {
        const safePrefix = JSON.stringify(LoggerPrefix);
        const safeViteUrl = JSON.stringify(
          `${process.env.ELECTRON_RENDERER_URL}/@vite/client`,
        );
        const safeRendererUrl = JSON.stringify(
          `${process.env.ELECTRON_RENDERER_URL}/renderer.ts`,
        );
        // HACK: to make vite work with electron renderer (supports hot reload)
        event.returnValue = [
          null,
          `
        console.log(${safePrefix}, 'Loading vite from dev server');
        (async () => {
          await new Promise((resolve) => {
            if (document.readyState === 'loading') {
              console.log(${safePrefix}, 'Waiting for DOM to load');
              document.addEventListener('DOMContentLoaded', () => resolve(), { once: true });
            } else {
              resolve();
            }
          });
          const viteScript = document.createElement('script');
          viteScript.type = 'module';
          viteScript.src = ${safeViteUrl};
          const rendererScript = document.createElement('script');
          rendererScript.type = 'module';
          rendererScript.src = ${safeRendererUrl};
          document.body.appendChild(viteScript);
          document.body.appendChild(rendererScript);
        })();
        0
      `,
        ];
      } else {
        const renderer = loadProductionRenderer();
        event.returnValue = renderer
          ? [renderer.fileUrl, renderer.script]
          : [null, '0'];
      }
    });

    // Preload production renderer CSS list before creating window so initTheme injects mdui.css
    if (!(is.dev() && process.env.ELECTRON_RENDERER_URL)) {
      loadProductionRenderer();
    }

    mainWindow = await createMainWindow();
    await setApplicationMenu(mainWindow);
    setUpTray(app, mainWindow);

    setupProtocolHandler(mainWindow);

    app.on('second-instance', (_, commandLine) => {
      const uri = `${APP_PROTOCOL}://`;
      const protocolArgv = commandLine.find((arg) => arg.startsWith(uri));
      if (protocolArgv) {
        const lastIndex = protocolArgv.endsWith('/') ? -1 : undefined;
        const command = protocolArgv.slice(uri.length, lastIndex);
        if (is.dev()) {
          console.debug(
            LoggerPrefix,
            t('main.console.second-instance.receive-command', { command }),
          );
        }

        let decodedCommand = command;
        try {
          decodedCommand = decodeURIComponent(command);
        } catch {
          return;
        }
        const splited = decodedCommand.split(' ').filter(Boolean);
        const cmd = splited.shift();
        if (cmd) {
          handleProtocol(cmd, ...splited);
        }
        return;
      }

      if (!mainWindow) {
        return;
      }

      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }

      if (!mainWindow.isVisible()) {
        mainWindow.show();
      }

      mainWindow.focus();
    });

    // Autostart at login
    app.setLoginItemSettings({
      openAtLogin: config.get('options.startAtLogin'),
    });

    setupAutoUpdates();

    if (
      !isTesting() &&
      config.get('options.hideMenu') &&
      !config.get('options.hideMenuWarned')
    ) {
      try {
        await dialog.showMessageBox(mainWindow, {
          type: 'info',
          title: t('main.dialog.hide-menu-enabled.title'),
          message: t('main.dialog.hide-menu-enabled.message'),
        });
      } catch {
        // Dialog closed
      }
      config.set('options.hideMenuWarned', true);
    }

    // Optimized for Mac OS X
    if (is.macOS() && !config.get('options.appVisible')) {
      app.dock?.hide();
    }

    let forceQuit = false;
    app.on('before-quit', () => {
      forceQuit = true;
    });

    if (is.macOS() || config.get('options.tray')) {
      const initialWin = mainWindow;
      initialWin.on('close', (event) => {
        // Hide the window instead of quitting (quit is available in tray options)
        if (!forceQuit && !initialWin.isDestroyed()) {
          event.preventDefault();
          initialWin.hide();
        }
      });
    }
  })
  /* NOSONAR(typescript:S7785) */ .catch((err: unknown) => {
    console.error(LoggerPrefix, 'Error during app startup:', err);
  });

function showUnresponsiveDialog(
  win: BrowserWindow,
  details: Electron.RenderProcessGoneDetails,
) {
  if (details) {
    console.error(
      LoggerPrefix,
      t('main.console.unresponsive.details', {
        error: JSON.stringify(details, null, '\t'),
      }),
    );
  }

  dialog
    .showMessageBox(win, {
      type: 'error',
      title: t('main.dialog.unresponsive.title'),
      message: t('main.dialog.unresponsive.message'),
      detail: t('main.dialog.unresponsive.detail'),
      buttons: [
        t('main.dialog.unresponsive.buttons.wait'),
        t('main.dialog.unresponsive.buttons.relaunch'),
        t('main.dialog.unresponsive.buttons.quit'),
      ],
      cancelId: 0,
    })
    .then((result) => {
      if (result.response === 1) {
        restart();
      } else if (result.response === 2) {
        app.quit();
      }
    })
    .catch((err: unknown) => {
      console.error(LoggerPrefix, 'Unresponsive dialog error:', err);
    });
}

function removeContentSecurityPolicy(
  betterSession: BetterSession = session.defaultSession as BetterSession,
) {
  // Allows defining multiple "onHeadersReceived" listeners
  // by enhancing the session.
  // Some plugins (e.g. adblocker) also define a "onHeadersReceived" listener
  enhanceWebRequest(betterSession);

  // Custom listener to tweak the content security policy
  betterSession.webRequest.onHeadersReceived((details, callback) => {
    details.responseHeaders ??= {};

    let requestUrl: URL;
    try {
      requestUrl = new URL(details.url);
    } catch {
      callback({ cancel: false, responseHeaders: details.responseHeaders });
      return;
    }

    if (
      requestUrl.protocol === 'https:' &&
      isYouTubeOrGoogleHost(requestUrl.hostname)
    ) {
      // Remove CSP headers case-insensitively on YouTube/Google origins only
      for (const headerName of Object.keys(details.responseHeaders)) {
        const lower = headerName.toLowerCase();
        if (
          lower === 'content-security-policy' ||
          lower === 'content-security-policy-report-only'
        ) {
          delete details.responseHeaders[headerName];
        }
      }

      const hasAcao = Object.keys(details.responseHeaders).some(
        (key) => key.toLowerCase() === 'access-control-allow-origin',
      );
      if (!hasAcao) {
        details.responseHeaders['access-control-allow-origin'] = [
          'https://music.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com',
        ];
      }
    }

    callback({ cancel: false, responseHeaders: details.responseHeaders });
  });

  // When multiple listeners are defined, apply them all while merging responseHeaders
  betterSession.webRequest.setResolver(
    'onHeadersReceived',
    async (listeners) => {
      return listeners.reduce<
        Promise<Electron.HeadersReceivedResponse & { cancel?: boolean }>
      >(
        async (accumulator, listener) => {
          const acc = await accumulator;
          if (acc.cancel) {
            return acc;
          }

          const rawResult: unknown = await listener.apply();
          const result =
            rawResult && typeof rawResult === 'object'
              ? (rawResult as Electron.HeadersReceivedResponse)
              : undefined;
          if (!result) {
            return acc;
          }
          const mergedHeaders =
            acc.responseHeaders || result.responseHeaders
              ? { ...acc.responseHeaders, ...result.responseHeaders }
              : undefined;
          return {
            ...acc,
            ...result,
            ...(mergedHeaders ? { responseHeaders: mergedHeaders } : {}),
          };
        },
        Promise.resolve({ cancel: false }),
      );
    },
  );
}
