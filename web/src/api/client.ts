import { createStore } from '../ui/store.ts';

export class ApiError extends Error {}
/** До сервера не достучались: можно попробовать позже. */
export class OfflineError extends ApiError {}

const TIMEOUT_MS = 10_000;
/** Так отвечает tailscale serve, когда сам трекер выключен. */
const GATEWAY_ERRORS = [502, 503, 504];

const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Последний запрос не дошёл, и на экране сохранённые данные. */
export const offline = createStore(false);

/** Отправляет запрос на сервер и превращает любую неудачу в понятный текст. */
export async function request<T = void>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: object,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        'x-timezone': timezone,
        ...(body && { 'content-type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    });
    if (GATEWAY_ERRORS.includes(response.status)) throw new OfflineError();
  } catch {
    offline.set(true);
    throw new OfflineError('Нет связи с сервером. Проверь Tailscale.');
  }

  // Сохранённый ответ помечает service-worker.js.
  offline.set(response.headers.has('x-saved'));
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(readMessage(data));
  return data as T;
}

function readMessage(data: { message?: string | string[] } | null): string {
  const message = data?.message;
  return typeof message === 'string'
    ? message
    : 'Не получилось. Попробуй ещё раз.';
}
