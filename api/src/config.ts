import { z } from 'zod';

const configSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('production'),
    /** Наружу сервер не слушает: запросы ему передаёт tailscale serve. */
    HOST: z.string().default('127.0.0.1'),
    PORT: z.coerce.number().int().default(3000),
    DATABASE_URL: z.url(),
    /** Единственный адрес, с которого API принимает запросы. */
    APP_URL: z.url(),
    /** Вход без Tailscale, только для разработки. */
    DEV_LOGIN: z.string().optional(),
  })
  .refine((env) => env.NODE_ENV !== 'production' || !env.DEV_LOGIN, {
    message: 'DEV_LOGIN нельзя включать в production',
  });

export const config = configSchema.parse(process.env);
