import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { Observable } from 'rxjs';
import type { AuthorizedRequest } from '../auth/current-user.decorator.js';
import { DayCloserService } from './day-closer.service.js';

/** Перед любым ответом подводит итоги прошедших дней, чтобы все экраны видели одно и то же. */
@Injectable()
export class CloseDaysInterceptor implements NestInterceptor {
  constructor(private readonly dayCloser: DayCloserService) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const { user } = context
      .switchToHttp()
      .getRequest<Partial<AuthorizedRequest>>();
    if (user) await this.dayCloser.closeFinishedDays(user);
    return next.handle();
  }
}
