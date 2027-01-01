import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import {
  type BotDay,
  type TelegramSettings,
  telegramSettingsSchema,
  type TelegramView,
} from '../contract.js';
import type { User } from '../generated/prisma/client.js';
import { TelegramService } from './telegram.service.js';

/** Сюда обращаются и сайт, и бот от имени подключённого пользователя. */
@Controller('telegram')
export class TelegramController {
  constructor(private readonly telegram: TelegramService) {}

  @Get()
  getView(@CurrentUser() user: User): Promise<TelegramView> {
    return this.telegram.getView(user);
  }

  @Post('link')
  createLink(@CurrentUser() user: User): { url: string } {
    return this.telegram.createLink(user);
  }

  @Put()
  @HttpCode(204)
  configure(
    @CurrentUser() user: User,
    @Body({ schema: telegramSettingsSchema }) settings: TelegramSettings,
  ): Promise<void> {
    return this.telegram.configure(user, settings);
  }

  @Delete()
  @HttpCode(204)
  disconnect(@CurrentUser() user: User): Promise<void> {
    return this.telegram.disconnect(user);
  }

  @Get('day')
  getDay(@CurrentUser() user: User): Promise<BotDay> {
    return this.telegram.getDay(user);
  }

  @Post('snooze')
  @HttpCode(204)
  snooze(@CurrentUser() user: User): Promise<void> {
    return this.telegram.snooze(user);
  }
}
