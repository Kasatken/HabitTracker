import { Body, Controller, Delete, HttpCode, Param, Put } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import {
  type NoteInput,
  type NoteParams,
  noteParamsSchema,
  noteSchema,
} from '../contract.js';
import type { User } from '../generated/prisma/client.js';
import { NotesService } from './notes.service.js';

@Controller('notes/:date')
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Put()
  @HttpCode(204)
  save(
    @CurrentUser() user: User,
    @Param({ schema: noteParamsSchema }) { date }: NoteParams,
    @Body({ schema: noteSchema }) input: NoteInput,
  ): Promise<void> {
    return this.notes.save(user, date, input);
  }

  @Delete()
  @HttpCode(204)
  remove(
    @CurrentUser() user: User,
    @Param({ schema: noteParamsSchema }) { date }: NoteParams,
  ): Promise<void> {
    return this.notes.remove(user, date);
  }
}
