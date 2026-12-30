import type { TodayView } from '@contract';
import { AnimatePresence, motion, useInView } from 'motion/react';
import { type CSSProperties, useRef } from 'react';
import { Link } from 'react-router';
import { useToday } from '../api/queries.ts';
import { NewRecap } from '../recap/recap-banner.tsx';
import { plural } from '../ui/dates.ts';
import { smooth } from '../ui/motion.ts';
import { FACES } from '../ui/shapes.ts';
import { StatusScreen } from '../ui/status-screen.tsx';
import { DaySummary } from './day-summary.tsx';
import { FirstHabit } from './first-habit.tsx';
import { HabitCard } from './habit-card.tsx';
import { MiniSummary } from './mini-summary.tsx';
import { MissedCard } from './missed-card.tsx';
import {
  isAfterBreak,
  readProgress,
  useArrivingProgress,
  useFoldedHabits,
} from './progress.ts';
import styles from './today-page.module.css';
import { TodayOverlays } from './today-overlays.tsx';
import { useShortcuts } from './use-shortcuts.ts';
import { WelcomeBack } from './welcome-back.tsx';

export function TodayPage() {
  const { data: today, error, refetch } = useToday();
  if (!today)
    return <StatusScreen error={error} onRetry={() => void refetch()} />;

  return (
    <>
      {today.habits.length === 0 ? (
        <>
          <FirstHabit />
          <ArchiveLink count={today.archivedHabits.length} />
        </>
      ) : (
        <HabitBoard today={today} />
      )}
      <TodayOverlays today={today} />
    </>
  );
}

function HabitBoard({ today }: { today: TodayView }) {
  const isPaused = today.freezes.days.some((day) => day.date === today.date);
  const scheduled = today.habits.filter((habit) => habit.isScheduledToday);
  const others = today.habits.filter((habit) => !habit.isScheduledToday);
  const hasQuestion = today.missedDays.length > 0;
  const progress = useArrivingProgress(readProgress(today, isPaused));
  const mascot = useRef<HTMLDivElement>(null);
  const isMascotVisible = useInView(mascot, { initial: true });
  const isReturning = isAfterBreak(today);
  const folded = useFoldedHabits(scheduled);
  const ordered = [
    ...scheduled.filter((habit) => !folded.includes(habit)),
    ...folded,
  ];
  useShortcuts(scheduled, today.date);

  return (
    <div className={styles.board}>
      <div
        className={styles.glow}
        style={{ '--mood': FACES[progress.mood].color } as CSSProperties}
      />
      <MiniSummary
        isVisible={!isMascotVisible}
        progress={progress}
        scheduled={scheduled}
      />
      <DaySummary
        mascotRef={mascot}
        today={today}
        progress={progress}
        isPaused={isPaused}
        isReturning={isReturning}
      />
      <div className={styles.habits}>
        <AnimatePresence initial={false}>
          {hasQuestion && !isReturning && (
            <motion.div
              key="missed"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={smooth}
            >
              <MissedCard misses={today.missedDays} />
            </motion.div>
          )}
        </AnimatePresence>
        {/* Над карточками всегда не больше одного сообщения. */}
        {isReturning ? (
          <WelcomeBack hasStarted={progress.closed > 0} />
        ) : (
          !hasQuestion && <NewRecap />
        )}
        <div className={styles.grid}>
          <AnimatePresence initial={false} mode="popLayout">
            {ordered.map((habit) => (
              <HabitCard
                key={habit.id}
                habit={habit}
                date={today.date}
                shortcut={scheduled.indexOf(habit) + 1}
                isPaused={isPaused}
                isReturning={isReturning}
                isFolded={folded.includes(habit)}
              />
            ))}
          </AnimatePresence>
        </div>
        {others.length > 0 && (
          <section>
            <h2 className={styles.subtitle}>В другие дни</h2>
            <div className={styles.grid}>
              {others.map((habit) => (
                <HabitCard
                  key={habit.id}
                  habit={habit}
                  date={today.date}
                  isPaused={isPaused}
                />
              ))}
            </div>
          </section>
        )}
        <ArchiveLink count={today.archivedHabits.length} />
      </div>
    </div>
  );
}

function ArchiveLink({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <Link to="/archive" className={styles.archive}>
      Архив: {plural(count, 'привычка', 'привычки', 'привычек')}
    </Link>
  );
}
