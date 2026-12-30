import type { TodayView } from '@contract';
import { SnowflakeIcon } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { useFreeze, useUnfreeze } from '../api/queries.ts';
import {
  addDays,
  describeDay,
  formatDay,
  plural,
  WEEKDAYS,
  weekdayOf,
} from '../ui/dates.ts';
import { smooth } from '../ui/motion.ts';
import { FREEZE_REASONS } from '../ui/reasons.ts';
import { RollingNumber } from '../ui/rolling-number.tsx';
import { Sheet } from '../ui/sheet.tsx';
import styles from './freeze-sheet.module.css';

const DAYS_TO_CHOOSE = 14;
const DAYS_PER_TOKEN = 5;

interface Props {
  today: TodayView;
  onClose: () => void;
}

export function FreezeSheet({ today, onClose }: Props) {
  const [date, setDate] = useState(today.date);
  const freeze = useFreeze();
  const unfreeze = useUnfreeze();
  const { tokens, daysToNextToken, days: frozenDays } = today.freezes;

  const days = Array.from({ length: DAYS_TO_CHOOSE }, (_, index) =>
    addDays(today.date, index),
  );
  const isFrozen = frozenDays.some((day) => day.date === date);

  return (
    <Sheet title="Паузы" label="Паузы" onClose={onClose}>
      <div className={styles.content}>
        <div className={styles.bank}>
          <span className={styles.tokens}>
            {tokens > 0 ? (
              <RollingNumber value={tokens} />
            ) : (
              <SnowflakeIcon size={44} weight="bold" />
            )}
          </span>
          <div>
            <p>
              {tokens > 0
                ? 'Жетон ставит день на паузу: пропуск не считается.'
                : 'Жетонов пока нет. Каждый ставит один день на паузу, и пропуск не считается.'}
            </p>
            <p className={styles.next}>
              {tokens > 0 ? 'Следующий' : 'Ближайший'} через{' '}
              {plural(
                daysToNextToken,
                'закрытый день',
                'закрытых дня',
                'закрытых дней',
              )}{' '}
              подряд
            </p>
          </div>
          <span className={styles.progress} aria-hidden>
            {Array.from({ length: DAYS_PER_TOKEN }, (_, index) => (
              <i
                key={index}
                data-done={
                  index < DAYS_PER_TOKEN - daysToNextToken || undefined
                }
              />
            ))}
          </span>
        </div>

        {(tokens > 0 || frozenDays.length > 0) && (
          <>
            <div className={styles.days} role="group" aria-label="День паузы">
              {days.map((day) => (
                <button
                  key={day}
                  type="button"
                  aria-pressed={day === date}
                  data-frozen={
                    frozenDays.some((frozen) => frozen.date === day) ||
                    undefined
                  }
                  onClick={() => setDate(day)}
                >
                  <span>{WEEKDAYS[weekdayOf(day) - 1]}</span>
                  <strong>{formatDay(day, { day: 'numeric' })}</strong>
                </button>
              ))}
            </div>

            <AnimatePresence initial={false} mode="popLayout">
              {isFrozen ? (
                <motion.div
                  key="frozen"
                  className={styles.frozen}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={smooth}
                >
                  <SnowflakeIcon size={28} weight="bold" />
                  <p>Пауза {describeDay(date, today.date)}</p>
                  <button
                    type="button"
                    onClick={() => unfreeze.mutate({ date })}
                  >
                    Отменить и вернуть жетон
                  </button>
                </motion.div>
              ) : (
                <motion.div
                  key="reasons"
                  className={styles.reasons}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={smooth}
                >
                  {FREEZE_REASONS.map(({ reason, label, icon: Icon }) => (
                    <button
                      key={reason}
                      type="button"
                      disabled={tokens === 0 || freeze.isPending}
                      onClick={() => freeze.mutate({ date, reason })}
                    >
                      <Icon size={28} weight="fill" />
                      {label}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </div>
    </Sheet>
  );
}
