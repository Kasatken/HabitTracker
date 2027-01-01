import { beforeEach, expect, it, vi } from 'vitest';
import { type Mark, readOutbox, sendMark, sendOutbox } from './outbox.ts';

const DATE = '2026-03-02';
const fetchMock =
  vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const online = async () => new Response(null, { status: 204 });
const offline = async () => {
  throw new TypeError('Failed to fetch');
};

const mark = (habitId: string, level: 'FULL' | 'MINIMUM' | null): Mark => ({
  kind: 'level',
  habitId,
  date: DATE,
  level,
});

beforeEach(async () => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockImplementation(online);
  await sendOutbox();
  fetchMock.mockClear();
});

it('без сети отметка ждёт, а потом уходит сама', async () => {
  fetchMock.mockImplementation(offline);
  await sendMark(mark('math', 'FULL'));
  expect(readOutbox()).toHaveLength(1);

  fetchMock.mockImplementation(online);
  await sendOutbox();
  expect(readOutbox()).toHaveLength(0);
  expect(fetchMock).toHaveBeenLastCalledWith(
    `/api/habits/math/entries/${DATE}`,
    expect.objectContaining({ method: 'PUT', body: '{"level":"FULL"}' }),
  );
});

it('отправляет только последнее решение по каждому делу', async () => {
  fetchMock.mockImplementation(offline);
  await sendMark(mark('math', 'FULL'));
  await sendMark(mark('book', 'FULL'));
  await sendMark(mark('math', null));

  expect(readOutbox()).toEqual([mark('book', 'FULL'), mark('math', null)]);
});

it('отказ сервера не оставляет отметку в очереди', async () => {
  fetchMock.mockImplementation(
    async () => new Response('{"message":"Поздно"}', { status: 409 }),
  );
  await expect(sendMark(mark('math', 'FULL'))).rejects.toThrow('Поздно');
  expect(readOutbox()).toHaveLength(0);
});

it('выключенный сервер считается потерей связи', async () => {
  fetchMock.mockImplementation(async () => new Response('', { status: 502 }));
  await sendMark(mark('math', 'FULL'));
  expect(readOutbox()).toHaveLength(1);
});
