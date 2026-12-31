import { z } from '@hono/zod-openapi';

export const SwitchRepeatSchema = z.object({
  iteration: z.number().int().min(1).max(10),
});
