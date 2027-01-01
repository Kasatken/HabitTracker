import { mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import type {
  BotAnswer,
  BotReminder,
  SupportView,
  TodayView,
  WorkView,
} from '../src/contract.js';
import { createApp } from '../src/create-app.js';
import { DatabaseService } from '../src/database.service.js';

/** Коннекторы и личное: всё, что хранится зашифрованным или ходит наружу. */

const BOT = { 'x-bot-secret': 'secret-for-tests-only-0000000000000' };
const SUPPORT = {
  problem: 'Секретная беда',
  before: '',
  helped: '',
  plan: 'то сразу иду умываться',
  contact: 'Саша',
  hardHours: [23],
};

let app: NestFastifyApplication;
let userNumber = 0;
/** Ответы чужих сервисов: настоящая сеть в тестах не нужна. */
const outside = vi.fn<(url: string, body: string) => object | Response>();

beforeAll(async () => {
  app = await createApp();
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
});
afterAll(() => app.close());

beforeEach(() => {
  goTo('2026-03-02T09:00');
  outside.mockReset();
  vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
    const reply = outside(String(url), (init?.body ?? '') as string);
    return reply instanceof Response ? reply : Response.json(reply);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function goTo(moscowTime: string) {
  vi.useFakeTimers({
    toFake: ['Date'],
    now: new Date(`${moscowTime}:00+03:00`),
  });
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

function createUser() {
  userNumber += 1;
  const login = `personal${userNumber}@example.com`;
  const chatId = String(9000 + userNumber);
  const send = (method: Method, path: string, body?: object, headers = {}) =>
    app.inject({
      method,
      url: `/api${path}`,
      headers: {
        host: 'tracker.test',
        origin: 'https://tracker.test',
        'tailscale-user-login': login,
        'x-timezone': 'Europe/Moscow',
        ...headers,
      },
      payload: body,
    });
  const ask = async <T>(method: Method, path: string, body?: object) =>
    (await send(method, path, body)).json<T>();

  return {
    send,
    ask,
    today: () => ask<TodayView>('GET', '/today'),
    say: (text: string) => ask<BotAnswer>('POST', '/support/say', { text }),
    async addCounter(metric: string): Promise<string> {
      const { id } = await ask<{ id: string }>('POST', '/habits', {
        title: 'Код',
        icon: 'code',
        color: 'blue',
        fullGoal: '5 коммитов',
        minimumGoal: '1 коммит',
        step: 1,
        metric,
        weekdays: [1, 2, 3, 4, 5, 6, 7],
      });
      return id;
    },
    async linkChat() {
      await poll();
      const { url } = await ask<{ url: string }>('POST', '/telegram/link');
      await app.inject({
        method: 'POST',
        url: '/api/bot/link',
        headers: BOT,
        payload: { code: new URL(url).searchParams.get('start'), chatId },
      });
    },
    reminders: async () =>
      (await poll()).filter((reminder) => reminder.chatId === chatId),
  };
}

async function poll(): Promise<BotReminder[]> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/bot/reminders',
    headers: BOT,
    payload: { botName: 'test_bot' },
  });
  return response.json();
}

describe('коннекторы', () => {
  const solved = (count: number) => ({
    status: 'OK',
    result: Array.from({ length: count }, (_, index) => ({
      verdict: 'OK',
      creationTimeSeconds: Date.now() / 1000,
      problem: { contestId: 1, index: String(index), name: `№${index}` },
    })),
  });

  it('заполняют счётчик и никогда его не уменьшают', async () => {
    const user = createUser();
    const id = await user.addCounter('codeforces.solved');
    outside.mockImplementation(() => solved(2));
    await user.send('PUT', '/work/connectors/codeforces', { handle: 'me' });
    expect((await user.today()).habits[0]).toMatchObject({
      amount: 2,
      status: 'MINIMUM',
    });

    await user.send('PUT', `/habits/${id}/entries/2026-03-02/amount`, {
      amount: 4,
    });
    goTo('2026-03-02T09:10');
    outside.mockImplementation(() => solved(3));
    await user.send('POST', '/work/sync');
    expect((await user.today()).habits[0]?.amount).toBe(4);

    goTo('2026-03-02T09:20');
    outside.mockImplementation(() => solved(5));
    await user.send('POST', '/work/sync');
    expect((await user.today()).habits[0]).toMatchObject({
      amount: 5,
      status: 'FULL',
    });
    const work = await user.ask<WorkView>('GET', '/work?days=14');
    expect(work.today[0]).toMatchObject({
      metric: 'codeforces.solved',
      value: 5,
    });
    expect(work.days.at(-1)?.values).toEqual({ 'codeforces.solved': 5 });
  });

  it('не сохраняют неверный токен, а верный хранят зашифрованным', async () => {
    const user = createUser();
    const connect = () =>
      user.send('PUT', '/work/connectors/todoist', { token: 'мой-токен' });

    outside.mockImplementation(() => new Response('', { status: 401 }));
    const refused = await connect();
    expect(refused.statusCode).toBe(400);
    expect(refused.json().message).toContain('не принял токен');

    outside.mockImplementation(() => ({ results: [], next_cursor: null }));
    expect((await connect()).statusCode).toBe(204);
    const { secret } = await app
      .get(DatabaseService)
      .connection.findFirstOrThrow({ orderBy: { syncedAt: 'desc' } });
    expect(Buffer.from(secret, 'base64').toString()).not.toContain('токен');
  });

  it('показывают сбой сервиса и помнят прежние числа', async () => {
    const user = createUser();
    outside.mockImplementation(() => solved(2));
    await user.send('PUT', '/work/connectors/codeforces', { handle: 'me' });
    goTo('2026-03-02T10:00');
    outside.mockImplementation(() => new Response('', { status: 500 }));
    await user.send('POST', '/work/sync');

    const work = await user.ask<WorkView>('GET', '/work?days=14');
    const codeforces = work.connectors.find(
      ({ source }) => source === 'codeforces',
    );
    expect(codeforces?.error).toContain('Codeforces не отвечает');
    expect(work.today[0]?.value).toBe(2);

    await user.send('DELETE', '/work/connectors/codeforces');
    expect(
      (await user.ask<WorkView>('GET', '/work?days=14')).today,
    ).toHaveLength(0);
  });

  it('принимают числа с телефона, но не с чужой страницы', async () => {
    const user = createUser();
    const send = (headers: object) =>
      user.send(
        'POST',
        '/work/phone',
        { steps: '8123.4', sleep: 430 },
        headers,
      );

    const stranger = await send({ origin: 'https://evil.example' });
    expect(stranger.statusCode).toBe(403);
    const phone = await send({ origin: '', 'x-tracker-client': 'phone' });
    expect(phone.statusCode).toBe(204);
    const { today } = await user.ask<WorkView>('GET', '/work?days=14');
    expect(today.map(({ metric, value }) => [metric, value])).toEqual([
      ['phone.sleep', 430],
      ['phone.steps', 8123],
    ]);
  });

  it('пишут день в Obsidian без личного', async () => {
    const vault = process.env.OBSIDIAN_DIR!;
    await mkdir(vault, { recursive: true });
    const user = createUser();
    await user.addCounter('github.commits');
    await user.send('PUT', '/support', SUPPORT);
    await user.send('PUT', '/notes/2026-03-02', {
      mood: 4,
      text: '',
      liked: 'Прогулка',
    });
    await user.send('PUT', '/work/connectors/obsidian', { folder: 'Дни' });

    const note = await readFile(join(vault, 'Дни', '2026-03-02.md'), 'utf8');
    expect(note).toContain('**0 из 1**, очки: 0, настроение: хорошо');
    expect(note).toContain('**Понравилось:** Прогулка');
    expect(note).not.toContain('Секретная');
    await rm(vault, { recursive: true });
  });
});

describe('собеседник', () => {
  const answer = (content: string, cost = 0.0004) => ({
    choices: [{ message: { content } }],
    usage: { cost },
  });

  it('до знакомства отправляет слова в дневник', async () => {
    expect(await createUser().say('Хороший день')).toMatchObject({
      isForDiary: true,
    });
    expect(outside).not.toHaveBeenCalled();
  });

  it('помнит разговор, но хранит его зашифрованным', async () => {
    const user = createUser();
    await user.send('PUT', '/support', SUPPORT);
    outside.mockImplementation(() => answer('**Слышу тебя.** Что рядом?'));

    expect((await user.say('Тянет')).text).toBe('Слышу тебя. Что рядом?');
    await user.say('Телефон');
    const second = JSON.parse(outside.mock.calls[1]![1]);
    expect(second).toMatchObject({
      reasoning: { effort: 'none' },
      provider: { data_collection: 'deny', zdr: true },
    });
    const words = JSON.stringify(second.messages);
    expect(words).toContain('Секретная беда');
    expect(words).toContain('Тянет');

    const database = app.get(DatabaseService);
    const [messages, profiles] = await Promise.all([
      database.supportMessage.findMany(),
      database.support.findMany(),
    ]);
    const stored = [...messages.map(({ text }) => text), profiles[0]!.profile]
      .map((text) => Buffer.from(text, 'base64').toString())
      .join();
    expect(stored).not.toMatch(/Тянет|Секретная/);
  });

  it('на опасные слова отвечает номером помощи, не спрашивая модель', async () => {
    const user = createUser();
    const { text } = await user.say('Не хочу больше жить');
    expect(text).toContain('112');
    expect(outside).not.toHaveBeenCalled();

    await user.send('PUT', '/support', SUPPORT);
    outside.mockImplementation(() => answer('[ОПАСНО]'));
    expect((await user.say('Всё. Прощай.')).text).toContain('112');
  });

  it('если защищённый вариант занят, берёт обычный и не тратит лишнего', async () => {
    const user = createUser();
    await user.send('PUT', '/support', SUPPORT);
    outside.mockImplementation((_, body) =>
      body.includes(':tee')
        ? new Response('', { status: 503 })
        : answer('Я рядом', 2),
    );
    expect((await user.say('Привет')).text).toBe('Я рядом');
    expect(outside).toHaveBeenCalledTimes(2);

    // Два доллара — больше месячного предела, дальше заготовленные слова.
    expect((await user.say('Ещё')).text).toContain('переждать десять минут');
    expect(outside).toHaveBeenCalledTimes(2);
    goTo('2026-04-01T09:00');
    expect((await user.say('Новый месяц')).text).toBe('Я рядом');
  });

  it('знакомится по вопросам и даёт пропустить любой', async () => {
    const user = createUser();
    await user.linkChat();
    const start = { dialog: 'intro' };
    const first = await user.ask<BotAnswer>('POST', '/support/dialog', start);
    expect(first).toMatchObject({ buttons: 'SKIP' });

    expect((await user.say('Беда')).buttons).toBe('HOURS');
    await user.say('после 22 и в 1');
    for (let step = 0; step < 3; step += 1)
      await user.send('POST', '/support/skip');
    const end = await user.say('Саша');
    expect(end.text).toContain('Спасибо за доверие');

    const { profile } = await user.ask<SupportView>('GET', '/support');
    expect(profile).toMatchObject({
      problem: 'Беда',
      hardHours: [22, 1],
      contact: 'Саша',
      plan: '',
    });
  });

  it('пишет до трудного часа и возвращается через десять минут', async () => {
    const user = createUser();
    await user.linkChat();
    await user.send('PUT', '/support', SUPPORT);
    const kinds = async () => (await user.reminders()).map(({ kind }) => kind);

    goTo('2026-03-02T22:10');
    expect(await kinds()).not.toContain('CHECK_IN');
    goTo('2026-03-02T22:31');
    expect(await kinds()).toEqual(['CHECK_IN']);

    const urge = await user.ask<BotAnswer>('POST', '/support/moments', {
      kind: 'URGE',
    });
    expect(urge.text).toContain('иду умываться');
    expect(urge.text).toContain('Саша');
    goTo('2026-03-02T22:40');
    expect(await kinds()).toEqual([]);
    goTo('2026-03-02T22:42');
    expect(await kinds()).toEqual(['FOLLOW_UP']);
  });

  it('после срыва спрашивает, что было до, и ничего не обнуляет', async () => {
    const user = createUser();
    await user.linkChat();
    await user.send('PUT', '/support', SUPPORT);
    goTo('2026-03-11T21:00');

    const lapse = await user.ask<BotAnswer>('POST', '/support/moments', {
      kind: 'LAPSE',
    });
    expect(lapse.text).toContain('9 из 10');
    expect(lapse.text).toContain('за час до этого');
    await user.say('Был один дома');
    await user.say('Позвонить другу');
    expect((await user.say('Лечь спать')).text).toContain('сведения');
    expect(outside).not.toHaveBeenCalled();
  });

  it('считает дни по местному времени, а не по мировому', async () => {
    goTo('2026-03-02T01:30');
    const user = createUser();
    await user.send('PUT', '/support', SUPPORT);
    await user.send('POST', '/support/moments', { kind: 'URGE' });
    expect(await user.ask<SupportView>('GET', '/support')).toMatchObject({
      calmDays: 1,
      countedDays: 1,
    });
  });

  it('стирает всё личное по первой просьбе', async () => {
    const user = createUser();
    await user.send('PUT', '/support', SUPPORT);
    await user.send('POST', '/support/moments', { kind: 'LAPSE' });
    await user.send('DELETE', '/support');

    expect(await user.ask<SupportView>('GET', '/support')).toMatchObject({
      profile: null,
      moments: [],
    });
  });

  it('вечером задаёт три вопроса дневника', async () => {
    const user = createUser();
    await user.linkChat();
    goTo('2026-03-02T21:05');
    expect((await user.reminders()).map(({ kind }) => kind)).toEqual(['DIARY']);

    await user.send('PUT', '/notes/2026-03-02', { mood: 5, text: '' });
    await user.ask('POST', '/support/dialog', { dialog: 'diary' });
    await user.say('Прогулка');
    await user.send('POST', '/support/skip');
    await user.say('Лечь раньше');
    expect((await user.today()).note).toEqual({
      mood: 5,
      text: '',
      liked: 'Прогулка',
      disliked: '',
      tomorrow: 'Лечь раньше',
    });
  });
});
