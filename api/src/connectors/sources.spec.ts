import { afterEach, describe, expect, it, vi } from 'vitest';
import { boundsOf } from '../calendar.js';
import { type DayRange, SourceError } from './source.js';
import { fetchCodeforces } from './sources/codeforces.js';
import { fetchGithub } from './sources/github.js';
import { fetchGitlab } from './sources/gitlab.js';
import { fetchTodoist } from './sources/todoist.js';
import { fetchToggl } from './sources/toggl.js';
import { fetchWakatime } from './sources/wakatime.js';

const range: DayRange = {
  day: '2026-03-02',
  timezone: 'Europe/Moscow',
  ...boundsOf('2026-03-02', 'Europe/Moscow'),
};
const INSIDE = '2026-03-02T10:00:00Z';
const YESTERDAY = '2026-03-01T10:00:00Z';

/** Отвечает заготовками по очереди и запоминает запросы. */
function answer(...replies: (object | Response)[]) {
  const mock = vi.fn(async (_url: string | URL, _init?: RequestInit) => {
    const reply = replies.shift()!;
    return reply instanceof Response ? reply : Response.json(reply);
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}
const headersOf = (mock: ReturnType<typeof answer>) =>
  mock.mock.calls[0]![1]!.headers as Record<string, string>;

afterEach(() => vi.unstubAllGlobals());

describe('коннекторы', () => {
  it('GitHub считает коммит из двух веток один раз', async () => {
    const branch = (...ids: string[]) => ({
      target: { history: { nodes: ids.map((oid) => ({ oid })) } },
    });
    const mock = answer(
      {
        data: {
          viewer: {
            id: 'me',
            login: 'octo',
            repositories: {
              nodes: [
                { nameWithOwner: 'octo/site', pushedAt: INSIDE },
                { nameWithOwner: 'octo/old', pushedAt: YESTERDAY },
              ],
            },
          },
        },
      },
      {
        data: {
          pulls: { issueCount: 2 },
          r0: { refs: { nodes: [branch('a', 'b'), branch('b', 'c')] } },
        },
      },
    );

    expect(await fetchGithub({ token: 'x' }, range)).toEqual([
      { metric: 'github.commits', value: 3, details: 'site 3' },
      { metric: 'github.pulls', value: 2 },
    ]);
    const { query } = JSON.parse(mock.mock.calls[1]![1]!.body as string);
    expect(query).toContain('name: "site"');
    expect(query).not.toContain('"old"');
  });

  it('GitLab листает страницы и отбрасывает чужие сутки', async () => {
    const event = (created_at: string, commit_count: number) => ({
      created_at,
      push_data: { commit_count },
    });
    const mock = answer(
      Response.json([event(INSIDE, 2), event(YESTERDAY, 9)], {
        headers: { link: '<https://gitlab.com/next>; rel="next"' },
      }),
      [event(INSIDE, 1)],
    );
    expect(await fetchGitlab({ token: 'x' }, range)).toEqual([
      { metric: 'gitlab.commits', value: 3 },
    ]);
    expect(mock.mock.calls[1]![0]).toBe('https://gitlab.com/next');
  });

  it('WakaTime получает токен, а свой Wakapi — ключ', async () => {
    const summary = {
      data: [
        {
          grand_total: { total_seconds: 7830 },
          projects: [{ name: 'трекер', total_seconds: 7200 }],
        },
      ],
    };
    const official = answer(summary);
    expect(await fetchWakatime({ token: 'x' }, range)).toEqual([
      { metric: 'wakatime.minutes', value: 131, details: 'трекер 120' },
    ]);
    expect(headersOf(official).authorization).toBe('Bearer x');

    const own = answer(summary);
    await fetchWakatime({ token: 'x', url: 'https://waka.test/' }, range);
    expect(headersOf(own).authorization).toBe('Basic eA==');
    expect(String(own.mock.calls[0]![0])).toContain(
      'https://waka.test/api/compat/wakatime/v1/users/current/summaries',
    );
  });

  it('Toggl учитывает таймер, который ещё идёт', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(INSIDE) });
    answer([
      { start: YESTERDAY, duration: 1800, description: 'Код' },
      { start: '2026-03-02T09:50:00Z', duration: -1, description: null },
    ]);
    expect(await fetchToggl({ token: 'x' }, range)).toEqual([
      {
        metric: 'toggl.minutes',
        value: 40,
        details: 'Код 30, без названия 10',
      },
    ]);
    vi.useRealTimers();
  });

  it('Todoist складывает страницы', async () => {
    answer(
      { results: [{}, {}], next_cursor: 'ещё' },
      { results: [{}], next_cursor: null },
    );
    expect(await fetchTodoist({ token: 'x' }, range)).toEqual([
      { metric: 'todoist.tasks', value: 3 },
    ]);
  });

  it('Codeforces считает задачу один раз и только решённую', async () => {
    const attempt = (verdict: string, index: string, time = INSIDE) => ({
      verdict,
      creationTimeSeconds: Date.parse(time) / 1000,
      problem: { contestId: 1, index, name: `Задача ${index}` },
    });
    answer({
      status: 'OK',
      result: [
        attempt('OK', 'A'),
        attempt('OK', 'A'),
        attempt('WRONG_ANSWER', 'B'),
        attempt('OK', 'C', YESTERDAY),
      ],
    });
    expect(await fetchCodeforces({ handle: 'me' }, range)).toEqual([
      { metric: 'codeforces.solved', value: 1, details: 'Задача A' },
    ]);
  });

  it('объясняет отказ простыми словами', async () => {
    answer(new Response('', { status: 401 }));
    await expect(fetchTodoist({ token: 'x' }, range)).rejects.toThrow(
      new SourceError('Сервис не принял токен. Проверь его и права доступа'),
    );
  });
});
