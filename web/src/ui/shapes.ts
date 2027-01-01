/** Настроения питомца. Все формы состоят из одинакового числа точек и перетекают друг в друга. */

export type Mood = 'asleep' | 'started' | 'happy' | 'proud' | 'frozen' | 'sad';
type Point = [x: number, y: number];

interface Face {
  color: string;
  /** Расстояние от центра до края под заданным углом, около 1. */
  radiusAt: (angle: number) => number;
  /** 0 — глаза закрыты, 0.5 — скучающий прищур, 1 — открыты. */
  eyesOpen: number;
  /** −1 — уголки вниз, 0 — прямой рот, 1 — широкая улыбка. */
  smile: number;
  /** Брови вверх: удивление и радость. */
  brows: number;
}

const POINT_COUNT = 96;
const UP = Math.PI / 2;

export const FACES: Record<Mood, Face> = {
  asleep: {
    color: '#c3b1ff',
    radiusAt: (angle) =>
      0.86 /
      (Math.abs(Math.cos(angle)) ** 5 + Math.abs(Math.sin(angle)) ** 5) **
        (1 / 5),
    eyesOpen: 0,
    smile: 0,
    brows: 0,
  },
  started: {
    color: '#b9f52a',
    radiusAt: (angle) => 0.93 + 0.1 * Math.cos(3 * (angle + UP)),
    eyesOpen: 0.5,
    smile: 0.35,
    brows: 0.2,
  },
  happy: {
    color: '#5fe06a',
    radiusAt: () => 0.95,
    eyesOpen: 0.85,
    smile: 0.75,
    brows: 0.6,
  },
  proud: {
    color: '#ffc928',
    radiusAt: (angle) => 0.94 + 0.06 * Math.cos(9 * (angle + UP)),
    eyesOpen: 1,
    smile: 1,
    brows: 1,
  },
  frozen: {
    color: '#9fdcff',
    radiusAt: (angle) => 0.92 + 0.08 * Math.cos(6 * (angle + UP)),
    eyesOpen: 0,
    smile: 0.3,
    brows: 0.3,
  },
  sad: {
    color: '#ff8a9f',
    radiusAt: (angle) => 0.93 + 0.05 * Math.cos(5 * (angle + UP)),
    eyesOpen: 0.5,
    smile: -0.6,
    brows: 0,
  },
};

export function createOutline(mood: Mood): Point[] {
  return Array.from({ length: POINT_COUNT }, (_, index) => {
    const angle = (index / POINT_COUNT) * 2 * Math.PI;
    const radius = 100 * FACES[mood].radiusAt(angle);
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  });
}

export function mixOutlines(
  from: Point[],
  to: Point[],
  progress: number,
): Point[] {
  return from.map(([x, y], index) => {
    const [targetX, targetY] = to[index] ?? [x, y];
    return [x + (targetX - x) * progress, y + (targetY - y) * progress];
  });
}

export function toPath(points: Point[]): string {
  const steps = points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`);
  return `M${steps.join('L')}Z`;
}

/** Глаз: снизу всегда круглый, сверху его закрывает веко. */
export function createEye(open: number): { white: string; lid: string } {
  const lid = 12 - 23 * open;
  // У закрытого глаза белка не видно.
  const bottom = lid + Math.min(open * 4, 1) * (28 - lid);
  const arch = lid - 13 * Math.max(0, open - 0.5) * 2;
  return {
    white: `M-17 ${lid}C-17 ${bottom} 17 ${bottom} 17 ${lid}C17 ${arch} -17 ${arch} -17 ${lid}Z`,
    lid: `M-20 ${lid}C-17 ${arch} 17 ${arch} 20 ${lid}`,
  };
}

export function createMouth(smile: number): string {
  const width = 11 + Math.abs(smile) * 10;
  // Грустный рот начинается ниже, чтобы уголки не сползли за край лица.
  const y = smile < 0 ? 46 : 38;
  return `M${-width} ${y} Q0 ${y + smile * 24} ${width} ${y}`;
}
