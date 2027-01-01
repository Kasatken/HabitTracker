import { type FetchDay, fetchJson, SourceError } from '../source.js';

const API = 'https://codeforces.com/api/user.status';

interface Status {
  status: 'OK' | 'FAILED';
  result?: {
    verdict?: string;
    creationTimeSeconds: number;
    problem: { contestId?: number; index: string; name: string };
  }[];
}

/** Решённые задачи. Хватает имени: решения на Codeforces открыты всем. */
export const fetchCodeforces: FetchDay = async ({ handle }, { start, end }) => {
  const query = new URLSearchParams({
    handle: handle!,
    from: '1',
    count: '200',
  });
  const { result } = await fetchJson<Status>(`${API}?${query}`).catch(() => {
    throw new SourceError('Codeforces не отвечает или не знает такого имени');
  });
  const solved = (result ?? []).filter(({ verdict, creationTimeSeconds }) => {
    const time = new Date(creationTimeSeconds * 1000);
    return verdict === 'OK' && time >= start && time < end;
  });
  const names = new Map(
    solved.map(({ problem }) => [
      `${problem.contestId}${problem.index}`,
      problem.name,
    ]),
  );
  return [
    {
      metric: 'codeforces.solved',
      value: names.size,
      details: [...names.values()].slice(0, 3).join(', '),
    },
  ];
};
