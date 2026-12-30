import type { MissedDay } from '@contract';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MissedCard } from './missed-card.tsx';

const math: MissedDay = {
  habitId: 'math',
  title: 'Математика',
  icon: 'math',
  color: 'orange',
  date: '2026-03-01',
};
const book: MissedDay = { ...math, habitId: 'book', title: 'Чтение' };

const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => vi.clearAllMocks());

function renderCard(misses: MissedDay[]) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MissedCard misses={misses} />
    </QueryClientProvider>,
  );
}

const click = (name: string) =>
  userEvent.click(screen.getByRole('button', { name }));

it('один ответ объясняет все вчерашние пропуски', async () => {
  renderCard([math, book]);
  await click('Недосып');

  for (const id of ['math', 'book']) {
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/habits/${id}/entries/2026-03-01/reason`,
      expect.objectContaining({ method: 'PUT', body: '{"reason":"SLEEP"}' }),
    );
  }
});

it('позволяет отметить то, что вчера было сделано', async () => {
  renderCard([math, book]);
  await click('Часть сделана');
  await click('Чтение');

  expect(fetchMock).toHaveBeenCalledWith(
    '/api/habits/book/entries/2026-03-01',
    expect.objectContaining({ method: 'PUT', body: '{"level":"FULL"}' }),
  );
});
