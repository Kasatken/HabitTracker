import { Injectable } from '@nestjs/common';
import { localTime, toDate } from '../calendar.js';
import type { Day, NoteInput } from '../contract.js';
import { DatabaseService } from '../database.service.js';
import type { User } from '../generated/prisma/client.js';
import { assertEditable } from './entries.service.js';

/** Дневник: одна запись о настроении на день. */
@Injectable()
export class NotesService {
  constructor(private readonly database: DatabaseService) {}

  async save(user: User, date: Day, input: NoteInput): Promise<void> {
    assertEditable(date, localTime(user.timezone).day);
    const key = { userId: user.id, date: toDate(date) };
    await this.database.dayNote.upsert({
      where: { userId_date: key },
      create: { ...key, ...input },
      update: input,
    });
  }

  async remove(user: User, date: Day): Promise<void> {
    assertEditable(date, localTime(user.timezone).day);
    await this.database.dayNote.deleteMany({
      where: { userId: user.id, date: toDate(date) },
    });
  }
}
