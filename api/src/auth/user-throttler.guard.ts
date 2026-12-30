import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AuthorizedRequest } from './current-user.decorator.js';

/** Все запросы приходят через Tailscale с одного адреса, поэтому считаем их по пользователю. */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(
    request: Partial<AuthorizedRequest>,
  ): Promise<string> {
    return request.user?.id ?? request.ip ?? 'unknown';
  }
}
