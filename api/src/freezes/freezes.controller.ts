import { Body, Controller, Delete, HttpCode, Param, Put } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import {
  type FreezeParams,
  freezeParamsSchema,
  type FreezeReason,
  freezeSchema,
} from '../contract.js';
import type { User } from '../generated/prisma/client.js';
import { FreezesService } from './freezes.service.js';

@Controller('freezes/:date')
export class FreezesController {
  constructor(private readonly freezes: FreezesService) {}

  @Put()
  @HttpCode(204)
  freeze(
    @CurrentUser() user: User,
    @Param({ schema: freezeParamsSchema }) { date }: FreezeParams,
    @Body({ schema: freezeSchema }) { reason }: { reason: FreezeReason },
  ): Promise<void> {
    return this.freezes.freeze(user, date, reason);
  }

  @Delete()
  @HttpCode(204)
  unfreeze(
    @CurrentUser() user: User,
    @Param({ schema: freezeParamsSchema }) { date }: FreezeParams,
  ): Promise<void> {
    return this.freezes.unfreeze(user, date);
  }
}
