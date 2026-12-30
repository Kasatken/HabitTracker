import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { TodayView } from '../contract.js';
import type { User } from '../generated/prisma/client.js';
import { TodayService } from './today.service.js';

@Controller('today')
export class TodayController {
  constructor(private readonly today: TodayService) {}

  @Get()
  getToday(@CurrentUser() user: User): Promise<TodayView> {
    return this.today.getToday(user);
  }
}
