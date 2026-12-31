import { getConnInfo } from '@hono/node-server/conninfo';
import { createRoute, z } from '@hono/zod-openapi';
import { dialog } from 'electron';
import { sign } from 'hono/jwt';

import { t } from '@/i18n';

import { type APIServerConfig, AuthStrategy } from '../../config';

import type { JWTPayload } from '../scheme';
import type { HonoApp } from '../types';
import type { BackendContext } from '@/types/contexts';

const CLIENT_ID_SCHEMA = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .refine(
    (value) => {
      for (const ch of value) {
        const code = ch.charCodeAt(0);
        if (code < 32 || code === 127) {
          return false;
        }
      }
      return true;
    },
    { message: 'Client ID must not contain control characters' },
  );

const pendingApprovals = new Map<string, Promise<boolean>>();

const routes = {
  request: createRoute({
    method: 'post',
    path: '/auth/{id}',
    summary: 'Request API access token',
    description:
      'Authorizes a client ID (prompting the user when authStrategy is AUTH_AT_FIRST) and returns a signed HS256 JWT access token.',
    security: [],
    request: {
      params: z.object({
        id: CLIENT_ID_SCHEMA,
      }),
    },
    responses: {
      200: {
        description: 'Success',
        content: {
          'application/json': {
            schema: z.object({
              accessToken: z.string(),
            }),
          },
        },
      },
      403: {
        description: 'Forbidden',
      },
      503: {
        description: 'API server signing secret is not initialized',
      },
    },
  }),
};

export const register = (
  app: HonoApp,
  { getConfig, setConfig }: BackendContext<APIServerConfig>,
) => {
  app.openapi(routes.request, async (ctx) => {
    const config = await getConfig();
    if (!config.secret) {
      ctx.status(503);
      return ctx.body(null);
    }

    const { id } = ctx.req.valid('param');

    if (config.authorizedClients.includes(id)) {
      // Already authorized
    } else if (config.authStrategy === AuthStrategy.AUTH_AT_FIRST) {
      let approval = pendingApprovals.get(id);
      if (!approval) {
        const origin = getConnInfo(ctx).remote.address ?? 'unknown';
        approval = dialog
          .showMessageBox({
            title: t('plugins.api-server.dialog.request.title'),
            message: t('plugins.api-server.dialog.request.message', {
              origin,
              ID: id,
            }),
            buttons: [
              t('plugins.api-server.dialog.request.buttons.allow'),
              t('plugins.api-server.dialog.request.buttons.deny'),
            ],
            defaultId: 1,
            cancelId: 1,
          })
          .then((result) => result.response === 0)
          .finally(() => {
            pendingApprovals.delete(id);
          });
        pendingApprovals.set(id, approval);
      }

      if (!(await approval)) {
        ctx.status(403);
        return ctx.body(null);
      }
    } else if (config.authStrategy === AuthStrategy.NONE) {
      // Authorization disabled by user configuration
    } else {
      ctx.status(403);
      return ctx.body(null);
    }

    const latestConfig = await getConfig();
    if (!latestConfig.authorizedClients.includes(id)) {
      setConfig({
        authorizedClients: [...latestConfig.authorizedClients, id],
      });
    }

    const token = await sign(
      {
        id,
        iat: Math.floor(Date.now() / 1000),
      } satisfies JWTPayload,
      latestConfig.secret,
      'HS256',
    );

    ctx.status(200);
    return ctx.json({
      accessToken: token,
    });
  });
};
