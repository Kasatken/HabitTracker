import { createHash, timingSafeEqual } from 'node:crypto';
import { SetMetadata } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { config } from '../config.js';

export const IS_BOT_ONLY = 'isBotOnly';

/** Адрес, на который может обратиться только бот. */
export const BotOnly = () => SetMetadata(IS_BOT_ONLY, true);

/** Бот доказывает, что он свой, общим секретом из .env. */
export function isBot({ headers }: FastifyRequest): boolean {
  const secret = headers['x-bot-secret'];
  if (!config.BOT_SECRET || typeof secret !== 'string') return false;
  // Сравнение за одинаковое время не выдаёт, сколько символов угадано.
  return timingSafeEqual(digest(secret), digest(config.BOT_SECRET));
}

function digest(text: string): Buffer {
  return createHash('sha256').update(text).digest();
}
