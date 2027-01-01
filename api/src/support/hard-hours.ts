/** Когда обычно тянет и когда об этом спросить. */

const DAY_MINUTES = 24 * 60;
const HOURS_SHOWN = 2;
/** Пока отметок мало, верим словам человека, а не случайностям. */
const MIN_MOMENTS = 6;
const MIN_IN_HOUR = 2;
const AHEAD_MINUTES = 30;
const MAX_CHECK_INS = 2;
const RECENT_MINUTES = 60;

/** Два самых трудных часа. Соседние часы складываются: тяга не ходит по расписанию. */
export function findHardHours(told: number[], urges: number[]): number[] {
  if (urges.length < MIN_MOMENTS) return told.slice(0, HOURS_SHOWN);

  const counts = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    count: urges.filter((minute) => Math.floor(minute / 60) === hour).length,
  }));
  const found: number[] = [];
  for (const { hour, count } of counts.toSorted((a, b) => b.count - a.count)) {
    const isNear = found.some((other) => distance(hour, other) <= 1);
    if (count >= MIN_IN_HOUR && !isNear) found.push(hour);
  }
  return found.length > 0
    ? found.slice(0, HOURS_SHOWN)
    : told.slice(0, HOURS_SHOWN);
}

interface CheckInSituation {
  /** Минута дня прямо сейчас. */
  minute: number;
  hardHours: number[];
  /** Минуты, когда сегодня уже спрашивали. */
  sent: number[];
  /** Когда человек в последний раз отмечался сам. */
  lastMoment: number | null;
}

/** Пора ли спросить «Как ты?»: за полчаса до трудного часа и не чаще двух раз. */
export function shouldCheckIn(situation: CheckInSituation): boolean {
  const { minute, hardHours, sent, lastMoment } = situation;
  if (sent.length >= MAX_CHECK_INS) return false;
  if (sent.some((time) => minute - time < RECENT_MINUTES)) return false;
  if (lastMoment !== null && minute - lastMoment < RECENT_MINUTES) return false;
  return hardHours.some((hour) => {
    const left = (hour * 60 - minute + DAY_MINUTES) % DAY_MINUTES;
    return left > 0 && left <= AHEAD_MINUTES;
  });
}

function distance(first: number, second: number): number {
  const gap = Math.abs(first - second);
  return Math.min(gap, 24 - gap);
}
