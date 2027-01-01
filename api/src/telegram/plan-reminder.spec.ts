import { describe, expect, it } from 'vitest';
import {
  findUselessHours,
  planReminder,
  type Situation,
} from './plan-reminder.js';

const math = { id: 'math', usualHour: 11, risk: 70 };
const book = { id: 'book', usualHour: 14, risk: 30 };

const plan = (changes: Partial<Situation>) =>
  planReminder({
    hour: 11,
    waiting: [math, book],
    sent: [],
    cutoffHour: null,
    uselessHours: [],
    isHardDay: false,
    isDiaryEmpty: false,
    ...changes,
  });

describe('когда писать', () => {
  it('напоминает о самом рискованном деле в его обычный час', () => {
    expect(plan({})).toEqual({ kind: 'USUAL_HOUR', habitId: 'math' });
    expect(plan({ hour: 10 })).toBeNull();
  });

  it('не тратит сообщение на лёгкое дело, пока ждёт трудное', () => {
    const late = { ...math, usualHour: 16 };
    expect(plan({ hour: 14, waiting: [late, book] })).toBeNull();
  });

  it('пишет не больше двух раз в день', () => {
    expect(plan({ sent: ['USUAL_HOUR'] })).toBeNull();
    expect(plan({ hour: 20, sent: ['USUAL_HOUR'] })?.kind).toBe('EVENING');
    expect(plan({ hour: 21, sent: ['USUAL_HOUR', 'EVENING'] })).toBeNull();
  });

  it('вечером успевает до часа, когда день обычно срывается', () => {
    expect(plan({ hour: 18, cutoffHour: 19 })?.kind).toBe('EVENING');
    expect(plan({ hour: 18, cutoffHour: null })).toBeNull();
  });

  it('молчит ночью, когда всё сделано и в тяжёлый день до вечера', () => {
    expect(plan({ hour: 8, waiting: [{ ...math, usualHour: 8 }] })).toBeNull();
    expect(plan({ hour: 22 })).toBeNull();
    expect(plan({ waiting: [] })).toBeNull();
    expect(plan({ isHardDay: true })).toBeNull();
    expect(plan({ hour: 20, isHardDay: true })?.kind).toBe('EVENING');
  });

  it('о дневнике спрашивает один раз и через час после вечернего', () => {
    const late = { isDiaryEmpty: true, waiting: [] };
    expect(plan({ ...late, hour: 20 })).toBeNull();
    expect(plan({ ...late, hour: 21 })?.kind).toBe('DIARY');
    expect(plan({ ...late, hour: 21, sent: ['DIARY'] })).toBeNull();
    expect(plan({ ...late, hour: 23 })).toBeNull();
  });

  it('перестаёт писать в бесполезный час', () => {
    const useless = findUselessHours([
      ...Array.from({ length: 5 }, () => ({ hour: 11, helped: false })),
      ...Array.from({ length: 5 }, () => ({ hour: 20, helped: true })),
      { hour: 14, helped: false },
    ]);
    expect(useless).toEqual([11]);
    expect(plan({ uselessHours: useless })).toBeNull();
  });
});
