import { describeParts, type FetchDay, fetchJson } from '../source.js';

const WAKATIME = 'https://api.wakatime.com/api/v1';

interface Summaries {
  data: {
    grand_total: { total_seconds: number };
    projects?: { name: string; total_seconds: number }[];
  }[];
}

/** Минуты за кодом из WakaTime или своего Wakapi: у него те же ответы. */
export const fetchWakatime: FetchDay = async (
  { token, url },
  { day, timezone },
) => {
  const base = url
    ? `${url.replace(/\/+$/, '')}/api/compat/wakatime/v1`
    : WAKATIME;
  const period = new URLSearchParams({ start: day, end: day, timezone });
  const { data } = await fetchJson<Summaries>(
    `${base}/users/current/summaries?${period}`,
    {
      headers: {
        // Ключ плагина WakaTime читать не даёт, нужен токен. Wakapi принимает свой ключ.
        authorization: url
          ? `Basic ${Buffer.from(token!).toString('base64')}`
          : `Bearer ${token}`,
      },
    },
  );
  const [today] = data;
  const projects = new Map(
    (today?.projects ?? []).map(({ name, total_seconds: seconds }) => [
      name,
      Math.round(seconds / 60),
    ]),
  );
  return [
    {
      metric: 'wakatime.minutes',
      value: Math.round((today?.grand_total.total_seconds ?? 0) / 60),
      details: describeParts(projects),
    },
  ];
};
