import type { BehaviorView, MapEdge } from '@contract';

export type Decision = 'done' | 'skipped';
export type Decisions = Record<string, Decision>;

/** Шанс закрыть каждую привычку, от 0 до 1. Если отметок ещё не было, шанса нет. */
export type Chances = Map<string, number | null>;

type DecisionMap = BehaviorView['map'];

/**
 * Примеряет решения на карту. Привычки идут по времени суток, поэтому
 * решение утром меняет шансы днём, а те, в свою очередь, шансы вечером.
 */
export function simulate(
  { nodes, edges }: DecisionMap,
  decisions: Decisions,
): Chances {
  const usual = new Map(
    nodes.map(({ habitId, chance }) => [
      habitId,
      chance === null ? null : chance / 100,
    ]),
  );
  const chances: Chances = new Map();

  for (const { habitId } of nodes) {
    const decision = decisions[habitId];
    const base = usual.get(habitId) ?? null;
    if (decision) {
      chances.set(habitId, decision === 'done' ? 1 : 0);
      continue;
    }
    if (base === null) {
      chances.set(habitId, null);
      continue;
    }

    const shift = edges
      .filter((edge) => edge.to === habitId)
      .reduce((sum, edge) => {
        const before = usual.get(edge.from);
        const now = chances.get(edge.from);
        if (before == null || now == null) return sum;
        return sum + toLogit(blend(edge, now)) - toLogit(blend(edge, before));
      }, 0);
    chances.set(habitId, fromLogit(toLogit(base) + shift));
  }

  return chances;
}

/** Сколько привычек скорее всего закроется. */
export function sumChances(chances: Chances): number {
  return [...chances.values()].reduce<number>(
    (sum, chance) => sum + (chance ?? 0),
    0,
  );
}

/** Вес решения: сколько дел оно прибавляет к остатку дня. */
export function weighHabit(map: DecisionMap, habitId: string): number {
  const ifDone = sumChances(simulate(map, { [habitId]: 'done' })) - 1;
  const ifSkipped = sumChances(simulate(map, { [habitId]: 'skipped' }));
  return ifDone - ifSkipped;
}

/** Шанс второй привычки, если шанс первой известен. */
function blend(edge: MapEdge, chance: number): number {
  return (chance * edge.rateIfDone + (1 - chance) * edge.rateIfSkipped) / 100;
}

/** В этой шкале влияния нескольких привычек можно складывать, не выходя за 0–100%. */
function toLogit(chance: number): number {
  const safe = Math.min(Math.max(chance, 0.03), 0.97);
  return Math.log(safe / (1 - safe));
}

function fromLogit(value: number): number {
  return 1 / (1 + Math.exp(-value));
}
