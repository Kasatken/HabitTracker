import type { MapNode } from '@contract';

export interface Spot {
  x: number;
  y: number;
  radius: number;
  /** Место в порядке дня. */
  order: number;
}

export type Direction = 'right' | 'down' | 'rows';

/** Часть дня на карте: полоса вдоль направления, в котором идёт время. */
export interface Zone {
  name: 'утро' | 'день' | 'вечер';
  start: number;
  size: number;
  /** Название стоит с той стороны, где нет первого круга. */
  isLabelLeft: boolean;
}

export interface MapLayout {
  height: number;
  /** Ширина подписи под кругом. */
  captionWidth: number;
  direction: Direction;
  spots: Map<string, Spot>;
  zones: Zone[];
}

const EDGE_SPACE = 72;
const RADIUS = 28;

/** Способы разложить день. Дорожки разводят круги, чтобы связи не ложились друг на друга. */
const LINE = {
  minWidth: 640,
  column: 104,
  height: 340,
  lanes: [0.24, 0.62, 0.36, 0.7],
};
const LADDER = { maxNodes: 7, step: 104, lanes: [0.24, 0.74, 0.42, 0.8] };
const ROWS = { columns: 3, step: 128, lanes: [0.17, 0.5, 0.83], shift: 14 };

/** На широком экране день идёт слева направо, на телефоне сверху вниз, а длинный — строками. */
export function layoutMap(
  nodes: MapNode[],
  weights: Map<string, number>,
  width: number,
): MapLayout {
  const direction = chooseDirection(nodes.length, width);
  const step = (width - EDGE_SPACE * 2) / Math.max(nodes.length - 1, 1);

  const spots = nodes.map(({ habitId }, index): [string, Spot] => {
    const weight = Math.min(Math.max(weights.get(habitId) ?? 0, 0), 1);
    const spot = { radius: RADIUS + weight * 14, order: index };
    const row = Math.floor(index / ROWS.columns);
    const column = index % ROWS.columns;
    switch (direction) {
      case 'right':
        return [
          habitId,
          {
            ...spot,
            x: EDGE_SPACE + step * index,
            y: LINE.height * LINE.lanes[index % 4]!,
          },
        ];
      case 'down':
        return [
          habitId,
          {
            ...spot,
            x: width * LADDER.lanes[index % 4]!,
            y: EDGE_SPACE + LADDER.step * index,
          },
        ];
      case 'rows':
        return [
          habitId,
          {
            ...spot,
            x: width * ROWS.lanes[column]!,
            y: EDGE_SPACE + ROWS.step * row + ROWS.shift * (column % 2),
          },
        ];
    }
  });

  const lastSpot = Math.max(...spots.map(([, spot]) => spot.y));
  const height =
    direction === 'right' ? LINE.height : lastSpot + EDGE_SPACE + 12;
  return {
    direction,
    zones: findZones(
      nodes,
      spots.map(([, spot]) => spot),
      direction,
      { width, height },
    ),
    captionWidth: direction === 'rows' ? width / ROWS.columns - 6 : 112,
    height,
    spots: new Map(spots),
  };
}

const NOON = 12 * 60;
const EVENING = 18 * 60;

/** Под кругом есть подпись, поэтому граница полос чуть ниже середины. */
const CAPTION_SHIFT = 24;

function findZones(
  nodes: MapNode[],
  spots: Spot[],
  direction: Direction,
  size: Size,
): Zone[] {
  // В раскладке строками время идёт зигзагом, полосы там только запутают.
  if (direction === 'rows') return [];

  const isRow = direction === 'right';
  const positions = spots.map((spot) => (isRow ? spot.x : spot.y));
  const borderAfter = (index: number) =>
    (positions[index]! + positions[index + 1]!) / 2 +
    (isRow ? 0 : CAPTION_SHIFT);
  const names = nodes.map(({ usualMinute }) => {
    if (usualMinute === null) return null;
    if (usualMinute < NOON) return 'утро';
    return usualMinute < EVENING ? 'день' : 'вечер';
  });

  return names.flatMap((name, index): Zone[] => {
    if (!name || name === names[index - 1]) return [];
    const last = names.lastIndexOf(name);
    const start = index === 0 ? 0 : borderAfter(index - 1);
    const end =
      last === nodes.length - 1
        ? isRow
          ? size.width
          : size.height
        : borderAfter(last);
    const isLabelLeft = isRow || spots[index]!.x > size.width / 2;
    return [{ name, start, size: end - start, isLabelLeft }];
  });
}

function chooseDirection(count: number, width: number): Direction {
  if (width >= Math.max(LINE.minWidth, count * LINE.column)) return 'right';
  return count > LADDER.maxNodes ? 'rows' : 'down';
}

interface Point {
  x: number;
  y: number;
}

interface Size {
  width: number;
  height: number;
}

/** Как провести связь: сила изгиба со знаком стороны и место подписи на линии. */
export interface Route {
  bend: number;
  labelAt: number;
}

const BENDS = [0.12, -0.12, 0.24, -0.24, 0.38, -0.38, 0.52, -0.52];
const LABEL_PLACES = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74];
const LINE_CHECKS = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8];
/** Дальше этого расстояния кругам и подписям линия не мешает. */
const ENOUGH_SPACE = 68;
/** Половина места, которое занимает круг вместе с подписью, плюс метка связи. */
const NODE_BOX = { width: 84, height: 58, shift: 17 };
const LABEL_BOX = { width: 74, height: 28 };

/** Прокладывает связи по очереди: каждая обходит чужие круги и уже занятые метки. */
export function findRoutes(
  edges: { from: Spot; to: Spot }[],
  spots: Spot[],
  size: Size,
): Route[] {
  const labels: Point[] = [];

  return edges.map(({ from, to }) => {
    const bend = pickBest(BENDS, (option) => {
      const middle = bendPoint(from, to, option);
      const points = LINE_CHECKS.map((place) =>
        pointOnCurve(from, middle, to, place),
      );
      if (!points.every((point) => isInside(point, size))) return -1;
      return Math.min(
        ...points.map((point) => measureLineSpace(point, from, to, spots)),
      );
    });
    const middle = bendPoint(from, to, bend);
    const labelAt = pickBest(LABEL_PLACES, (place) =>
      measureLabelSpace(pointOnCurve(from, middle, to, place), spots, labels),
    );
    labels.push(pointOnCurve(from, middle, to, labelAt));
    return { bend, labelAt };
  });
}

const FIELD_MARGIN = 20;

function isInside({ x, y }: Point, { width, height }: Size): boolean {
  return (
    x > FIELD_MARGIN &&
    x < width - FIELD_MARGIN &&
    y > FIELD_MARGIN &&
    y < height - FIELD_MARGIN
  );
}

function measureLineSpace(
  point: Point,
  from: Spot,
  to: Spot,
  spots: Spot[],
): number {
  const distances = spots
    .filter((spot) => spot !== from && spot !== to)
    .map(({ x, y }) => Math.hypot(point.x - x, point.y - y - 20));
  return Math.min(ENOUGH_SPACE, ...distances);
}

/** 1 и больше — метка ни на что не наезжает. */
function measureLabelSpace(
  point: Point,
  spots: Spot[],
  labels: Point[],
): number {
  const toNodes = spots.map(({ x, y }) =>
    Math.hypot(
      (point.x - x) / NODE_BOX.width,
      (point.y - y - NODE_BOX.shift) / NODE_BOX.height,
    ),
  );
  const toLabels = labels.map(({ x, y }) =>
    Math.hypot(
      (point.x - x) / LABEL_BOX.width,
      (point.y - y) / LABEL_BOX.height,
    ),
  );
  return Math.min(1, ...toNodes, ...toLabels);
}

/** При равной оценке побеждает тот вариант, что стоит раньше. */
function pickBest<T>(options: T[], score: (option: T) => number): T {
  return options.reduce((best, option) =>
    score(option) > score(best) ? option : best,
  );
}

/** Дуга от края одного круга до края другого. */
export function connect(from: Spot, to: Spot, { bend, labelAt }: Route) {
  const middle = bendPoint(from, to, bend);
  const start = moveTowards(from, middle, from.radius + 4);
  const end = moveTowards(to, middle, to.radius + 18);
  // Наконечник рисуем сами: Safari не умеет красить маркеры в цвет линии.
  const tip = moveTowards(to, middle, to.radius + 4);
  const side = { x: (end.y - tip.y) / 2, y: (tip.x - end.x) / 2 };
  return {
    line: `M${start.x} ${start.y}Q${middle.x} ${middle.y} ${end.x} ${end.y}`,
    head: `M${tip.x} ${tip.y}L${end.x + side.x} ${end.y + side.y}L${end.x - side.x} ${end.y - side.y}Z`,
    label: pointOnCurve(start, middle, end, labelAt),
  };
}

function bendPoint(from: Point, to: Point, bend: number): Point {
  return {
    x: (from.x + to.x) / 2 + (to.y - from.y) * bend,
    y: (from.y + to.y) / 2 - (to.x - from.x) * bend,
  };
}

/** Точка квадратичной кривой: place = 0 в начале, 1 в конце. */
function pointOnCurve(
  start: Point,
  middle: Point,
  end: Point,
  place: number,
): Point {
  const rest = 1 - place;
  const mix = (a: number, b: number, c: number) =>
    rest * rest * a + 2 * rest * place * b + place * place * c;
  return {
    x: mix(start.x, middle.x, end.x),
    y: mix(start.y, middle.y, end.y),
  };
}

function moveTowards(from: Point, to: Point, distance: number): Point {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  return {
    x: from.x + ((to.x - from.x) / length) * distance,
    y: from.y + ((to.y - from.y) / length) * distance,
  };
}
