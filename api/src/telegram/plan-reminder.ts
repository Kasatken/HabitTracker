/** Правила, по которым бот решает, писать ли прямо сейчас. */

const FIRST_HOUR = 9;
const LAST_HOUR = 21;
const DEFAULT_EVENING = 20;
const EARLIEST_EVENING = 18;

/** Столько раз пробуем час, прежде чем признать его бесполезным. */
const MIN_TRIES = 5;
const MIN_SUCCESS = 0.2;

export interface WaitingHabit {
  id: string;
  /** К этому часу привычка обычно уже сделана. */
  usualHour: number | null;
  risk: number;
}

export interface Situation {
  hour: number;
  waiting: WaitingHabit[];
  /** Что уже отправлено сегодня. */
  sent: string[];
  /** Час, после которого день чаще срывается. */
  cutoffHour: number | null;
  uselessHours: number[];
  isHardDay: boolean;
  /** Дневник за сегодня ещё пуст. */
  isDiaryEmpty: boolean;
}

export interface Plan {
  kind: 'USUAL_HOUR' | 'EVENING' | 'DIARY';
  habitId: string | null;
}

/** О делах — не больше двух сообщений в день, и ещё одно о дневнике перед сном. */
export function planReminder(situation: Situation): Plan | null {
  return planHabits(situation) ?? planDiary(situation);
}

function planDiary({ hour, sent, cutoffHour, isDiaryEmpty }: Situation) {
  // Через час после вечернего сообщения, чтобы не слать два подряд.
  const diaryHour = chooseEvening(cutoffHour) + 1;
  const isTime = hour >= diaryHour && hour <= LAST_HOUR + 1;
  return isTime && isDiaryEmpty && !sent.includes('DIARY')
    ? { kind: 'DIARY' as const, habitId: null }
    : null;
}

function planHabits(situation: Situation): Plan | null {
  const { hour, waiting, sent, uselessHours, isHardDay } = situation;
  const isQuiet = hour < FIRST_HOUR || hour > LAST_HOUR;
  if (isQuiet || waiting.length === 0 || uselessHours.includes(hour)) {
    return null;
  }

  const evening = chooseEvening(situation.cutoffHour);
  if (hour >= evening) {
    return sent.includes('EVENING') ? null : { kind: 'EVENING', habitId: null };
  }
  if (isHardDay || sent.includes('USUAL_HOUR')) return null;

  // Единственное дневное сообщение бережём для самого рискованного дела.
  const [target] = waiting
    .filter(
      ({ usualHour }) =>
        usualHour !== null &&
        usualHour >= hour &&
        usualHour < evening &&
        !uselessHours.includes(usualHour),
    )
    .sort((a, b) => b.risk - a.risk);
  return target?.usualHour === hour
    ? { kind: 'USUAL_HOUR', habitId: target.id }
    : null;
}

/** За час до времени, после которого день обычно пропадает. */
function chooseEvening(cutoffHour: number | null): number {
  if (cutoffHour === null) return DEFAULT_EVENING;
  return Math.min(Math.max(cutoffHour - 1, EARLIEST_EVENING), LAST_HOUR);
}

export interface PastReminder {
  hour: number;
  /** После сообщения что-то отметили. */
  helped: boolean;
}

/** Часы, в которые сообщения почти никогда не помогают. */
export function findUselessHours(past: PastReminder[]): number[] {
  return [...Map.groupBy(past, ({ hour }) => hour)]
    .filter(([, tries]) => {
      const helped = tries.filter((reminder) => reminder.helped).length;
      return tries.length >= MIN_TRIES && helped / tries.length < MIN_SUCCESS;
    })
    .map(([hour]) => hour);
}
