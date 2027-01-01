import type { CompletionLevel, HabitCard } from '@contract';
import { PauseIcon, PlayIcon, XIcon } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useEffectEvent, useState } from 'react';
import { useComplete, useToday } from '../api/queries.ts';
import { HabitIcon } from '../habits/habit-icon.tsx';
import { smooth } from '../ui/motion.ts';
import { showToast } from '../ui/toast.tsx';
import styles from './timer-bar.module.css';
import {
  elapsedMs,
  stopTimer,
  type Timer,
  toggleTimer,
  useTimer,
} from './timer.ts';

const TICK_MS = 250;

/** Идущий таймер виден над меню в любом разделе. */
export function TimerBar() {
  const timer = useTimer();
  const { data: today } = useToday();
  const habit = today?.habits.find((item) => item.id === timer?.habitId);

  return (
    <AnimatePresence>
      {timer && habit && <Bar key={habit.id} timer={timer} habit={habit} />}
    </AnimatePresence>
  );
}

function Bar({ timer, habit }: { timer: Timer; habit: HabitCard }) {
  const complete = useComplete();
  const isRunning = timer.startedAt !== null;
  const elapsed = useElapsed(timer);
  const isFinished = elapsed >= timer.fullMs;
  const isMinimumDone =
    timer.minimumMs !== null &&
    elapsed >= timer.minimumMs &&
    habit.status === null;

  function finish(level: CompletionLevel) {
    stopTimer();
    complete({ habitId: habit.id, date: timer.date, level });
    navigator.vibrate?.([200, 100, 200]);
    const goal = level === 'FULL' ? habit.fullGoal : habit.minimumGoal;
    showToast({ text: `${habit.title}: ${goal}, готово` });
  }

  const finishFully = useEffectEvent(() => finish('FULL'));
  useEffect(() => {
    if (isFinished) finishFully();
  }, [isFinished]);

  return (
    <motion.section
      className={styles.bar}
      data-color={habit.color}
      data-timer
      aria-label={`Таймер: ${habit.title}`}
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 24 }}
      transition={smooth}
    >
      <i style={{ scale: `${Math.min(elapsed / timer.fullMs, 1)} 1` }} />
      <HabitIcon name={habit.icon} />
      <span className={styles.title}>{habit.title}</span>
      <time role="timer">{formatLeft(timer.fullMs - elapsed)}</time>
      <button
        type="button"
        aria-label={isRunning ? 'Пауза' : 'Продолжить'}
        onClick={() => toggleTimer(timer)}
      >
        {isRunning ? (
          <PauseIcon size={18} weight="fill" />
        ) : (
          <PlayIcon size={18} weight="fill" />
        )}
      </button>
      {isMinimumDone ? (
        <button
          type="button"
          className={styles.enough}
          onClick={() => finish('MINIMUM')}
        >
          Хватит
        </button>
      ) : (
        <button type="button" aria-label="Убрать таймер" onClick={stopTimer}>
          <XIcon size={18} weight="bold" />
        </button>
      )}
    </motion.section>
  );
}

/** Считает по часам, а не по тикам: во сне телефон тики пропускает. */
function useElapsed(timer: Timer): number {
  const [, setTick] = useState(0);
  const isRunning = timer.startedAt !== null;
  useEffect(() => {
    if (!isRunning) return;
    const interval = setInterval(() => setTick(Date.now()), TICK_MS);
    return () => clearInterval(interval);
  }, [isRunning]);
  return elapsedMs(timer);
}

/** 44:09 или 1:05:00. */
function formatLeft(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(seconds / 3600);
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60];
  const [minutes, rest] = parts.map((part) => String(part).padStart(2, '0'));
  return hours > 0 ? `${hours}:${minutes}:${rest}` : `${minutes}:${rest}`;
}
