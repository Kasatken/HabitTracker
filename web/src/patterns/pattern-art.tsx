import type { HabitCard, Pattern } from '@contract';
import { LinkIcon, SunIcon } from '@phosphor-icons/react';
import { motion } from 'motion/react';
import { HabitIcon } from '../habits/habit-icon.tsx';
import { WEEKDAYS } from '../ui/dates.ts';
import { DayMascot } from '../ui/day-mascot.tsx';
import { lively } from '../ui/motion.ts';
import { StickerText } from '../ui/sticker-text.tsx';
import styles from './pattern-art.module.css';

const view = { once: true, amount: 0.6 } as const;
const DOMINOES = [0, 1, 2, 3];

/** Маленькая сценка, которая показывает смысл находки без слов. */
export function PatternArt({
  pattern,
  habits,
}: {
  pattern: Pattern;
  habits: HabitCard[];
}) {
  const find = (id: string | null) => habits.find((habit) => habit.id === id);

  switch (pattern.kind) {
    case 'CHAIN': {
      const pair = [find(pattern.habitId), find(pattern.relatedId)];
      return (
        <span className={styles.chain} aria-hidden>
          {pair.map(
            (habit, index) =>
              habit && (
                <motion.span
                  key={habit.id}
                  data-color={habit.color}
                  initial={{ x: index === 0 ? 26 : -26, rotate: -20 }}
                  whileInView={{ x: 0, rotate: index === 0 ? -6 : 8 }}
                  viewport={view}
                  transition={{ ...lively, delay: 0.15 + index * 0.12 }}
                >
                  <HabitIcon name={habit.icon} size={30} />
                </motion.span>
              ),
          )}
          <LinkIcon size={22} weight="bold" />
        </span>
      );
    }
    case 'MINIMUM_HELPS':
      return (
        <span className={styles.tile} aria-hidden>
          <span className={styles.battery}>
            <motion.i
              initial={{ scaleX: 0.08 }}
              whileInView={{ scaleX: 0.5 }}
              viewport={view}
              transition={{ ...lively, delay: 0.2 }}
            />
          </span>
        </span>
      );
    case 'EARLY_START':
      // Следим за всей сценкой: само солнце сначала спрятано за горизонтом.
      return (
        <motion.span
          className={styles.tile}
          aria-hidden
          initial="night"
          whileInView="day"
          viewport={view}
        >
          <motion.span
            variants={{
              night: { y: 58, rotate: -60 },
              day: { y: 0, rotate: 0 },
            }}
            transition={{ ...lively, duration: 0.8, delay: 0.1 }}
          >
            <SunIcon size={58} weight="fill" />
          </motion.span>
        </motion.span>
      );
    case 'WEAK_WEEKDAY':
      return (
        <motion.span
          className={styles.weekday}
          aria-hidden
          initial={{ scale: 0.3, rotate: -40 }}
          whileInView={{ scale: 1, rotate: 9 }}
          viewport={view}
          transition={{ ...lively, delay: 0.1 }}
        >
          <StickerText>
            {WEEKDAYS[pattern.weekday! - 1]!.toLowerCase()}
          </StickerText>
        </motion.span>
      );
    case 'DOMINO':
      return (
        <span className={`${styles.tile} ${styles.dominoes}`} aria-hidden>
          {DOMINOES.map((index) => (
            <motion.i
              key={index}
              initial={{ rotate: 0 }}
              whileInView={{ rotate: 58 - index * 13 }}
              viewport={view}
              transition={{ ...lively, delay: 0.3 + index * 0.12 }}
            />
          ))}
        </span>
      );
    case 'LOW_MOOD':
      return (
        <span className={styles.face}>
          <DayMascot mood="sad" />
        </span>
      );
  }
}
