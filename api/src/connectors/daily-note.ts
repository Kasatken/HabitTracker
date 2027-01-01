import type { TodayView, WorkItem } from '../contract.js';
import { isClosed } from '../habits/progress.js';
import { formatMetric, METRICS } from '../metrics.js';

const MOODS = ['тяжело', 'без сил', 'ровно', 'хорошо', 'отлично'];

/** День трекера в виде заметки Obsidian. Личных разговоров здесь не бывает. */
export function describeDay(today: TodayView, work: WorkItem[]): string {
  const planned = today.habits.filter(
    (habit) => habit.isScheduledToday && habit.status !== 'MOVED',
  );
  const closed = planned.filter((habit) => isClosed(habit.status)).length;
  const { note } = today;

  return [
    '## Трекер',
    `**${closed} из ${planned.length}**, очки: ${today.points.earned}${note ? `, настроение: ${MOODS[note.mood - 1]}` : ''}`,
    planned
      .map(({ title, status }) => {
        const suffix = status === 'MINIMUM' ? ' (минимум)' : '';
        return `- [${isClosed(status) ? 'x' : ' '}] ${title}${suffix}`;
      })
      .join('\n'),
    section('Работа за день', work.map(describeWork)),
    section(
      'Дневник',
      note
        ? [
            note.text,
            labelled('Понравилось', note.liked),
            labelled('Не понравилось', note.disliked),
            labelled('Завтра иначе', note.tomorrow),
          ]
        : [],
    ),
  ]
    .filter(Boolean)
    .join('\n\n');
}

function describeWork({ metric, value, details }: WorkItem): string {
  const text = `- ${METRICS[metric].name}: ${formatMetric(metric, value)}`;
  return details ? `${text} (${details})` : text;
}

function section(title: string, lines: string[]): string {
  const filled = lines.filter(Boolean);
  const gap = title === 'Дневник' ? '\n\n' : '\n';
  return filled.length > 0 ? `### ${title}\n${filled.join(gap)}` : '';
}

function labelled(label: string, text: string): string {
  return text && `**${label}:** ${text}`;
}
