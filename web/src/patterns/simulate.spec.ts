import type { BehaviorView } from '@contract';
import { describe, expect, it } from 'vitest';
import { simulate, sumChances, weighHabit } from './simulate.ts';

const node = (habitId: string, chance: number | null) => ({
  habitId,
  chance,
  usualMinute: null,
});

const map: BehaviorView['map'] = {
  nodes: [node('утро', 70), node('день', 60), node('вечер', 50)],
  edges: [
    { from: 'утро', to: 'день', rateIfDone: 75, rateIfSkipped: 25 },
    { from: 'день', to: 'вечер', rateIfDone: 70, rateIfSkipped: 20 },
  ],
};

describe('симулятор решений', () => {
  it('без решений показывает обычный день', () => {
    const chances = simulate(map, {});
    expect(chances.get('утро')).toBeCloseTo(0.7);
    expect(chances.get('вечер')).toBeCloseTo(0.5);
    expect(sumChances(chances)).toBeCloseTo(1.8);
  });

  it('решение утром доходит по цепочке до вечера', () => {
    const usual = simulate(map, {});
    const done = simulate(map, { утро: 'done' });
    const skipped = simulate(map, { утро: 'skipped' });

    expect(done.get('утро')).toBe(1);
    expect(done.get('день')).toBeGreaterThan(usual.get('день')!);
    expect(done.get('вечер')).toBeGreaterThan(usual.get('вечер')!);
    expect(skipped.get('вечер')).toBeLessThan(usual.get('вечер')!);
  });

  it('решение вечером не меняет утро', () => {
    const chances = simulate(map, { вечер: 'done' });
    expect(chances.get('утро')).toBeCloseTo(0.7);
  });

  it('вес есть только у привычки, за которой что-то тянется', () => {
    expect(weighHabit(map, 'утро')).toBeGreaterThan(0.4);
    expect(weighHabit(map, 'вечер')).toBeCloseTo(0);
  });

  it('не выдумывает шанс новой привычке', () => {
    const chances = simulate({ nodes: [node('новая', null)], edges: [] }, {});
    expect(chances.get('новая')).toBeNull();
    expect(sumChances(chances)).toBe(0);
  });
});
