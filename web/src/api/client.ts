export class ApiError extends Error {}

const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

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
      headers: {
        'x-timezone': timezone,
        ...(body && { 'content-type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Нет связи с сервером. Проверь Tailscale.');
  }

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
