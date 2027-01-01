import {
  basicAuth,
  describeParts,
  type FetchDay,
  fetchJson,
} from '../source.js';

const API = 'https://api.track.toggl.com/api/v9/me/time_entries';

interface TimeEntry {
  start: string;
  /** Пока таймер идёт, число отрицательное. */
  duration: number;
  description: string | null;
}

/** Учтённое время из Toggl вместе с таймером, который ещё идёт. */
export const fetchToggl: FetchDay = async ({ token }, { start, end }) => {
  const period = new URLSearchParams({
    start_date: start.toISOString(),
    end_date: end.toISOString(),
  });
  const entries = await fetchJson<TimeEntry[] | null>(`${API}?${period}`, {
    headers: { authorization: basicAuth(token!, 'api_token') },
  });

  const minutes = new Map<string, number>();
  for (const { start: startedAt, duration, description } of entries ?? []) {
    const seconds =
      duration < 0
        ? (Date.now() - new Date(startedAt).getTime()) / 1000
        : duration;
    const name = description || 'без названия';
    minutes.set(name, (minutes.get(name) ?? 0) + Math.round(seconds / 60));
  }
  return [
    {
      metric: 'toggl.minutes',
      value: [...minutes.values()].reduce((sum, value) => sum + value, 0),
      details: describeParts(minutes),
    },
  ];
};
