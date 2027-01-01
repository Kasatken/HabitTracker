import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { config } from '../config.js';
import { isBot } from './bot.js';
import { IS_PUBLIC } from './public.decorator.js';

const appUrl = new URL(config.APP_URL);

/**
 * Вход через Tailscale срабатывает сам, поэтому чужой сайт мог бы отправить
 * запрос от имени пользователя. Проверка адреса закрывает эту возможность.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (this.reflector.get(IS_PUBLIC, context.getHandler())) return true;

    const request = context.switchToHttp().getRequest<FastifyRequest>();
    // Бот ходит по внутреннему адресу, а чужая страница его секрета не знает.
    if (isBot(request)) return true;

    const { method, headers } = request;
    const isOurHost = headers.host === appUrl.host;
    // Свой заголовок чужая страница прислать не может, а команда на телефоне может.
    const isOurPage =
      method === 'GET' ||
      headers.origin === appUrl.origin ||
      headers['x-tracker-client'] !== undefined;
    if (isOurHost && isOurPage) return true;

    throw new ForbiddenException(`Открой трекер по адресу ${config.APP_URL}`);
  }
}
