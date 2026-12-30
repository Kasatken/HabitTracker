import { Controller, Get } from '@nestjs/common';
import { Public } from './auth/public.decorator.js';
import { DatabaseService } from './database.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  @Public()
  async check(): Promise<{ status: 'ok' }> {
    await this.database.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  }
}
