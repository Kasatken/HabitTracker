import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import {
  type BotAnswer,
  type MomentKind,
  momentSchema,
  type SayInput,
  saySchema,
  type StartDialogInput,
  startDialogSchema,
  type SupportInput,
  supportSchema,
  type SupportView,
} from '../contract.js';
import type { User } from '../generated/prisma/client.js';
import { ChatService } from './chat.service.js';
import { SupportService } from './support.service.js';

@Controller('support')
export class SupportController {
  constructor(
    private readonly support: SupportService,
    private readonly chat: ChatService,
  ) {}

  @Get()
  getView(@CurrentUser() user: User): Promise<SupportView> {
    return this.support.getView(user);
  }

  @Put()
  @HttpCode(204)
  save(
    @CurrentUser() user: User,
    @Body({ schema: supportSchema }) input: SupportInput,
  ): Promise<void> {
    return this.support.save(user, input);
  }

  @Delete()
  @HttpCode(204)
  forget(@CurrentUser() user: User): Promise<void> {
    return this.support.forget(user);
  }

  @Post('dialog')
  @HttpCode(200)
  start(
    @CurrentUser() user: User,
    @Body({ schema: startDialogSchema }) input: StartDialogInput,
  ): Promise<BotAnswer> {
    return this.chat.start(user, input);
  }

  @Post('say')
  @HttpCode(200)
  say(
    @CurrentUser() user: User,
    @Body({ schema: saySchema }) { text }: SayInput,
  ): Promise<BotAnswer> {
    return this.chat.say(user, text);
  }

  @Post('skip')
  @HttpCode(200)
  skip(@CurrentUser() user: User): Promise<BotAnswer> {
    return this.chat.skip(user);
  }

  @Post('moments')
  @HttpCode(200)
  addMoment(
    @CurrentUser() user: User,
    @Body({ schema: momentSchema }) { kind }: { kind: MomentKind },
  ): Promise<BotAnswer> {
    return this.chat.addMoment(user, kind);
  }
}
