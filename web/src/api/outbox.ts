import type { CompletionLevel, Day, NoteInput } from '@contract';
import { createSavedValue } from '../ui/saved-value.ts';
import { showToast } from '../ui/toast.tsx';
import { OfflineError, request } from './client.ts';

/**
 * Отметки, которые можно делать без сети. Каждая сначала записывается на
 * устройство и стирается, только когда сервер её принял.
 */
export type Mark =
  | {
      kind: 'level';
      habitId: string;
      date: Day;
      /** null снимает отметку. */
      level: CompletionLevel | null;
      minute?: number;
    }
  | {
      kind: 'amount';
      habitId: string;
      date: Day;
      amount: number;
      minute?: number;
    }
  | { kind: 'note'; date: Day; note: NoteInput | null };

const saved = createSavedValue('outbox');

export function readOutbox(): Mark[] {
  return JSON.parse(saved.get() ?? '[]') as Mark[];
}

export function useOutboxSize(): number {
  return (JSON.parse(saved.use() ?? '[]') as Mark[]).length;
}

/** Отправляет отметку. Если связи нет, она остаётся ждать своей очереди. */
export async function sendMark(mark: Mark): Promise<void> {
  const others = readOutbox().filter((item) => keyOf(item) !== keyOf(mark));
  save([...others, mark]);
  try {
    await deliver(mark);
  } catch (error) {
    if (!(error instanceof OfflineError)) throw error;
  }
}

/** Досылает всё накопленное по порядку, пока есть связь. */
export async function sendOutbox(): Promise<void> {
  for (const mark of readOutbox()) {
    try {
      await deliver(mark);
    } catch (error) {
      if (error instanceof OfflineError) return;
      showToast({ text: (error as Error).message });
    }
  }
}

async function deliver(mark: Mark): Promise<void> {
  try {
    await send(mark);
  } catch (error) {
    if (error instanceof OfflineError) throw error;
    forget(mark);
    throw error;
  }
  forget(mark);
}

function send(mark: Mark): Promise<void> {
  if (mark.kind === 'note') {
    const path = `/notes/${mark.date}`;
    return mark.note
      ? request('PUT', path, mark.note)
      : request('DELETE', path);
  }

  const path = `/habits/${mark.habitId}/entries/${mark.date}`;
  const { minute } = mark;
  if (mark.kind === 'amount') {
    return request('PUT', `${path}/amount`, { amount: mark.amount, minute });
  }
  return mark.level
    ? request('PUT', path, { level: mark.level, minute })
    : request('DELETE', path);
}

/** Пока запрос шёл, на его месте могла появиться отметка новее: её не трогаем. */
function forget(mark: Mark) {
  const sent = JSON.stringify(mark);
  save(readOutbox().filter((item) => JSON.stringify(item) !== sent));
}

function save(marks: Mark[]) {
  saved.set(JSON.stringify(marks));
}

/** Новая отметка того же дела за тот же день заменяет прежнюю. */
function keyOf(mark: Mark): string {
  return mark.kind === 'note' ? mark.date : `${mark.habitId} ${mark.date}`;
}
