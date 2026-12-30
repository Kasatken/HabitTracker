import { expect, it } from 'vitest';
import { findRoutes, layoutMap } from './map-layout.ts';

const createNodes = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    habitId: String(index),
    usualMinute: index * 60,
    chance: 50,
  }));

it('выбирает раскладку под экран и число привычек', () => {
  const directionOf = (count: number, width: number) =>
    layoutMap(createNodes(count), new Map(), width).direction;

  expect(directionOf(6, 350)).toBe('down');
  expect(directionOf(14, 350)).toBe('rows');
  expect(directionOf(6, 1000)).toBe('right');
  expect(directionOf(14, 1000)).toBe('rows');
});

it('делит карту на утро, день и вечер без разрывов', () => {
  const nodes = [8, 10, 14, 20].map((hour) => ({
    habitId: String(hour),
    usualMinute: hour * 60,
    chance: 50,
  }));
  const { zones, height } = layoutMap(nodes, new Map(), 350);

  expect(zones.map((zone) => zone.name)).toEqual(['утро', 'день', 'вечер']);
  expect(zones[0]!.start).toBe(0);
  expect(zones[1]!.start).toBe(zones[0]!.size);
  expect(zones[2]!.start + zones[2]!.size).toBe(height);
});

it('обводит связь вокруг чужого круга', () => {
  const spot = (x: number, y: number, order: number) => ({
    x,
    y,
    order,
    radius: 28,
  });
  const from = spot(140, 40, 0);
  const obstacle = spot(160, 190, 1);
  const to = spot(140, 340, 2);

  // Помеха справа от прямой, поэтому дуга уходит влево.
  const [route] = findRoutes([{ from, to }], [from, obstacle, to], {
    width: 300,
    height: 400,
  });
  expect(route!.bend).toBeLessThan(0);
});
