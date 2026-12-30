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
  BehaviorView,
  HabitDetails,
  HabitInput,
  InsightsView,
  TodayView,
  WeekRecap,
} from '../src/contract.js';
import { createApp } from '../src/create-app.js';
import { DatabaseService } from '../src/database.service.js';

const APP_URL = 'https://tracker.test';
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];

let app: NestFastifyApplication;
let userNumber = 0;

beforeAll(async () => {
  app = await createApp();
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
});

afterAll(() => app.close());

beforeEach(() => goTo('2026-03-02T09:00'));
afterEach(() => vi.useRealTimers());

/** Переводит часы на московское время. 2 марта 2026 — понедельник. */
function goTo(moscowTime: string) {
  vi.useFakeTimers({
    toFake: ['Date'],
    now: new Date(`${moscowTime}:00+03:00`),
  });
}

function createHabitInput(changes: Partial<HabitInput> = {}): HabitInput {
  return {
    title: 'Математика',
    icon: 'math',
    color: 'orange',
    fullGoal: '45 минут',
    minimumGoal: '10 минут',
    weekdays: EVERY_DAY,
    ...changes,
  };
}

function createUser() {
  userNumber += 1;
  const login = `user${userNumber}@example.com`;

  async function send(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    body?: object,
  ) {
    return app.inject({
      method,
      url: `/api${path}`,
      headers: {
        host: 'tracker.test',
        origin: APP_URL,
        'tailscale-user-login': login,
        'x-timezone': 'Europe/Moscow',
      },
      payload: body,
    });
  }

  return {
    send,
    async addHabit(changes: Partial<HabitInput> = {}): Promise<string> {
      const response = await send('POST', '/habits', createHabitInput(changes));
      return response.json<{ id: string }>().id;
    },
    async complete(id: string, date: string, level = 'FULL') {
      return send('PUT', `/habits/${id}/entries/${date}`, { level });
    },
    async today(): Promise<TodayView> {
      return (await send('GET', '/today')).json();
    },
  };
}

/** Закрывает привычку пять дней подряд и возвращается на шестой день. */
async function earnToken(user: ReturnType<typeof createUser>, id: string) {
  for (const day of ['02', '03', '04', '05', '06']) {
    goTo(`2026-03-${day}T09:00`);
    await user.complete(id, `2026-03-${day}`);
  }
  goTo('2026-03-07T09:00');
}

describe('защита', () => {
  const headers = {
    host: 'tracker.test',
    origin: APP_URL,
    'tailscale-user-login': 'guard@example.com',
  };

  it('не пускает без входа через Tailscale', async () => {
    const response = await app.inject({
      url: '/api/today',
      headers: { host: 'tracker.test' },
    });
    expect(response.statusCode).toBe(401);
  });

  it('не путает похожие логины', async () => {
    const send = (login: string, method: 'GET' | 'POST', url: string) =>
      app.inject({
        method,
        url,
        headers: { ...headers, 'tailscale-user-login': login },
        payload: method === 'POST' ? createHabitInput() : undefined,
      });
    await send('jose@example.com', 'POST', '/api/habits');

    const similar = await send('jos\u00e9@example.com', 'GET', '/api/today');
    expect(similar.json<TodayView>().habits).toHaveLength(0);
  });

  it('не отвечает на чужом адресе', async () => {
    const response = await app.inject({
      url: '/api/today',
      headers: { ...headers, host: 'evil.example' },
    });
    expect(response.statusCode).toBe(403);
  });

  it('не принимает изменения с чужого сайта', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: '/api/freezes/2026-03-02',
      headers: { ...headers, origin: 'https://evil.example' },
      payload: { reason: 'SICK' },
    });
    expect(response.statusCode).toBe(403);
  });

  it('скрывает чужие привычки', async () => {
    const habitId = await createUser().addHabit();
    const stranger = createUser();

    const responses = await Promise.all([
      stranger.send('GET', `/habits/${habitId}`),
      stranger.send('PUT', `/habits/${habitId}/archive`),
      stranger.complete(habitId, '2026-03-02'),
      stranger.send('DELETE', `/habits/${habitId}/entries/2026-03-02`),
    ]);

    expect(responses.map((response) => response.statusCode)).toEqual([
      404, 404, 404, 404,
    ]);
  });

  it('отклоняет неверные данные', async () => {
    const user = createUser();
    const response = await user.send('POST', '/habits', { title: '' });
    expect(response.statusCode).toBe(400);
  });
});

describe('отметки', () => {
  it('даёт за минимум половину очков, но закрывает день', async () => {
    const user = createUser();
    const math = await user.addHabit();
    const reading = await user.addHabit({ title: 'Чтение' });

    await user.complete(math, '2026-03-02', 'FULL');
    await user.complete(reading, '2026-03-02', 'MINIMUM');

    const today = await user.today();
    expect(today.points).toEqual({ earned: 15, possible: 20 });
    expect(today.habits.map((habit) => habit.consistency)).toEqual([100, 100]);
    expect(today.habits[0]?.completedMinute).toBe(9 * 60);
  });

  it('повторная отметка меняет уровень, а не создаёт вторую запись', async () => {
    const user = createUser();
    const id = await user.addHabit();

    await Promise.all([
      user.complete(id, '2026-03-02', 'MINIMUM'),
      user.complete(id, '2026-03-02', 'MINIMUM'),
    ]);
    await user.complete(id, '2026-03-02', 'FULL');

    const today = await user.today();
    expect(today.habits[0]?.history).toEqual([
      { date: '2026-03-02', status: 'FULL' },
    ]);
  });

  it('снимает отметку', async () => {
    const user = createUser();
    const id = await user.addHabit();
    await user.complete(id, '2026-03-02');
    await user.send('DELETE', `/habits/${id}/entries/2026-03-02`);

    expect((await user.today()).habits[0]?.status).toBeNull();
  });

  it('даёт отметить вчерашний день, но не позавчерашний', async () => {
    const user = createUser();
    const id = await user.addHabit();
    goTo('2026-03-04T09:00');

    const yesterday = await user.complete(id, '2026-03-03');
    const earlier = await user.complete(id, '2026-03-02');

    expect(yesterday.statusCode).toBe(204);
    expect(earlier.statusCode).toBe(409);
  });

  it('считает день по часовому поясу пользователя', async () => {
    const user = createUser();
    await user.addHabit();
    goTo('2026-03-03T00:30');
    expect((await user.today()).date).toBe('2026-03-03');
  });
});

describe('итоги дня', () => {
  it('догоняет все дни, пока сервер был выключен', async () => {
    const user = createUser();
    const id = await user.addHabit();
    await user.complete(id, '2026-03-02');
    goTo('2026-03-06T09:00');

    const [habit] = (await user.today()).habits;

    expect(habit?.history.map((day) => day.status)).toEqual([
      'FULL',
      'MISSED',
      'MISSED',
      'MISSED',
    ]);
    expect(habit?.consistency).toBe(25);
  });

  it('спрашивает только о вчерашних пропусках', async () => {
    const user = createUser();
    await user.addHabit();
    await user.addHabit();
    goTo('2026-03-05T09:00');

    const { missedDays } = await user.today();

    expect(missedDays.map((miss) => miss.date)).toEqual([
      '2026-03-04',
      '2026-03-04',
    ]);
  });

  it('спрашивает причину пропуска один раз', async () => {
    const user = createUser();
    const id = await user.addHabit();
    goTo('2026-03-03T09:00');
    expect((await user.today()).missedDays).toHaveLength(1);

    await user.send('PUT', `/habits/${id}/entries/2026-03-02/reason`, {
      reason: 'SLEEP',
    });

    expect((await user.today()).missedDays).toHaveLength(0);
    const insights = (
      await user.send('GET', '/insights?days=14')
    ).json<InsightsView>();
    expect(insights.missReasons).toEqual([{ reason: 'SLEEP', count: 1 }]);
  });

  it('переносит привычку на свободный день и не считает пропуском', async () => {
    const user = createUser();
    const id = await user.addHabit({ weekdays: [1, 3] });
    expect((await user.today()).habits[0]?.canMoveTo).toBe('2026-03-03');

    await user.send('PUT', `/habits/${id}/entries/2026-03-02/move`);
    goTo('2026-03-03T09:00');

    const [habit] = (await user.today()).habits;
    expect(habit?.isScheduledToday).toBe(true);
    expect(habit?.canMoveTo).toBeNull();
    expect(habit?.consistency).toBeNull();
  });
});

it('архив хранит привычку и отдаёт её обратно', async () => {
  const user = createUser();
  const id = await user.addHabit();

  await user.send('PUT', `/habits/${id}/archive`);
  const archived = await user.today();
  expect(archived.habits).toHaveLength(0);
  expect(archived.archivedHabits).toMatchObject([{ id, title: 'Математика' }]);

  await user.send('DELETE', `/habits/${id}/archive`);
  expect((await user.today()).habits).toHaveLength(1);
});

it('время из базы не сдвигается на часовой пояс сервера', async () => {
  vi.useRealTimers();
  const user = createUser();
  expect((await user.today()).dayNumber).toBe(1);

  const { createdAt } = await app
    .get(DatabaseService)
    .user.findFirstOrThrow({ orderBy: { createdAt: 'desc' } });
  expect(Math.abs(Date.now() - createdAt.getTime())).toBeLessThan(60_000);
});

it('одновременные первые запросы создают одного пользователя', async () => {
  const user = createUser();
  const responses = await Promise.all(
    ['/today', '/behavior', '/insights/week', '/today'].map((path) =>
      user.send('GET', path),
    ),
  );
  expect(responses.map((response) => response.statusCode)).toEqual([
    200, 200, 200, 200,
  ]);
});

it('все экраны видят итоги вчерашнего дня с первого запроса', async () => {
  const user = createUser();
  await user.addHabit();
  goTo('2026-03-03T09:00');

  const [insights, behavior] = await Promise.all([
    user.send('GET', '/insights?days=14'),
    user.send('GET', '/behavior'),
  ]);

  expect(insights.json<InsightsView>().consistency).toBe(0);
  expect(behavior.json<BehaviorView>().samples.collected).toBe(1);
});

describe('банк заморозок', () => {
  it('даёт жетон за пять закрытых дней подряд', async () => {
    const user = createUser();
    const id = await user.addHabit();
    expect((await user.today()).freezes).toMatchObject({
      tokens: 0,
      daysToNextToken: 5,
    });

    await earnToken(user, id);

    expect((await user.today()).freezes.tokens).toBe(1);
  });

  it('пауза сохраняет индекс и возвращается при отмене', async () => {
    const user = createUser();
    const id = await user.addHabit();
    await earnToken(user, id);

    await user.send('PUT', '/freezes/2026-03-07', { reason: 'SICK' });
    expect((await user.today()).freezes.tokens).toBe(0);
    await user.send('DELETE', '/freezes/2026-03-07');
    expect((await user.today()).freezes.tokens).toBe(1);

    await user.send('PUT', '/freezes/2026-03-07', { reason: 'TRAVEL' });
    goTo('2026-03-08T09:00');
    const [habit] = (await user.today()).habits;
    expect(habit?.history.at(-1)?.status).toBe('FROZEN');
    expect(habit?.consistency).toBe(100);
  });

  it('не даёт потратить один жетон дважды', async () => {
    const user = createUser();
    const id = await user.addHabit();
    await earnToken(user, id);

    const responses = await Promise.all(
      ['07', '08', '09'].map((day) =>
        user.send('PUT', `/freezes/2026-03-${day}`, { reason: 'SICK' }),
      ),
    );

    const accepted = responses.filter(
      (response) => response.statusCode === 204,
    );
    expect(accepted).toHaveLength(1);
  });
});

describe('аналитика', () => {
  it('новичку честно говорит, что данных пока нет', async () => {
    const user = createUser();
    await user.addHabit();

    const behavior = (await user.send('GET', '/behavior')).json<BehaviorView>();
    const week = (await user.send('GET', '/insights/week')).json();

    expect(behavior).toMatchObject({
      samples: { collected: 0 },
      forecast: null,
      patterns: [],
    });
    expect(week).toEqual({ recap: null });
  });

  it('находит связь привычек и прогнозирует срыв', async () => {
    const user = createUser();
    const sport = await user.addHabit({ title: 'Спорт' });
    const reading = await user.addHabit({ title: 'Чтение' });

    // По вторникам и четвергам не делаем ничего, в остальные дни — всё.
    // Со 2 марта по 13 апреля включительно.
    for (let day = 0; day < 43; day += 1) {
      const date = new Date(Date.UTC(2026, 2, 2 + day))
        .toISOString()
        .slice(0, 10);
      goTo(`${date}T09:00`);
      const isWeak = [2, 4].includes(new Date(date).getUTCDay());
      if (!isWeak) {
        await user.complete(sport, date);
        await user.complete(reading, date);
      }
    }

    // 14 апреля — вторник.
    goTo('2026-04-14T09:00');
    const tuesday = await user.today();
    expect(tuesday.habits[0]?.risk).toBeGreaterThan(60);

    const behavior = (await user.send('GET', '/behavior')).json<BehaviorView>();
    expect(behavior.forecast).toHaveLength(7);
    expect(behavior.map.edges).toEqual([
      { from: sport, to: reading, rateIfDone: 100, rateIfSkipped: 0 },
    ]);
    expect(behavior.patterns.map((pattern) => pattern.kind)).toContain(
      'WEAK_WEEKDAY',
    );

    const { recap } = (await user.send('GET', '/insights/week')).json<{
      recap: WeekRecap;
    }>();
    expect(recap).toMatchObject({
      firstDay: '2026-04-06',
      lastDay: '2026-04-12',
      consistency: 71,
      previousConsistency: 71,
      closedFull: 10,
    });

    const details = (
      await user.send('GET', `/habits/${sport}`)
    ).json<HabitDetails>();
    expect(details.weekdays[1]).toEqual({ weekday: 2, closeRate: 0 });
  });
});
