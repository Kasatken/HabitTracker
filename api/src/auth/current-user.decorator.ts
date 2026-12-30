import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { User } from '../generated/prisma/client.js';

export type AuthorizedRequest = FastifyRequest & { user: User };

export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthorizedRequest>().user,
);
