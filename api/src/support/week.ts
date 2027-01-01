import type { Day, MomentKind } from '../contract.js';

const MIN_MOMENTS = 3;
const PARTS = [
  { name: 'ночью', from: 0, to: 6 },
  { name: 'утром', from: 6, to: 12 },
  { name: 'днём', from: 12, to: 18 },
  { name: 'вечером', from: 18, to: 24 },
];

interface Moment {
  date: Day;
  minute: number;
  kind: MomentKind;
}

/** Итог недели: только подсчёты, без выводов из пары случаев. */
export function describeWeek(moments: Moment[]): string | null {
  const hard = moments.filter(({ kind }) => kind !== 'CALM');
  if (hard.length < MIN_MOMENTS) return null;

  const lapses = hard.filter(({ kind }) => kind === 'LAPSE').length;
  const [top] = PARTS.map(({ name, from, to }) => ({
    name,
    count: hard.filter(({ minute }) => minute >= from * 60 && minute < to * 60)
      .length,
  })).sort((a, b) => b.count - a.count);
  return [
    `За неделю в отметках: тяга ${count(hard.length - lapses)}, срыв ${count(lapses)}.`,
    top!.count > hard.length / 2 &&
      `Чаще всего это было ${top!.name}: ${top!.count} из ${hard.length}. На это время стоит заранее придумать занятие.`,
    lapses > 0 &&
      'По ответам на вопросы видно, что бывает перед срывом. Это пригодится для плана «если, то».',
  ]
    .filter(Boolean)
    .join(' ');
}

function count(times: number): string {
  const form = new Intl.PluralRules('ru').select(times);
  return `${times} ${form === 'few' ? 'раза' : 'раз'}`;
}
