import type { MetricId } from '../metrics.js';

/** Что коннектор получает и что возвращает. Каждый новый сервис — один такой файл. */

export interface DayRange {
  day: string;
  timezone: string;
  start: Date;
  end: Date;
}

export interface Reading {
  metric: MetricId;
  value: number;
  /** Из чего сложилось число: проекты, репозитории. */
  details?: string;
}

export type Fields = Record<string, string>;
export type FetchDay = (fields: Fields, range: DayRange) => Promise<Reading[]>;

const TIMEOUT_MS = 15_000;
const MAX_DETAILS = 3;

interface RequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}

/** Ошибка, которую можно показать человеку. */
export class SourceError extends Error {}

export async function fetchJson<T>(
  url: string | URL,
  init: RequestOptions = {},
): Promise<T> {
  const response = await openUrl(url, init);
  return (await response.json()) as T;
}

export async function openUrl(
  url: string | URL,
  init: RequestOptions = {},
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      // Токен не должен уйти на другой адрес вслед за переадресацией.
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'user-agent': 'habit-tracker', ...init.headers },
    });
  } catch {
    throw new SourceError('Сервис не отвечает');
  }
  if (response.status === 401 || response.status === 403) {
    throw new SourceError(
      'Сервис не принял токен. Проверь его и права доступа',
    );
  }
  if (response.status === 429) {
    throw new SourceError('Сервис просит подождать, попробую позже');
  }
  if (!response.ok) {
    throw new SourceError(`Сервис ответил ошибкой ${response.status}`);
  }
  return response;
}

/** «habit-tracker 90, сайт 25»: самое заметное, чтобы поместилось в строку. */
export function describeParts(parts: Map<string, number>): string {
  return [...parts]
    .filter(([, value]) => value > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_DETAILS)
    .map(([name, value]) => `${name.slice(0, 60)} ${value}`)
    .join(', ');
}

export function basicAuth(login: string, password = ''): string {
  return `Basic ${Buffer.from(`${login}:${password}`).toString('base64')}`;
}
