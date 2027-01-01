import { z } from 'zod';

const optionalSecret = z
  .string()
  .refine((secret) => secret === '' || secret.length >= 32, {
    message: 'Нужно не меньше 32 символов',
  })
  .optional();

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
    /** Общий секрет с ботом. Без него трекер работает, но бота не слушает. */
    BOT_SECRET: optionalSecret,
    /** Шифрует токены коннекторов и всё личное. Потеряешь его — потеряешь и их. */
    SECRET_KEY: optionalSecret,
    /** Ключ OpenRouter. Без него собеседник отвечает заготовленными словами. */
    OPENROUTER_API_KEY: z.string().optional(),
    AI_MODEL: z
      .string()
      .optional()
      .transform((id) => id || 'deepseek/deepseek-v4.1-flash-1214:tee'),
    AI_MONTHLY_LIMIT_USD: z.coerce.number().positive().default(1),
    /** Папка хранилища Obsidian на сервере. */
    OBSIDIAN_DIR: z.string().optional(),
    /** Вход без Tailscale, только для разработки. */
    DEV_LOGIN: z.string().optional(),
  })
  .refine((env) => env.NODE_ENV !== 'production' || !env.DEV_LOGIN, {
    message: 'DEV_LOGIN нельзя включать в production',
  });

export const config = configSchema.parse(process.env);
