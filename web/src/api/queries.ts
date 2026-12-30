import type {
  BehaviorView,
  CompletionLevel,
  Day,
  FreezeReason,
  HabitDetails,
  HabitInput,
  InsightsView,
  MissedDay,
  MissReason,
  TodayView,
  WeekRecap,
} from '@contract';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { announce } from '../ui/announcer.tsx';
import { showToast } from '../ui/toast.tsx';
import { request } from './client.ts';
import { isClosed, withEntry, withoutMissedDay } from './optimistic.ts';

const TODAY = ['today'];

export function useToday() {
  return useQuery({
    queryKey: TODAY,
    queryFn: () => request<TodayView>('GET', '/today'),
  });
}

export function useHabitDetails(id: string) {
  return useQuery({
    queryKey: ['habits', id],
    queryFn: () => request<HabitDetails>('GET', `/habits/${id}`),
  });
}

export function useInsights(days: number, habitId: string | null) {
  const query = new URLSearchParams({ days: String(days) });
  if (habitId) query.set('habitId', habitId);
  return useQuery({
    queryKey: ['insights', days, habitId],
    queryFn: () => request<InsightsView>('GET', `/insights?${query}`),
    placeholderData: keepPreviousData,
  });
}

export function useBehavior() {
  return useQuery({
    queryKey: ['behavior'],
    queryFn: () => request<BehaviorView>('GET', '/behavior'),
  });
}

export function useWeekRecap() {
  return useQuery({
    queryKey: ['week'],
    queryFn: async () => {
      const { recap } = await request<{ recap: WeekRecap | null }>(
        'GET',
        '/insights/week',
      );
      return recap;
    },
  });
}

/**
 * Любое изменение работает одинаково: экран обновляется сразу, запрос уходит
 * на сервер, а при ошибке всё возвращается как было.
 */
function useChange<T>(
  send: (variables: T) => Promise<unknown>,
  updateToday?: (today: TodayView, variables: T) => TodayView,
  describe?: (today: TodayView, variables: T) => string,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onMutate: async (variables: T) => {
      await client.cancelQueries({ queryKey: TODAY });
      const previous = client.getQueryData<TodayView>(TODAY);
      if (previous && updateToday) {
        const updated = updateToday(previous, variables);
        client.setQueryData(TODAY, updated);
        if (describe) announce(describe(updated, variables));
      }
      return previous;
    },
    onError: (error, _variables, previous) => {
      if (previous) client.setQueryData(TODAY, previous);
      showToast({ text: error.message });
    },
    onSettled: () => {
      // Пока идут другие изменения, ответ сервера ещё не окончательный.
      if (client.isMutating() === 1) return client.invalidateQueries();
    },
  });
}

function titleOf(today: TodayView, habitId: string): string {
  return today.habits.find((habit) => habit.id === habitId)?.title ?? '';
}

function countClosed({ habits }: TodayView): string {
  const planned = habits.filter((habit) => habit.isScheduledToday);
  const closed = planned.filter((habit) => isClosed(habit.status));
  return `Закрыто ${closed.length} из ${planned.length}`;
}

export interface EntryTarget {
  habitId: string;
  date: Day;
}

export function useComplete() {
  return useChange(
    ({ habitId, date, level }: EntryTarget & { level: CompletionLevel }) =>
      request('PUT', `/habits/${habitId}/entries/${date}`, { level }),
    (today, { habitId, date, level }) =>
      withEntry(withoutMissedDay(today, habitId, date), habitId, date, level),
    (today, { habitId, level }) =>
      `${titleOf(today, habitId)}: отмечено ${level === 'FULL' ? 'полностью' : 'на минимум'}. ${countClosed(today)}`,
  );
}

export function useUndo() {
  return useChange(
    ({ habitId, date }: EntryTarget) =>
      request('DELETE', `/habits/${habitId}/entries/${date}`),
    (today, { habitId, date }) => withEntry(today, habitId, date, null),
    (today, { habitId }) =>
      `${titleOf(today, habitId)}: отметка снята. ${countClosed(today)}`,
  );
}

export function useMove() {
  return useChange(({ habitId, date }: EntryTarget) =>
    request('PUT', `/habits/${habitId}/entries/${date}/move`),
  );
}

/** Один ответ относится сразу ко всем вчерашним пропускам. */
export function useExplainMisses() {
  return useChange(
    ({ misses, reason }: { misses: MissedDay[]; reason: MissReason }) =>
      Promise.all(
        misses.map(({ habitId, date }) =>
          request('PUT', `/habits/${habitId}/entries/${date}/reason`, {
            reason,
          }),
        ),
      ),
    (today) => ({ ...today, missedDays: [] }),
  );
}

export function useSaveHabit() {
  return useChange(({ id, input }: { id?: string; input: HabitInput }) =>
    id
      ? request('PUT', `/habits/${id}`, input)
      : request('POST', '/habits', input),
  );
}

export function useArchive() {
  return useChange(
    ({ id }: { id: string }) => request('PUT', `/habits/${id}/archive`),
    (today, { id }) => ({
      ...today,
      habits: today.habits.filter((habit) => habit.id !== id),
    }),
  );
}

export function useRestore() {
  return useChange(({ id }: { id: string }) =>
    request('DELETE', `/habits/${id}/archive`),
  );
}

export function useFreeze() {
  return useChange(({ date, reason }: { date: Day; reason: FreezeReason }) =>
    request('PUT', `/freezes/${date}`, { reason }),
  );
}

export function useUnfreeze() {
  return useChange(({ date }: { date: Day }) =>
    request('DELETE', `/freezes/${date}`),
  );
}
