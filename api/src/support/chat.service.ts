import { Injectable } from '@nestjs/common';
import { addDays, localTime, toDate } from '../calendar.js';
import type {
  BotAnswer,
  MomentKind,
  StartDialogInput,
  SupportInput,
} from '../contract.js';
import { DatabaseService } from '../database.service.js';
import type { User } from '../generated/prisma/client.js';
import { CRISIS_TEXT, looksDangerous } from './crisis.js';
import { countCalmDays, SupportService } from './support.service.js';

/** Брошенный разговор через это время забывается, и текст снова обычный. */
const DIALOG_LIFE_MS = 30 * 60_000;
const FOLLOW_UP_MS = 10 * 60_000;
const STATS_DAYS = 30;

interface Question {
  key: string;
  text: string;
  buttons?: BotAnswer['buttons'];
}

/** Каждый разговор — несколько вопросов подряд, любой можно пропустить. */
const DIALOGS = {
  intro: {
    questions: [
      {
        key: 'problem',
        text: 'С чем тебе хочется справиться? Пиши как удобно, хоть одним словом. Ответы хранятся зашифрованными, командой /forget всё стирается.',
      },
      {
        key: 'hardHours',
        text: 'В какие часы обычно труднее всего? Нажми или напиши числа, например «22 и 1».',
        buttons: 'HOURS',
      },
      {
        key: 'before',
        text: 'Что чаще всего бывает за час до этого? Место, настроение, усталость, телефон в руках.',
      },
      {
        key: 'helped',
        text: 'Что из прошлых попыток помогало, хотя бы ненадолго?',
      },
      {
        key: 'plan',
        text: 'Давай заготовим план. Продолжи: «Если потянет, то я сразу…»',
      },
      {
        key: 'contact',
        text: 'Кому можно написать в трудную минуту? Имя или номер. Если некому, пропусти.',
      },
    ],
    end: 'Спасибо за доверие. Я напишу «Как ты?» незадолго до трудного часа. А когда потянет, жми «Тянет» или просто пиши сюда.',
  },
  diary: {
    questions: [
      { key: 'liked', text: 'Что сегодня понравилось?' },
      { key: 'disliked', text: 'А что не понравилось?' },
      { key: 'tomorrow', text: 'Что завтра хочется сделать иначе?' },
    ],
    end: 'Записал. Отдыхай.',
  },
  lapse: {
    questions: [
      {
        key: 'before',
        text: 'Если есть силы, три коротких вопроса. Что было за час до этого?',
      },
      { key: 'help', text: 'Что могло бы помочь в тот момент?' },
      {
        key: 'next',
        text: 'Какой самый маленький шаг сделаешь сейчас? Подойдёт и «умыться и лечь спать».',
      },
    ],
    end: 'Спасибо. Это уже не провал, а сведения, и они пригодятся в следующий раз.',
  },
} satisfies Record<string, { questions: Question[]; end: string }>;

type DialogName = keyof typeof DIALOGS;

/** Ведёт разговор: вопросы по порядку, помощь при тяге, свободная беседа. */
@Injectable()
export class ChatService {
  constructor(
    private readonly database: DatabaseService,
    private readonly support: SupportService,
  ) {}

  async start(user: User, { dialog }: StartDialogInput): Promise<BotAnswer> {
    return this.ask(user, dialog, 0);
  }

  async say(user: User, text: string): Promise<BotAnswer> {
    const current = await this.findDialog(user.id);
    if (current) {
      // Опасное могут написать и в ответ на обычный вопрос.
      if (looksDangerous(text)) {
        await this.remember(user.id, null);
        return reply(CRISIS_TEXT);
      }
      await this.saveAnswer(user, current, text);
      return this.ask(user, current.name, current.step + 1, current.target);
    }

    const isSetUp = (await this.support.load(user)) !== null;
    if (!isSetUp && !looksDangerous(text)) {
      return { text: null, buttons: 'NONE', isForDiary: true };
    }
    return reply(await this.support.talk(user, text));
  }

  async skip(user: User): Promise<BotAnswer> {
    const current = await this.findDialog(user.id);
    if (!current) return reply('Хорошо.');
    return this.ask(user, current.name, current.step + 1, current.target);
  }

  async addMoment(user: User, kind: MomentKind): Promise<BotAnswer> {
    const momentId = await this.support.addMoment(user, kind);
    if (kind === 'CALM') {
      await this.cancelFollowUps(user.id);
      return reply('Рад это слышать. Ещё один спокойный час в твою пользу.');
    }
    if (kind === 'URGE') {
      await this.scheduleFollowUp(user);
      return { ...reply(await this.describeUrge(user)), buttons: 'URGE' };
    }

    await this.cancelFollowUps(user.id);
    const question = await this.ask(user, 'lapse', 0, momentId);
    return {
      ...question,
      text: `${await this.describeLapse(user)}\n\n${question.text}`,
    };
  }

  /** Помощь без модели: она нужна сразу и не должна зависеть от денег и сети. */
  private async describeUrge(user: User): Promise<string> {
    const profile = (await this.support.load(user))?.profile;
    return [
      'Хорошо, что ты здесь до, а не после. Тяга похожа на волну: она поднимается и спадает, даже если ничего с ней не делать. Давай просто переждём десять минут.',
      profile?.plan && `Твой план: ${profile.plan}`,
      '1. Встань и выйди в другую комнату.\n2. Вдох на 4 счёта, выдох на 6. И так десять раз.\n3. Холодная вода: умойся или выпей стакан.\n4. Займи руки самым маленьким делом.',
      profile?.contact && `Можно написать: ${profile.contact}`,
      'Через десять минут спрошу, как ты.',
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  private async describeLapse(user: User): Promise<string> {
    const { day } = localTime(user.timezone);
    const moments = await this.support.loadMoments(
      user.id,
      addDays(day, -STATS_DAYS),
    );
    const support = await this.support.load(user);
    const { calmDays, countedDays } = countCalmDays(
      moments,
      support?.startedOn ?? day,
      day,
    );
    const score =
      calmDays > 0
        ? ` Спокойных дней за последнее время: ${calmDays} из ${countedDays}, и они никуда не делись.`
        : '';
    return `Спасибо за честность, это непросто. Один срыв не отменяет всего, что уже получилось.${score}`;
  }

  private async ask(
    user: User,
    name: DialogName,
    step: number,
    target = '',
  ): Promise<BotAnswer> {
    const { questions, end } = DIALOGS[name];
    const question: Question | undefined = questions[step];
    if (!question) {
      await this.remember(user.id, null);
      return reply(end);
    }
    await this.remember(user.id, `${name}:${step}:${target}`);
    return { ...reply(question.text), buttons: question.buttons ?? 'SKIP' };
  }

  private async saveAnswer(
    user: User,
    { name, step, target }: CurrentDialog,
    text: string,
  ): Promise<void> {
    const { key } = DIALOGS[name].questions[step]!;
    const words = text.slice(0, 1000);
    if (name === 'lapse') {
      await this.support.addAnswer(user, target, key, words);
    } else if (name === 'diary') {
      const date = toDate(localTime(user.timezone).day);
      await this.database.dayNote.updateMany({
        where: { userId: user.id, date },
        data: { [key]: words },
      });
    } else {
      const answer: Partial<SupportInput> =
        key === 'hardHours' ? { hardHours: readHours(text) } : { [key]: words };
      await this.support.save(user, answer);
    }
  }

  private async scheduleFollowUp(user: User): Promise<void> {
    await this.cancelFollowUps(user.id);
    const dueAt = new Date(Date.now() + FOLLOW_UP_MS);
    await this.database.reminder.create({
      data: {
        userId: user.id,
        date: toDate(localTime(user.timezone, dueAt).day),
        kind: 'FOLLOW_UP',
        dueAt,
      },
    });
  }

  private async cancelFollowUps(userId: string): Promise<void> {
    await this.database.reminder.deleteMany({
      where: { userId, kind: 'FOLLOW_UP', sentAt: null },
    });
  }

  private async findDialog(userId: string): Promise<CurrentDialog | null> {
    const link = await this.database.telegram.findUnique({
      where: { userId },
    });
    const isFresh =
      link?.dialogAt && Date.now() - link.dialogAt.getTime() < DIALOG_LIFE_MS;
    if (!link?.dialog || !isFresh) return null;
    const [name = '', step = '', target = ''] = link.dialog.split(':');
    return { name: name as DialogName, step: Number(step), target };
  }

  private async remember(userId: string, dialog: string | null) {
    await this.database.telegram.updateMany({
      where: { userId },
      data: { dialog, dialogAt: dialog && new Date() },
    });
  }
}

interface CurrentDialog {
  name: DialogName;
  step: number;
  /** О каком срыве речь. */
  target: string;
}

function reply(text: string): BotAnswer {
  return { text, buttons: 'NONE', isForDiary: false };
}

/** «после 22 и в 1:30» → [22, 1]. */
export function readHours(text: string): number[] {
  const hours = [...text.matchAll(/(?<![\d:])(\d{1,2})(?::\d{2})?(?!\d)/g)]
    .map(([, hour]) => Number(hour) % 24)
    .filter((hour) => hour >= 0);
  return [...new Set(hours)].slice(0, 4);
}
