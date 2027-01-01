import type {
  BehaviorView,
  CompletionLevel,
  ConnectInput,
  Day,
  FreezeReason,
  HabitDetails,
  HabitInput,
  InsightsView,
  MissedDay,
  MissReason,
  NoteInput,
  SourceId,
  SupportInput,
  SupportView,
  TelegramSettings,
  TelegramView,
  TodayView,
  WeekRecap,
  WorkView,
} from '@contract';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { announce } from '../ui/announcer.tsx';
import { currentDay, currentMinute, msUntilTomorrow } from '../ui/dates.ts';
import { showToast } from '../ui/toast.tsx';
import { offline, request } from './client.ts';
import { applyMark, isClosed, startDay } from './optimistic.ts';
import { type Mark, readOutbox, sendMark, sendOutbox } from './outbox.ts';

const TODAY = ['today'];
const RETRY_MS = 20_000;

export function useToday() {
  return useQuery({
    queryKey: TODAY,
    queryFn: async () => {
      let today = await request<TodayView>('GET', '/today');
      // Сначала ответ, потом отправка: без связи экран не ждёт очередь.
      if (!offline.get() && readOutbox().length > 0) {
        await sendOutbox();
        today = await request<TodayView>('GET', '/today');
      }
      // То, что ещё не дошло до сервера, всё равно показываем сделанным.
      return readOutbox().reduce(
        applyMark,
        offline.get() ? startDay(today, currentDay()) : today,
      );
    },
    // В полночь открытый экран переходит на новый день, а без связи ищет сервер.
    refetchInterval: () => (offline.get() ? RETRY_MS : msUntilTomorrow()),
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

export function useWork(days: number) {
  return useQuery({
    queryKey: ['work', days],
    queryFn: () => request<WorkView>('GET', `/work?days=${days}`),
    placeholderData: keepPreviousData,
  });
}

export function useSyncWork() {
  return useChange<void, void>(() => request('POST', '/work/sync'));
}

export function useConnect() {
  return useChange(
    ({ source, input }: { source: SourceId; input: ConnectInput }) =>
      request('PUT', `/work/connectors/${source}`, input),
  );
}

export function useDisconnect() {
  return useChange(({ source }: { source: SourceId }) =>
    request('DELETE', `/work/connectors/${source}`),
  );
}

export function useSupport() {
  return useQuery({
    queryKey: ['support'],
    queryFn: () => request<SupportView>('GET', '/support'),
  });
}

export function useSaveSupport() {
  return useChange((input: SupportInput) => request('PUT', '/support', input));
}

export function useForget() {
  return useChange<void, void>(() => request('DELETE', '/support'));
}

export function useTelegram() {
  return useQuery({
    queryKey: ['telegram'],
    queryFn: () => request<TelegramView>('GET', '/telegram'),
    // Чат подключают в Telegram, поэтому, вернувшись, сразу сверяемся.
    staleTime: 0,
  });
}

/** Ссылка на чат с ботом. Она одноразовая, поэтому просим её по нажатию. */
export function useTelegramLink() {
  return useMutation({
    mutationFn: () => request<{ url: string }>('POST', '/telegram/link'),
    onError: (error) => showToast({ text: error.message }),
  });
}

export function useTelegramSettings() {
  return useChange((settings: TelegramSettings) =>
    request('PUT', '/telegram', settings),
  );
}

export function useTelegramDisconnect() {
  return useChange<void, void>(() => request('DELETE', '/telegram'));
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
function useChange<T, R>(
  send: (variables: T) => Promise<R>,
  updateToday?: (today: TodayView, variables: T) => TodayView,
  describe?: (today: TodayView, variables: T) => string,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    // По очереди, чтобы быстрые нажатия дошли до сервера в том же порядке.
    scope: { id: 'changes' },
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

/** Отметка сначала запоминается на устройстве, поэтому работает и без сети. */
function useMark() {
  return useChange(
    (mark: Mark) => sendMark(mark),
    applyMark,
    (today, mark) =>
      mark.kind === 'note'
        ? 'Настроение записано'
        : `${titleOf(today, mark.habitId)}: ${describeMark(mark)}. ${countClosed(today)}`,
  );
}

function describeMark(mark: Exclude<Mark, { kind: 'note' }>): string {
  if (mark.kind === 'amount') return `сделано ${mark.amount}`;
  if (!mark.level) return 'отметка снята';
  return `отмечено ${mark.level === 'FULL' ? 'полностью' : 'на минимум'}`;
}

/** Время нажатия знаем только для сегодняшних отметок. */
function minuteFor(date: Day): number | undefined {
  return date === currentDay() ? currentMinute() : undefined;
}

export function useComplete() {
  const { mutate } = useMark();
  return (target: EntryTarget & { level: CompletionLevel }) =>
    mutate({ kind: 'level', minute: minuteFor(target.date), ...target });
}

export function useUndo() {
  const { mutate } = useMark();
  return (target: EntryTarget) =>
    mutate({ kind: 'level', level: null, ...target });
}

export function useSetAmount() {
  const { mutate } = useMark();
  return (target: EntryTarget & { amount: number }) =>
    mutate({ kind: 'amount', minute: minuteFor(target.date), ...target });
}

export function useSaveNote() {
  const { mutate } = useMark();
  return (target: { date: Day; note: NoteInput | null }) =>
    mutate({ kind: 'note', ...target });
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
  return useChange(
    async ({ id, input }: { id?: string; input: HabitInput }) => {
      if (!id) return request<{ id: string }>('POST', '/habits', input);
      await request('PUT', `/habits/${id}`, input);
      return { id };
    },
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

export function useRemove() {
  return useChange(
    ({ id }: { id: string }) => request('DELETE', `/habits/${id}`),
    (today, { id }) => ({
      ...today,
      archivedHabits: today.archivedHabits.filter((habit) => habit.id !== id),
    }),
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
