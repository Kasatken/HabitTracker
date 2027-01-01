import { type FetchDay, fetchJson } from '../source.js';

const API = 'https://api.todoist.com/api/v1/activities';
const MAX_PAGES = 5;

interface Activities {
  results: unknown[];
  next_cursor: string | null;
}

/** Выполненные задачи. Берём журнал: в списке задач нет повторяющихся. */
export const fetchTodoist: FetchDay = async ({ token }, { start, end }) => {
  const query = new URLSearchParams({
    object_event_types: '["item:completed"]',
    initiator_id_null: 'true',
    date_from: start.toISOString(),
    date_to: end.toISOString(),
    limit: '100',
  });
  let done = 0;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { results, next_cursor: cursor } = await fetchJson<Activities>(
      `${API}?${query}`,
      { headers: { authorization: `Bearer ${token}` } },
    );
    done += results.length;
    if (!cursor) break;
    query.set('cursor', cursor);
  }
  return [{ metric: 'todoist.tasks', value: done }];
};
