import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { addDays, localTime, toDate } from '../calendar.js';
import { config } from '../config.js';
import { DatabaseService } from '../database.service.js';
import type { User } from '../generated/prisma/client.js';
import { IS_BOT_ONLY, isBot } from './bot.js';
import type { AuthorizedRequest } from './current-user.decorator.js';
import { IS_PUBLIC } from './public.decorator.js';

/**
 * Узнаёт пользователя по заголовку, который добавляет `tailscale serve`.
 * Подделать его извне нельзя: Tailscale удаляет такой заголовок из входящих
 * запросов, а сам сервер слушает только 127.0.0.1.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly database: DatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.get(IS_PUBLIC, context.getHandler())) return true;

    const request = context.switchToHttp().getRequest<AuthorizedRequest>();
    const isBotOnly = this.reflector.get(IS_BOT_ONLY, context.getHandler());
    if (isBot(request)) {
      if (!isBotOnly) {
        request.user = await this.findByChat(
          request.headers['x-telegram-chat'],
        );
      }
      return true;
    }
    if (isBotOnly) throw new UnauthorizedException('Сюда может только бот');

    const login = request.headers['tailscale-user-login'] ?? config.DEV_LOGIN;
    if (typeof login !== 'string') {
      throw new UnauthorizedException('Войди в сеть Tailscale');
    }

    request.user = await this.findOrCreateUser(
      login,
      readTimezone(request.headers['x-timezone']),
    );
    return true;
  }

  private async findByChat(chatId: unknown): Promise<User> {
    const link =
      typeof chatId === 'string' &&
      (await this.database.telegram.findUnique({
        where: { chatId },
        include: { user: true },
      }));
    if (!link) throw new UnauthorizedException('Чат не подключён к трекеру');
    return link.user;
  }

  private async findOrCreateUser(
    login: string,
    timezone: string | null,
  ): Promise<User> {
    const user = await this.database.user.findUnique({ where: { login } });
    if (user && (!timezone || user.timezone === timezone)) return user;
    if (user) {
      return this.database.user.update({
        where: { login },
        data: { timezone: timezone! },
      });
    }

    const newTimezone = timezone ?? 'UTC';
    const yesterday = addDays(localTime(newTimezone).day, -1);
    // Первая страница шлёт несколько запросов сразу, создать пользователя успеет один.
    await this.database.user.createMany({
      data: [
        { login, timezone: newTimezone, closedThrough: toDate(yesterday) },
      ],
      skipDuplicates: true,
    });
    return this.database.user.findUniqueOrThrow({ where: { login } });
  }
}

function readTimezone(header: unknown): string | null {
  if (typeof header !== 'string') return null;
  try {
    return new Intl.DateTimeFormat('en', { timeZone: header }).resolvedOptions()
      .timeZone;
  } catch {
    return null;
  }
}
