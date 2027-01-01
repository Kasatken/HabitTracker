import { addDays, toDay } from '../../calendar.js';
import { type FetchDay, openUrl } from '../source.js';

const MAX_PAGES = 5;

interface Event {
  created_at: string;
  push_data?: { commit_count: number };
}

/** Сколько коммитов отправлено. GitLab считает дни по-своему, поэтому берём с запасом. */
export const fetchGitlab: FetchDay = async ({ token, url }, { start, end }) => {
  let page: string | null = new URL(
    `/api/v4/events?action=pushed&per_page=100&after=${addDays(toDay(start), -1)}&before=${addDays(toDay(end), 1)}`,
    url || 'https://gitlab.com',
  ).href;
  let commits = 0;

  for (let number = 0; page && number < MAX_PAGES; number += 1) {
    const response: Response = await openUrl(page, {
      headers: { 'private-token': token! },
    });
    const events = (await response.json()) as Event[];
    commits += events
      .filter((event) => {
        const time = new Date(event.created_at);
        return time >= start && time < end;
      })
      .reduce((sum, event) => sum + (event.push_data?.commit_count ?? 0), 0);
    page =
      /<([^>]+)>;\s*rel="next"/.exec(response.headers.get('link') ?? '')?.[1] ??
      null;
  }
  return [{ metric: 'gitlab.commits', value: commits }];
};
