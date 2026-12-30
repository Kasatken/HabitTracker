import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import {
  type InsightsQuery,
  insightsQuerySchema,
  type InsightsView,
  type WeekRecap,
} from '../contract.js';
import type { User } from '../generated/prisma/client.js';
import { InsightsService } from './insights.service.js';

@Controller('insights')
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  @Get()
  getInsights(
    @CurrentUser() user: User,
    @Query({ schema: insightsQuerySchema }) query: InsightsQuery,
  ): Promise<InsightsView> {
    return this.insights.getInsights(user, query);
  }

  @Get('week')
  async getWeekRecap(
    @CurrentUser() user: User,
  ): Promise<{ recap: WeekRecap | null }> {
    return { recap: await this.insights.getWeekRecap(user) };
  }
}
