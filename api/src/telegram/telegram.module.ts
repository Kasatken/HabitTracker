import { Module } from '@nestjs/common';
import { ConnectorsModule } from '../connectors/connectors.module.js';
import { DaysModule } from '../days/days.module.js';
import { HabitsModule } from '../habits/habits.module.js';
import { SupportModule } from '../support/support.module.js';
import { BotController } from './bot.controller.js';
import { RemindersService } from './reminders.service.js';
import { TelegramController } from './telegram.controller.js';
import { TelegramService } from './telegram.service.js';

@Module({
  imports: [DaysModule, HabitsModule, ConnectorsModule, SupportModule],
  controllers: [TelegramController, BotController],
  providers: [TelegramService, RemindersService],
})
export class TelegramModule {}
