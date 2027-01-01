import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { BotOnly } from '../auth/bot.js';
import {
  type BotLinkInput,
  botLinkSchema,
  type BotPollInput,
  botPollSchema,
  type BotReminder,
} from '../contract.js';
import { RemindersService } from './reminders.service.js';
import { TelegramService } from './telegram.service.js';

/** Служебные запросы бота, когда пользователь ещё не известен. */
@Controller('bot')
export class BotController {
  constructor(
    private readonly telegram: TelegramService,
    private readonly reminders: RemindersService,
  ) {}

  @BotOnly()
  @Post('link')
  @HttpCode(204)
  connect(@Body({ schema: botLinkSchema }) input: BotLinkInput): Promise<void> {
    return this.telegram.connect(input);
  }

  @BotOnly()
  @Post('reminders')
  @HttpCode(200)
  collect(
    @Body({ schema: botPollSchema }) { botName }: BotPollInput,
  ): Promise<BotReminder[]> {
    this.telegram.rememberBot(botName);
    return this.reminders.collect();
  }
}
