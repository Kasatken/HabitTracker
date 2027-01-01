import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { addDays, daysBetween, localTime, toDate, toDay } from '../calendar.js';
import { config } from '../config.js';
import type {
  Day,
  MomentKind,
  SupportInput,
  SupportView,
} from '../contract.js';
import { DatabaseService } from '../database.service.js';
import { TodayService } from '../days/today.service.js';
import type { User } from '../generated/prisma/client.js';
import { seal, unseal } from '../secret-box.js';
import { CRISIS_TEXT, DANGER_MARK, looksDangerous } from './crisis.js';
import { findHardHours } from './hard-hours.js';
import { type ChatMessage, complete, hasModel } from './openrouter.js';
import { NOTES_RULES, RULES } from './prompt.js';

const STATS_DAYS = 30;
const MOMENT_DAYS = 60;
const KEEP_MESSAGES_DAYS = 14;
const HISTORY_MESSAGES = 8;
const MAX_REPLIES = 30;
const MAX_REPLY_TOKENS = 350;
const MAX_NOTES_TOKENS = 400;
/** Заметки обновляем, когда накопилось столько новых сообщений. */
const NOTES_EVERY = 16;
const SHOWN_HABITS = 3;

const FALLBACK_TEXT =
  'Сейчас не могу ответить своими словами, но ты не один на один с этим. Попробуй переждать десять минут: вода, другая комната, одно маленькое дело. Если есть кому написать, напиши.';

interface Profile extends Omit<SupportInput, 'hardHours'> {
  /** Что собеседник запомнил из разговоров. */
  notes: string;
}

const EMPTY_PROFILE: Profile = {
  problem: '',
  before: '',
  helped: '',
  plan: '',
  contact: '',
  notes: '',
};

/** Личное: анкета, отметки о тяге и разговор с моделью. */
@Injectable()
export class SupportService {
  private readonly logger = new Logger(SupportService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly today: TodayService,
  ) {}

  async getView(user: User): Promise<SupportView> {
    const { day } = localTime(user.timezone);
    const [support, moments, spent] = await Promise.all([
      this.load(user),
      this.loadMoments(user.id, addDays(day, -MOMENT_DAYS)),
      this.countSpent(user.id, day),
    ]);
    return {
      profile: support && {
        problem: support.profile.problem,
        before: support.profile.before,
        helped: support.profile.helped,
        plan: support.profile.plan,
        contact: support.profile.contact,
        hardHours: support.hardHours,
      },
      hasModel,
      ...countCalmDays(moments, support?.startedOn ?? day, day),
      hardHours: findHardHours(
        support?.hardHours ?? [],
        moments
          .filter(({ kind }) => kind !== 'CALM')
          .map(({ minute }) => minute),
      ),
      moments,
      spent,
    };
  }

  async load(user: User) {
    const support = await this.database.support.findUnique({
      where: { userId: user.id },
    });
    if (!support) return null;
    return {
      profile: { ...EMPTY_PROFILE, ...unseal<Profile>(support.profile) },
      hardHours: support.hardHours as number[],
      startedOn: localTime(user.timezone, support.startedAt).day,
    };
  }

  async save(
    user: User,
    { hardHours, ...words }: Partial<SupportInput>,
  ): Promise<void> {
    const previous = await this.load(user);
    const profile = seal({ ...EMPTY_PROFILE, ...previous?.profile, ...words });
    const hours = hardHours ?? previous?.hardHours ?? [];
    await this.database.support.upsert({
      where: { userId: user.id },
      create: { userId: user.id, profile, hardHours: hours },
      update: { profile, hardHours: hours },
    });
  }

  /** Стирает всё личное сразу. Счёт расходов остаётся: по нему работает предел. */
  async forget(user: User): Promise<void> {
    const mine = { where: { userId: user.id } };
    await this.database.$transaction([
      this.database.support.deleteMany(mine),
      this.database.supportMessage.deleteMany(mine),
      this.database.moment.deleteMany(mine),
      this.database.reminder.deleteMany({
        where: {
          userId: user.id,
          kind: { in: ['CHECK_IN', 'FOLLOW_UP', 'SUPPORT_WEEK'] },
        },
      }),
      this.database.telegram.updateMany({
        ...mine,
        data: { dialog: null, dialogAt: null },
      }),
    ]);
  }

  async addMoment(user: User, kind: MomentKind): Promise<string> {
    const { day, minute } = localTime(user.timezone);
    const { id } = await this.database.moment.create({
      data: { userId: user.id, kind, date: toDate(day), minute },
      select: { id: true },
    });
    return id;
  }

  /** Дописывает ответ о срыве: что было до, что помогло бы, какой следующий шаг. */
  async addAnswer(
    user: User,
    momentId: string,
    question: string,
    text: string,
  ): Promise<void> {
    const moment = await this.database.moment.findFirst({
      where: { id: momentId, userId: user.id },
    });
    if (!moment) return;
    const answers = moment.answers && unseal<object>(moment.answers);
    await this.database.moment.update({
      where: { id: momentId },
      data: { answers: seal({ ...answers, [question]: text }) },
    });
  }

  async loadMoments(userId: string, firstDay: Day) {
    const moments = await this.database.moment.findMany({
      where: { userId, date: { gte: toDate(firstDay) } },
      orderBy: [{ date: 'asc' }, { minute: 'asc' }],
    });
    return moments.map(({ date, minute, kind }) => ({
      date: toDay(date),
      minute,
      kind,
    }));
  }

  /** Отвечает на сообщение. Опасные слова до модели не доходят. */
  async talk(user: User, text: string): Promise<string> {
    if (looksDangerous(text)) return CRISIS_TEXT;
    const { day } = localTime(user.timezone);
    if (!hasModel || !(await this.canReply(user.id, day))) return FALLBACK_TEXT;

    const messages = await this.buildMessages(user, text);
    let reply: string;
    try {
      const answer = await complete(messages, MAX_REPLY_TOKENS);
      await this.addSpending(user.id, day, answer.cost, 1);
      reply = answer.text;
    } catch (error) {
      // Сам текст разговора в журнал не попадает.
      this.logger.warn(`Собеседник не ответил: ${(error as Error).message}`);
      return FALLBACK_TEXT;
    }
    if (reply.includes(DANGER_MARK)) return CRISIS_TEXT;

    const answer = clean(reply);
    await this.database.supportMessage.createMany({
      data: [
        { userId: user.id, isUser: true, text: seal(text) },
        { userId: user.id, isUser: false, text: seal(answer) },
      ],
    });
    void this.updateNotes(user, day);
    return answer;
  }

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async removeOldMessages(): Promise<void> {
    const limit = new Date(Date.now() - KEEP_MESSAGES_DAYS * 86_400_000);
    await this.database.supportMessage.deleteMany({
      where: { createdAt: { lt: limit } },
    });
  }

  private async buildMessages(
    user: User,
    text: string,
  ): Promise<ChatMessage[]> {
    const [support, recent, facts] = await Promise.all([
      this.load(user),
      this.database.supportMessage.findMany({
        where: { userId: user.id },
        orderBy: { id: 'desc' },
        take: HISTORY_MESSAGES,
      }),
      this.describeDay(user),
    ]);
    const history = recent.reverse().flatMap(({ isUser, text: sealed }) => {
      const content = unseal<string>(sealed);
      const role = isUser ? ('user' as const) : ('assistant' as const);
      return content ? [{ role, content }] : [];
    });
    return [
      { role: 'system', content: RULES },
      { role: 'system', content: describeProfile(support?.profile) },
      ...history,
      // Факты меняются каждый раз, поэтому стоят в конце и не портят кеш.
      { role: 'system', content: facts },
      { role: 'user', content: text },
    ];
  }

  private async describeDay(user: User): Promise<string> {
    const [today, view] = await Promise.all([
      this.today.getToday(user),
      this.getView(user),
    ]);
    const { minute } = localTime(user.timezone);
    const waiting = today.habits
      .filter((habit) => habit.isScheduledToday && habit.status === null)
      .slice(0, SHOWN_HABITS)
      .map((habit) => `${habit.title}: ${habit.minimumGoal}`);
    return [
      `Сейчас у человека ${Math.floor(minute / 60)}:${String(minute % 60).padStart(2, '0')}.`,
      `Без срыва ${view.calmDays} из ${view.countedDays} последних дней.`,
      view.hardHours.length > 0 &&
        `Труднее всего около ${view.hardHours.map((hour) => `${hour}:00`).join(' и ')}.`,
      waiting.length > 0 && `Маленькие дела на сегодня: ${waiting.join('; ')}.`,
    ]
      .filter(Boolean)
      .join(' ');
  }

  /** Переписка стирается, а главное из неё остаётся в коротких заметках. */
  private async updateNotes(user: User, day: Day): Promise<void> {
    try {
      const fresh = await this.database.supportMessage.findMany({
        where: { userId: user.id, isNoted: false },
        orderBy: { id: 'asc' },
      });
      const support = await this.load(user);
      if (!support || fresh.length < NOTES_EVERY) return;

      const talk = fresh
        .map(
          ({ isUser, text }) =>
            `${isUser ? 'Человек' : 'Ты'}: ${unseal<string>(text) ?? ''}`,
        )
        .join('\n');
      const { text, cost } = await complete(
        [
          { role: 'system', content: NOTES_RULES },
          {
            role: 'user',
            content: `Прежние заметки: ${support.profile.notes || 'нет'}\n\n${talk}`,
          },
        ],
        MAX_NOTES_TOKENS,
      );
      await this.addSpending(user.id, day, cost, 0);
      const notes = { ...support.profile, notes: clean(text).slice(0, 1500) };
      await this.database.$transaction([
        this.database.support.update({
          where: { userId: user.id },
          data: { profile: seal(notes) },
        }),
        this.database.supportMessage.updateMany({
          where: { id: { in: fresh.map(({ id }) => id) } },
          data: { isNoted: true },
        }),
      ]);
    } catch (error) {
      this.logger.warn(`Заметки не обновлены: ${(error as Error).message}`);
    }
  }

  private async canReply(userId: string, day: Day): Promise<boolean> {
    const [today, spent] = await Promise.all([
      this.database.aiUsage.findUnique({
        where: { userId_date: { userId, date: toDate(day) } },
      }),
      this.countSpent(userId, day),
    ]);
    return (
      (today?.replies ?? 0) < MAX_REPLIES && spent < config.AI_MONTHLY_LIMIT_USD
    );
  }

  private async countSpent(userId: string, day: Day): Promise<number> {
    const { _sum: sum } = await this.database.aiUsage.aggregate({
      where: { userId, date: { gte: toDate(`${day.slice(0, 7)}-01`) } },
      _sum: { cost: true },
    });
    return sum.cost ?? 0;
  }

  private async addSpending(
    userId: string,
    day: Day,
    cost: number,
    replies: number,
  ): Promise<void> {
    const key = { userId, date: toDate(day) };
    await this.database.aiUsage.upsert({
      where: { userId_date: key },
      create: { ...key, cost, replies },
      update: { cost: { increment: cost }, replies: { increment: replies } },
    });
  }
}

/** Срыв не обнуляет счёт: считаем спокойные дни, а не серию. */
export function countCalmDays(
  moments: { date: Day; kind: MomentKind }[],
  startedOn: Day,
  today: Day,
): { calmDays: number; countedDays: number } {
  const limit = addDays(today, 1 - STATS_DAYS);
  const firstDay = startedOn > limit ? startedOn : limit;
  const days = daysBetween(firstDay > today ? today : firstDay, today);
  const lapses = new Set(
    moments.filter(({ kind }) => kind === 'LAPSE').map(({ date }) => date),
  );
  return {
    calmDays: days.filter((day) => !lapses.has(day)).length,
    countedDays: days.length,
  };
}

function describeProfile(profile: Profile = EMPTY_PROFILE): string {
  const lines = {
    'С чем борется': profile.problem,
    'Что бывает перед этим': profile.before,
    'Что раньше помогало': profile.helped,
    'План «если, то»': profile.plan,
    'Кому можно написать': profile.contact,
    'Из прошлых разговоров': profile.notes,
  };
  const known = Object.entries(lines)
    .filter(([, text]) => text)
    .map(([name, text]) => `${name}: ${text}`);
  return known.length > 0
    ? `Что человек рассказал о себе:\n${known.join('\n')}`
    : 'Человек пока ничего о себе не рассказал. Не дави, спроси бережно.';
}

/** Убирает разметку, которую модель иногда добавляет вопреки просьбе. */
function clean(text: string): string {
  return text.replace(/[*_#`]+/g, '').trim();
}
