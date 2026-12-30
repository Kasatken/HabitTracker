import { describe, expect, it } from 'vitest';
import { addDays } from '../calendar.js';
import type { PastDay } from '../risk/risk-model.js';
import { buildTimeProfile, buildTrend } from './patterns.js';

function createDays(minutes: (number | null)[]): PastDay[] {
  return minutes.map((completedMinute, index) => ({
    date: addDays('2026-03-02', index),
    status: completedMinute === null ? 'MISSED' : 'FULL',
    completedMinute,
  }));
}

describe('профиль времени', () => {
  const morning = new Array<number>(20).fill(9 * 60 + 30);
  const evening = [20 * 60 + 30, 21 * 60];
  const missed = new Array<null>(10).fill(null);
  const profile = buildTimeProfile(
    createDays([...morning, ...evening, ...missed]),
  );

  it('показывает, к какому часу всё обычно сделано', () => {
    expect(profile.usualHour).toBe(10);
  });

  it('находит час, после которого день обычно срывается', () => {
    expect(profile.cutoff).toEqual({ hour: 10, closeRate: 17 });
  });

  it('раскладывает отметки по дням недели и часам', () => {
    expect(profile.heatmap[0]?.[4]).toBe(3);
    expect(profile.heatmap.flat().reduce((a, b) => a + b)).toBe(22);
  });
});

it('каждая точка графика считается по своему окну', () => {
  const trend = buildTrend(createDays([null, 600, 600, 600]), '2026-03-05', 2);
  expect(trend.map((point) => point.consistency)).toEqual([100, 100]);
});
