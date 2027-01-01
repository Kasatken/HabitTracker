/** Показатели коннекторов. Их названиями пользуются и сервер, и сайт. */

type Unit = 'minutes' | [one: string, few: string, many: string];

interface Metric {
  source: SourceId;
  name: string;
  unit: Unit;
}

export type SourceId =
  | 'github'
  | 'gitlab'
  | 'wakatime'
  | 'toggl'
  | 'todoist'
  | 'codeforces'
  | 'obsidian'
  | 'phone';

const COMMITS: Unit = ['коммит', 'коммита', 'коммитов'];
const TASKS: Unit = ['задача', 'задачи', 'задач'];

export const METRICS = {
  'github.commits': { source: 'github', name: 'GitHub', unit: COMMITS },
  'github.pulls': {
    source: 'github',
    name: 'Pull requests',
    unit: ['запрос', 'запроса', 'запросов'],
  },
  'gitlab.commits': { source: 'gitlab', name: 'GitLab', unit: COMMITS },
  'wakatime.minutes': { source: 'wakatime', name: 'Код', unit: 'minutes' },
  'toggl.minutes': { source: 'toggl', name: 'Учтено', unit: 'minutes' },
  'todoist.tasks': { source: 'todoist', name: 'Todoist', unit: TASKS },
  'codeforces.solved': {
    source: 'codeforces',
    name: 'Codeforces',
    unit: TASKS,
  },
  'obsidian.notes': {
    source: 'obsidian',
    name: 'Obsidian',
    unit: ['заметка', 'заметки', 'заметок'],
  },
  'phone.steps': {
    source: 'phone',
    name: 'Шаги',
    unit: ['шаг', 'шага', 'шагов'],
  },
  'phone.sleep': { source: 'phone', name: 'Сон', unit: 'minutes' },
  'phone.workout': { source: 'phone', name: 'Тренировка', unit: 'minutes' },
} satisfies Record<string, Metric>;

export type MetricId = keyof typeof METRICS;

export const METRIC_IDS = Object.keys(METRICS) as [MetricId, ...MetricId[]];

/** «Код, минуты»: чтобы выбрать показатель из списка. */
export function describeMetric(id: MetricId): string {
  const { name, unit }: Metric = METRICS[id];
  return unit === 'minutes' ? `${name}, минуты` : name;
}

/** «5 коммитов», «2 ч 10 мин». */
export function formatMetric(id: MetricId, value: number): string {
  const { unit }: Metric = METRICS[id];
  if (unit === 'minutes') return formatMinutes(value);
  const form = new Intl.PluralRules('ru').select(value);
  const word = form === 'one' ? unit[0] : form === 'few' ? unit[1] : unit[2];
  return `${value.toLocaleString('ru')} ${word}`;
}

function formatMinutes(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours === 0) return `${minutes} мин`;
  return minutes === 0 ? `${hours} ч` : `${hours} ч ${minutes} мин`;
}
