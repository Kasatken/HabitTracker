import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { BehaviorView } from '../contract.js';
import type { User } from '../generated/prisma/client.js';
import { BehaviorService } from './behavior.service.js';

@Controller('behavior')
export class BehaviorController {
  constructor(private readonly behavior: BehaviorService) {}

  @Get()
  getBehavior(@CurrentUser() user: User): Promise<BehaviorView> {
    return this.behavior.getBehavior(user);
  }
}
