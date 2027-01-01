import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import {
  type ConnectInput,
  connectSchema,
  type InsightsQuery,
  insightsQuerySchema,
  type PhoneInput,
  phoneSchema,
  type SourceParams,
  sourceParamsSchema,
  type WorkView,
} from '../contract.js';
import type { User } from '../generated/prisma/client.js';
import { ConnectorsService } from './connectors.service.js';

@Controller('work')
export class ConnectorsController {
  constructor(private readonly connectors: ConnectorsService) {}

  @Get()
  getWork(
    @CurrentUser() user: User,
    @Query({ schema: insightsQuerySchema }) { days }: InsightsQuery,
  ): Promise<WorkView> {
    return this.connectors.getWork(user, days);
  }

  @Post('sync')
  @HttpCode(204)
  sync(@CurrentUser() user: User): Promise<void> {
    return this.connectors.sync(user);
  }

  /** Сюда присылают числа команды на телефоне. */
  @Post('phone')
  @HttpCode(204)
  receiveFromPhone(
    @CurrentUser() user: User,
    @Body({ schema: phoneSchema }) input: PhoneInput,
  ): Promise<void> {
    return this.connectors.receiveFromPhone(user, input);
  }

  @Put('connectors/:source')
  @HttpCode(204)
  connect(
    @CurrentUser() user: User,
    @Param({ schema: sourceParamsSchema }) { source }: SourceParams,
    @Body({ schema: connectSchema }) input: ConnectInput,
  ): Promise<void> {
    return this.connectors.connect(user, source, input);
  }

  @Delete('connectors/:source')
  @HttpCode(204)
  disconnect(
    @CurrentUser() user: User,
    @Param({ schema: sourceParamsSchema }) { source }: SourceParams,
  ): Promise<void> {
    return this.connectors.disconnect(user, source);
  }
}
