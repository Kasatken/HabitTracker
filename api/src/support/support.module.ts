import { Module } from '@nestjs/common';
import { DaysModule } from '../days/days.module.js';
import { ChatService } from './chat.service.js';
import { SupportController } from './support.controller.js';
import { SupportService } from './support.service.js';

@Module({
  imports: [DaysModule],
  controllers: [SupportController],
  providers: [SupportService, ChatService],
  exports: [SupportService],
})
export class SupportModule {}
