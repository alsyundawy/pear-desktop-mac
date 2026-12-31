import { readFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import os from 'node:os';

import { serve, upgradeWebSocket } from '@hono/node-server';
import { swaggerUI } from '@hono/swagger-ui';
import { OpenAPIHono as Hono } from '@hono/zod-openapi';
import { app as electronApp, net } from 'electron';
import { cors } from 'hono/cors';
import { jwt } from 'hono/jwt';
import { WebSocketServer } from 'ws';

import * as config from '@/config';
import { APPLICATION_NAME } from '@/i18n';
import { downloadSongFromId } from '@/plugins/downloader/main';
import { getSongControls } from '@/providers/song-controls';
import { registerCallback } from '@/providers/song-info';
import { createBackend } from '@/utils';

import { API_VERSION } from './api-version';
import { requestIpcResponse } from './ipc-request';
import { MCP_PATH, registerMcp } from './mcp';
import { createDefaultOperations, createMcpTools } from './mcp-tools';
import { registerAuth, registerControl, registerWebsocket } from './routes';
import { JWTPayloadSchema } from './scheme';

import {
  type APIServerConfig,
  AuthStrategy,
  generateApiSecret,
} from '../config';

import type { BackendType } from './types';
import type {
  LikeType,
  RepeatMode,
  VolumeState,
} from '@/types/datahost-get-state';
import type { QueueResponse } from '@/types/music-player-desktop-internal';
import type { MiddlewareHandler } from 'hono';

let isShuffleOn = false;
let currentLikeState: string = 'INDIFFERENT';
let currentPlaybackSpeed = 1;
const featureFlagOverrides = new Map<string, unknown>();

export const backend = createBackend<BackendType, APIServerConfig>({
  async start(ctx) {
    let pluginConfig = await ctx.getConfig();
    if (!pluginConfig.secret) {
      const secret = generateApiSecret();
      ctx.setConfig({ secret });
      pluginConfig = { ...pluginConfig, secret };
    }

    this.init(ctx);
    registerCallback((songInfo) => {
      this.songInfo = songInfo;
    });

    ctx.ipc.on('peard:player-api-loaded', () => {
      ctx.ipc.send('peard:setup-seeked-listener');
      ctx.ipc.send('peard:setup-time-changed-listener');
      ctx.ipc.send('peard:setup-repeat-changed-listener');
      ctx.ipc.send('peard:setup-like-changed-listener');
      ctx.ipc.send('peard:setup-volume-changed-listener');
      ctx.ipc.send('peard:setup-shuffle-changed-listener');
    });

    ctx.ipc.on(
      'peard:repeat-changed',
      (mode: RepeatMode) => (this.currentRepeatMode = mode),
    );

    ctx.ipc.on(
      'peard:volume-changed',
      (newVolumeState: VolumeState) => (this.volumeState = newVolumeState),
    );

    ctx.ipc.on('peard:shuffle-changed', (shuffle: boolean) => {
      isShuffleOn = Boolean(shuffle);
    });

    ctx.ipc.on('peard:like-changed', (likeStatus: LikeType) => {
      currentLikeState = likeStatus;
    });

    this.run(pluginConfig);
  },
  stop() {
    this.end();
  },
  onConfigChange(nextConfig) {
    const old = this.oldConfig;
    if (
      old?.hostname === nextConfig.hostname &&
      old?.port === nextConfig.port &&
      old?.useHttps === nextConfig.useHttps &&
      old?.certPath === nextConfig.certPath &&
      old?.keyPath === nextConfig.keyPath
    ) {
      this.oldConfig = nextConfig;
      return;
    }

    this.end();
    this.run(nextConfig);
    this.oldConfig = nextConfig;
  },

  // Custom
  init(backendCtx) {
    this.app = new Hono();

    this.app.use('*', cors());

    // for web remote control
    this.app.use('*', async (ctx, next) => {
      ctx.header('Access-Control-Allow-Private-Network', 'true');
      await next();
    });

    const isWsEndpoint = (path: string) => path === `/api/${API_VERSION}/ws`;

    // Gate disabled MCP endpoint before authentication so it returns 404.
    const mcpGate: MiddlewareHandler = async (ctx, next) => {
      if (!(await backendCtx.getConfig()).mcpEnabled) {
        return ctx.notFound();
      }
      return await next();
    };

    const jwtGuard: MiddlewareHandler = async (ctx, next) => {
      if (isWsEndpoint(ctx.req.path)) {
        return await next();
      }

      const apiConfig = await backendCtx.getConfig();

      if (apiConfig.authStrategy !== AuthStrategy.NONE) {
        if (!apiConfig.secret) {
          ctx.status(503);
          return ctx.body('API signing secret unavailable');
        }
        return await jwt({
          secret: apiConfig.secret,
          alg: 'HS256',
        })(ctx, next);
      }
      return await next();
    };

    const clientAuthGuard: MiddlewareHandler = async (ctx, next) => {
      if (isWsEndpoint(ctx.req.path)) {
        return await next();
      }

      const apiConfig = await backendCtx.getConfig();
      if (apiConfig.authStrategy === AuthStrategy.NONE) {
        return await next();
      }

      const result = await JWTPayloadSchema.spa(await ctx.get('jwtPayload'));
      const isAuthorized =
        result.success && apiConfig.authorizedClients.includes(result.data.id);
      if (!isAuthorized) {
        ctx.status(401);
        return ctx.body('Unauthorized');
      }

      return await next();
    };

    this.app.use('/api/*', jwtGuard);
    this.app.use('/api/*', clientAuthGuard);
    this.app.use(MCP_PATH, mcpGate);
    this.app.use(MCP_PATH, jwtGuard);
    this.app.use(MCP_PATH, clientAuthGuard);

    // routes
    registerControl(
      this.app,
      backendCtx,
      () => this.songInfo,
      () => this.currentRepeatMode,
      async () => {
        if (
          backendCtx.window.isDestroyed() ||
          backendCtx.window.webContents.isDestroyed()
        ) {
          return undefined;
        }
        try {
          return (await backendCtx.window.webContents.executeJavaScript(
            'document.querySelector("#like-button-renderer")?.likeStatus',
          )) as LikeType | undefined;
        } catch {
          return undefined;
        }
      },
      () => this.volumeState,
    );
    registerAuth(this.app, backendCtx);
    registerWebsocket(this.app, backendCtx, upgradeWebSocket);

    const controller = getSongControls(backendCtx.window);
    const operations = createDefaultOperations(
      controller,
      () => config.getAll(),
      () => this.songInfo,
      () => this.currentRepeatMode,
      () => this.volumeState,
      {
        playVideo: (videoId) => {
          if (
            backendCtx.window.isDestroyed() ||
            backendCtx.window.webContents.isDestroyed()
          ) {
            return;
          }
          const url = `https://music.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com/watch?v=${encodeURIComponent(videoId)}`;
          void backendCtx.window.loadURL(url);
        },
        downloadVideo: async (videoId) => {
          await downloadSongFromId(videoId);
          return { ok: true, value: { videoId } };
        },
        search: (query, params, continuation) =>
          requestIpcResponse(
            backendCtx.window,
            'peard:search',
            'peard:search-results',
            [query, params, continuation],
          ),
        browse: async (browseId, continuation, raw) => {
          if (
            backendCtx.window.isDestroyed() ||
            backendCtx.window.webContents.isDestroyed()
          ) {
            return undefined;
          }
          const payload = JSON.stringify({
            ...(browseId ? { browseId } : {}),
            ...(continuation ? { continuation } : {}),
          });
          try {
            const response: unknown =
              await backendCtx.window.webContents.executeJavaScript(
                `(() => {
                  const app = document.querySelector('ytmusic-app');
                  if (!app?.networkManager?.fetch) return undefined;
                  return app.networkManager.fetch('/browse', ${payload});
                })()`,
              );
            if (!response || typeof response !== 'object') return response;
            if (raw) return response;
            const rec = response as Record<string, unknown>;
            return {
              keys: Object.keys(rec),
              header: rec.header,
              contents: rec.contents,
              continuationContents: rec.continuationContents,
            };
          } catch {
            return undefined;
          }
        },
        fetchLyrics: async (song) => {
          const query = encodeURIComponent(
            `${song.artist} ${song.title}`.trim(),
          );
          if (!query) {
            return { ok: false, status: 400, error: 'Missing track metadata.' };
          }
          try {
            const res = await net.fetch(
              `https://lrclib.net/api/search?q=${query}`,
            );
            if (!res.ok) {
              return {
                ok: false,
                status: res.status,
                error: `Lyrics provider returned HTTP ${res.status}.`,
              };
            }
            const data = await res.json();
            return { ok: true, value: data };
          } catch (error) {
            return {
              ok: false,
              status: 502,
              error:
                error instanceof Error
                  ? error.message
                  : 'Failed to fetch lyrics.',
            };
          }
        },
        getPlaybackSpeed: () => currentPlaybackSpeed,
        setPlaybackSpeed: (speed) => {
          currentPlaybackSpeed = speed;
          if (
            backendCtx.window.isDestroyed() ||
            backendCtx.window.webContents.isDestroyed()
          ) {
            return;
          }
          const safeSpeed = JSON.stringify(speed);
          void backendCtx.window.webContents
            .executeJavaScript(
              `(() => { const v = document.querySelector('video'); if (v) v.playbackRate = ${safeSpeed}; })()`,
            )
            .catch(() => {});
        },
        getShuffleState: () => isShuffleOn,
        getLikeState: () => currentLikeState,
        setLikeState: (state) => {
          currentLikeState = state;
          if (
            !backendCtx.window.isDestroyed() &&
            !backendCtx.window.webContents.isDestroyed()
          ) {
            backendCtx.window.webContents.send('peard:update-like', state);
          }
        },
        getQueue: () =>
          requestIpcResponse<QueueResponse>(
            backendCtx.window,
            'peard:get-queue',
            'peard:get-queue-response',
          ) as Promise<
            | {
                items?: Array<Record<string, unknown>>;
                autoPlaying?: boolean;
                continuation?: string;
              }
            | undefined
          >,
        patchConfig: (patch) => {
          for (const [key, value] of Object.entries(patch)) {
            if (value && typeof value === 'object' && !Array.isArray(value)) {
              config.setPartial(key, value);
            } else {
              config.set(key, value);
            }
          }
        },
        getAppMeta: () =>
          Promise.resolve({
            name: 'pear-desktop',
            version: electronApp.getVersion(),
            platform: process.platform,
            arch: process.arch,
            electron: process.versions.electron,
            node: process.versions.node,
            cpus: os.cpus().length,
            totalMemoryBytes: os.totalmem(),
            freeMemoryBytes: os.freemem(),
          }),
        getFeatureFlags: () =>
          Promise.resolve(Object.fromEntries(featureFlagOverrides.entries())),
        setFeatureFlags: (patch) => {
          for (const [k, v] of Object.entries(patch)) {
            featureFlagOverrides.set(k, v);
          }
          return Promise.resolve();
        },
        deleteFeatureFlags: (flags) => {
          for (const flag of flags) {
            featureFlagOverrides.delete(flag);
          }
          return Promise.resolve();
        },
      },
    );
    const mcpTools = createMcpTools(operations);
    registerMcp(this.app, backendCtx, mcpTools);

    // swagger
    this.app.openAPIRegistry.registerComponent(
      'securitySchemes',
      'bearerAuth',
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    );
    this.app.doc('/doc', {
      openapi: '3.1.0',
      info: {
        version: '1.0.0',
        title: `${APPLICATION_NAME} API Server`,
        description:
          'Note: You need to get an access token using the `/auth/{id}` endpoint first to call any API endpoints under `/api` or `/mcp`.',
      },
      security: [
        {
          bearerAuth: [],
        },
      ],
    });

    this.app.get('/swagger', swaggerUI({ url: '/doc' }));
  },
  run(apiConfig) {
    if (!this.app) return;

    try {
      const wss = new WebSocketServer({ noServer: true });
      this.wss = wss;
      const serveOptions =
        apiConfig.useHttps && apiConfig.certPath && apiConfig.keyPath
          ? {
              fetch: this.app.fetch.bind(this.app),
              port: apiConfig.port,
              hostname: apiConfig.hostname,
              createServer: createHttpsServer,
              serverOptions: {
                key: readFileSync(apiConfig.keyPath),
                cert: readFileSync(apiConfig.certPath),
              },
              websocket: { server: wss },
            }
          : {
              fetch: this.app.fetch.bind(this.app),
              port: apiConfig.port,
              hostname: apiConfig.hostname,
              createServer: createHttpServer,
              websocket: { server: wss },
            };

      this.server = serve(serveOptions);
    } catch (err) {
      console.error(err);
    }
  },
  end() {
    this.wss?.close();
    this.wss = undefined;
    this.server?.close();
    this.server = undefined;
  },
});
