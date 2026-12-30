import { Body, Controller, Delete, HttpCode, Param, Put } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import {
  type CompletionLevel,
  completeSchema,
  type EntryParams,
  entryParamsSchema,
  explainSchema,
  type MissReason,
} from '../contract.js';
import type { User } from '../generated/prisma/client.js';
import { EntriesService } from './entries.service.js';

@Controller('habits/:habitId/entries/:date')
export class EntriesController {
  constructor(private readonly entries: EntriesService) {}

  @Put()
  @HttpCode(204)
  complete(
    @CurrentUser() user: User,
    @Param({ schema: entryParamsSchema }) { habitId, date }: EntryParams,
    @Body({ schema: completeSchema }) { level }: { level: CompletionLevel },
  ): Promise<void> {
    return this.entries.complete(user, habitId, date, level);
  }

  @Delete()
  @HttpCode(204)
  undo(
    @CurrentUser() user: User,
    @Param({ schema: entryParamsSchema }) { habitId, date }: EntryParams,
  ): Promise<void> {
    return this.entries.undo(user, habitId, date);
  }

  @Put('move')
  @HttpCode(204)
  move(
    @CurrentUser() user: User,
    @Param({ schema: entryParamsSchema }) { habitId, date }: EntryParams,
  ): Promise<void> {
    return this.entries.move(user, habitId, date);
  }

  @Put('reason')
  @HttpCode(204)
  explainMiss(
    @CurrentUser() user: User,
    @Param({ schema: entryParamsSchema }) { habitId, date }: EntryParams,
    @Body({ schema: explainSchema }) { reason }: { reason: MissReason },
  ): Promise<void> {
    return this.entries.explainMiss(user, habitId, date, reason);
  }
}
