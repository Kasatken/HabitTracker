import type { HabitCard } from '@contract';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CheckIn } from './check-in.tsx';

const habit: HabitCard = {
  id: 'math',
  title: 'Математика',
  icon: 'math',
  color: 'orange',
  fullGoal: '45 минут',
  minimumGoal: '1 задача',
  step: null,
  metric: null,
  weekdays: [1, 3],
  isScheduledToday: true,
  status: null,
  completedMinute: null,
  amount: 0,
  movedTo: null,
  canMoveTo: '2026-03-03',
  consistency: 80,
  risk: null,
  history: [],
};

const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => vi.clearAllMocks());

function renderCheckIn(changes: Partial<HabitCard> = {}, isRisky = false) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CheckIn
        habit={{ ...habit, ...changes }}
        date="2026-03-02"
        isRisky={isRisky}
        isCompact={false}
      />
    </QueryClientProvider>,
  );
}

it('отправляет минимум одним нажатием', async () => {
  renderCheckIn();
  await userEvent.click(screen.getByRole('button', { name: /1 задача/ }));

  expect(fetchMock).toHaveBeenCalledWith(
    '/api/habits/math/entries/2026-03-02',
    expect.objectContaining({ method: 'PUT', body: '{"level":"MINIMUM"}' }),
  );
});

it('при высоком риске первым предлагает минимум и перенос', () => {
  renderCheckIn({}, true);

  const names = screen
    .getAllByRole('button')
    .map((button) => button.textContent);
  expect(names[0]).toContain('1 задача');
  expect(names[2]).toBe('Перенести на завтра');
});

it('минимум можно дорастить до полного', async () => {
  renderCheckIn({ status: 'MINIMUM', completedMinute: 540 });
  await userEvent.click(screen.getByRole('button', { name: /45 минут/ }));

  expect(fetchMock).toHaveBeenCalledWith(
    '/api/habits/math/entries/2026-03-02',
    expect.objectContaining({ method: 'PUT', body: '{"level":"FULL"}' }),
  );
});

it('повторное нажатие снимает отметку', async () => {
  renderCheckIn({ status: 'FULL', completedMinute: 540 });
  await userEvent.click(screen.getByRole('button', { name: /45 минут/ }));

  expect(fetchMock).toHaveBeenCalledWith(
    '/api/habits/math/entries/2026-03-02',
    expect.objectContaining({ method: 'DELETE' }),
  );
});
