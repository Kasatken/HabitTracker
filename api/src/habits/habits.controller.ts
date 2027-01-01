import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import {
  type HabitDetails,
  type HabitInput,
  type HabitParams,
  habitParamsSchema,
  habitSchema,
} from '../contract.js';
import type { User } from '../generated/prisma/client.js';
import { HabitsService } from './habits.service.js';

@Controller('habits')
export class HabitsController {
  constructor(private readonly habits: HabitsService) {}

  @Post()
  create(
    @CurrentUser() user: User,
    @Body({ schema: habitSchema }) input: HabitInput,
  ): Promise<{ id: string }> {
    return this.habits.create(user, input);
  }

  @Get(':habitId')
  getDetails(
    @CurrentUser() user: User,
    @Param({ schema: habitParamsSchema }) { habitId }: HabitParams,
  ): Promise<HabitDetails> {
    return this.habits.getDetails(user, habitId);
  }

  @Put(':habitId')
  @HttpCode(204)
  update(
    @CurrentUser() user: User,
    @Param({ schema: habitParamsSchema }) { habitId }: HabitParams,
    @Body({ schema: habitSchema }) input: HabitInput,
  ): Promise<void> {
    return this.habits.update(user, habitId, input);
  }

  @Put(':habitId/archive')
  @HttpCode(204)
  archive(
    @CurrentUser() user: User,
    @Param({ schema: habitParamsSchema }) { habitId }: HabitParams,
  ): Promise<void> {
    return this.habits.setArchived(user, habitId, true);
  }

  @Delete(':habitId/archive')
  @HttpCode(204)
  restore(
    @CurrentUser() user: User,
    @Param({ schema: habitParamsSchema }) { habitId }: HabitParams,
  ): Promise<void> {
    return this.habits.setArchived(user, habitId, false);
  }
  @Delete(':habitId')
  @HttpCode(204)
  remove(
    @CurrentUser() user: User,
    @Param({ schema: habitParamsSchema }) { habitId }: HabitParams,
  ): Promise<void> {
    return this.habits.remove(user, habitId);
  }
}
