import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  addDays,
  boundsOf,
  daysBetween,
  localTime,
  toDate,
  toDay,
} from '../calendar.js';
import type {
  ConnectInput,
  Day,
  PhoneInput,
  SourceId,
  WorkItem,
  WorkView,
} from '../contract.js';
import { DatabaseService } from '../database.service.js';
import { EntriesService } from '../days/entries.service.js';
import { TodayService } from '../days/today.service.js';
import type { Connection, User } from '../generated/prisma/client.js';
import type { MetricId } from '../metrics.js';
import { seal, unseal } from '../secret-box.js';
import { describeDay } from './daily-note.js';
import { fetchObsidian, writeDaily } from './obsidian.js';
import {
  type FetchDay,
  type Fields,
  type Reading,
  SourceError,
} from './source.js';
import { fetchCodeforces } from './sources/codeforces.js';
import { fetchGithub } from './sources/github.js';
import { fetchGitlab } from './sources/gitlab.js';
import { fetchTodoist } from './sources/todoist.js';
import { fetchToggl } from './sources/toggl.js';
import { fetchWakatime } from './sources/wakatime.js';

/** Телефон присылает данные сам, остальные сервисы опрашиваем. */
const SOURCES: Record<SourceId, FetchDay> = {
  github: fetchGithub,
  gitlab: fetchGitlab,
  wakatime: fetchWakatime,
  toggl: fetchToggl,
  todoist: fetchTodoist,
  codeforces: fetchCodeforces,
  obsidian: fetchObsidian,
  phone: async () => [],
};

/** До этого часа дособираем вчерашний день: сервисы отдают данные с опозданием. */
const LATE_HOUR = 6;
const FRESH_MS = 30_000;

/** Собирает из чужих сервисов работу за день и заполняет ею счётчики. */
@Injectable()
export class ConnectorsService {
  private readonly logger = new Logger(ConnectorsService.name);
  private isSyncing = false;

  constructor(
    private readonly database: DatabaseService,
    private readonly entries: EntriesService,
    private readonly today: TodayService,
  ) {}

  @Cron('0 */10 * * * *')
  async syncEveryone(): Promise<void> {
    if (this.isSyncing) return;
    this.isSyncing = true;
    try {
      const users = await this.database.user.findMany({
        where: { connections: { some: {} } },
      });
      for (const user of users) await this.sync(user);
    } catch (error) {
      this.logger.error('Не удалось обновить коннекторы', error);
    } finally {
      this.isSyncing = false;
    }
  }

  async getWork(user: User, count: number): Promise<WorkView> {
    const today = localTime(user.timezone).day;
    const firstDay = addDays(today, 1 - count);
    const [connections, metrics] = await Promise.all([
      this.database.connection.findMany({ where: { userId: user.id } }),
      this.database.metric.findMany({
        where: { userId: user.id, date: { gte: toDate(firstDay) } },
      }),
    ]);
    return {
      connectors: (Object.keys(SOURCES) as SourceId[]).map((source) => {
        const connection = connections.find((item) => item.source === source);
        return {
          source,
          isConnected: connection !== undefined,
          error: connection?.error ?? null,
          syncedAt: connection?.syncedAt?.toISOString() ?? null,
        };
      }),
      today: await this.getDay(user, today),
      days: daysBetween(firstDay, today).map((date) => ({
        date,
        values: Object.fromEntries(
          metrics
            .filter((item) => toDay(item.date) === date)
            .map(({ metric, value }) => [metric, value]),
        ),
      })),
    };
  }

  async getDay(user: User, day: Day): Promise<WorkItem[]> {
    const metrics = await this.database.metric.findMany({
      where: { userId: user.id, date: toDate(day), value: { gt: 0 } },
      orderBy: { metric: 'asc' },
    });
    return metrics.map(({ metric, value, details }) => ({
      metric: metric as MetricId,
      value,
      details,
    }));
  }

  /** Сначала пробует загрузить день и сохраняет токен, только если он подошёл. */
  async connect(
    user: User,
    source: SourceId,
    input: ConnectInput,
  ): Promise<void> {
    const fields = Object.fromEntries(
      Object.entries(input).filter(([, value]) => value),
    );
    const needed = missingField(source, fields);
    if (needed) throw new BadRequestException(needed);

    const day = localTime(user.timezone).day;
    const secret = seal(fields);
    let readings: Reading[];
    try {
      readings = await this.fetch(source, fields, day, user);
    } catch (error) {
      throw new BadRequestException(explain(error));
    }
    const data = { secret, error: null, syncedAt: new Date() };
    await this.database.connection.upsert({
      where: { userId_source: { userId: user.id, source } },
      create: { userId: user.id, source, ...data },
      update: data,
    });
    await this.save(user, day, readings);
    if (source === 'obsidian') await this.writeNote(user, fields, day);
  }

  /** Вместе с доступом удаляются и собранные числа. Отметки привычек остаются. */
  async disconnect(user: User, source: SourceId): Promise<void> {
    await this.database.$transaction([
      this.database.connection.deleteMany({
        where: { userId: user.id, source },
      }),
      this.database.metric.deleteMany({
        where: { userId: user.id, metric: { startsWith: `${source}.` } },
      }),
    ]);
  }

  async receiveFromPhone(
    user: User,
    { date, steps, sleep, workout }: PhoneInput,
  ): Promise<void> {
    const day = localTime(user.timezone).day;
    if (date && (date > day || date < addDays(day, -7))) {
      throw new BadRequestException('Дата должна быть за последнюю неделю');
    }
    const values = {
      'phone.steps': steps,
      'phone.sleep': sleep,
      'phone.workout': workout,
    };
    const readings = Object.entries(values).flatMap(([metric, value]) =>
      value === undefined ? [] : [{ metric: metric as MetricId, value }],
    );
    const key = { userId: user.id, source: 'phone' };
    await this.database.connection.upsert({
      where: { userId_source: key },
      create: { ...key, secret: '', syncedAt: new Date() },
      update: { syncedAt: new Date() },
    });
    await this.save(user, date ?? day, readings);
  }

  async sync(user: User): Promise<void> {
    const connections = await this.database.connection.findMany({
      where: { userId: user.id, source: { not: 'phone' } },
    });
    const isStale = ({ syncedAt }: Connection) =>
      !syncedAt || Date.now() - syncedAt.getTime() > FRESH_MS;
    await Promise.all(
      connections
        .filter(isStale)
        // Заметку дня пишем последней, когда все числа уже собраны.
        .filter(({ source }) => source !== 'obsidian')
        .map((connection) => this.syncOne(user, connection)),
    );
    const obsidian = connections.find(({ source }) => source === 'obsidian');
    if (obsidian) await this.syncOne(user, obsidian);
  }

  private async syncOne(user: User, connection: Connection): Promise<void> {
    const { day, minute } = localTime(user.timezone);
    const days = minute < LATE_HOUR * 60 ? [addDays(day, -1), day] : [day];
    const source = connection.source as SourceId;
    let problem: string | null = null;
    try {
      const fields = unseal<Fields>(connection.secret);
      if (!fields) throw new SourceError('Ключ сменился, подключи заново');
      for (const date of days) {
        await this.save(
          user,
          date,
          await this.fetch(source, fields, date, user),
        );
      }
      if (source === 'obsidian') await this.writeNote(user, fields, day);
    } catch (error) {
      problem = explain(error);
      if (!(error instanceof SourceError)) {
        this.logger.error(`Сбой коннектора ${source}`, error);
      }
    }
    await this.database.connection.updateMany({
      where: { userId: user.id, source },
      data: { error: problem, ...(!problem && { syncedAt: new Date() }) },
    });
  }

  private fetch(
    source: SourceId,
    fields: Fields,
    day: Day,
    { timezone }: User,
  ): Promise<Reading[]> {
    return SOURCES[source](fields, {
      day,
      timezone,
      ...boundsOf(day, timezone),
    });
  }

  private async save(user: User, day: Day, readings: Reading[]): Promise<void> {
    for (const { metric, value, details = '' } of readings) {
      const key = { userId: user.id, date: toDate(day), metric };
      const data = { value, details: details.slice(0, 300) };
      await this.database.metric.upsert({
        where: { userId_date_metric: key },
        create: { ...key, ...data },
        update: data,
      });
      if (value > 0) await this.fillCounters(user, day, metric, value);
    }
  }

  /** Коннектор только прибавляет: сделанное вручную он не уменьшит. */
  private async fillCounters(
    user: User,
    day: Day,
    metric: MetricId,
    value: number,
  ): Promise<void> {
    const habits = await this.database.habit.findMany({
      where: { userId: user.id, archivedAt: null, metric },
      include: { amounts: { where: { date: toDate(day) } } },
    });
    for (const habit of habits) {
      if (value <= (habit.amounts[0]?.value ?? 0)) continue;
      try {
        await this.entries.setAmount(user, habit.id, day, { amount: value });
      } catch (error) {
        // Сегодня привычка не запланирована: число видно в работе за день.
        this.logger.debug(`Счётчик ${habit.id} не заполнен: ${String(error)}`);
      }
    }
  }

  private async writeNote(user: User, { folder }: Fields, day: Day) {
    const [today, work] = await Promise.all([
      this.today.getToday(user),
      this.getDay(user, day),
    ]);
    await writeDaily(folder, day, describeDay(today, work));
  }
}

function missingField(source: SourceId, fields: Fields): string | null {
  if (source === 'phone') return 'Телефон подключается сам первой отправкой';
  if (source === 'obsidian') return null;
  if (source === 'codeforces') return fields.handle ? null : 'Впиши имя';
  return fields.token ? null : 'Впиши токен';
}

function explain(error: unknown): string {
  return error instanceof SourceError
    ? error.message
    : 'Не получилось прочитать данные сервиса';
}
