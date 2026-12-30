/** Сколько раз привычки закрывались из всех возможных. */
export interface Tally {
  closed: number;
  total: number;
}

const MIN_TOTAL = 8;
const MIN_DIFFERENCE = 0.1;
/** Такая разница случайно встречается реже, чем в 1% случаев. */
const RELIABLE_Z_SCORE = 2.58;

export function rateOf({ closed, total }: Tally): number {
  return total === 0 ? 0 : closed / total;
}

export function toPercent(share: number): number {
  return Math.round(share * 100);
}

/** Отличаются ли две доли заметно и не случайно. */
export function isReliableDifference(first: Tally, second: Tally): boolean {
  if (first.total < MIN_TOTAL || second.total < MIN_TOTAL) return false;
  const difference = Math.abs(rateOf(first) - rateOf(second));
  const commonRate =
    (first.closed + second.closed) / (first.total + second.total);
  const spread = Math.sqrt(
    commonRate * (1 - commonRate) * (1 / first.total + 1 / second.total),
  );
  return (
    difference >= MIN_DIFFERENCE &&
    spread > 0 &&
    difference / spread >= RELIABLE_Z_SCORE
  );
}
