import type { TodayView } from '@contract';
import { AnimatePresence, motion, useInView } from 'motion/react';
import { type CSSProperties, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  useBehavior,
  useTelegram,
  useToday,
  useWeekRecap,
} from '../api/queries.ts';
import { RecapBanner, useNewRecap } from '../recap/recap-banner.tsx';
import { plural } from '../ui/dates.ts';
import { unfold } from '../ui/motion.ts';
import { FACES } from '../ui/shapes.ts';
import { StatusScreen } from '../ui/status-screen.tsx';
import { DayWork } from '../work/day-work.tsx';
import { DayNote } from './day-note.tsx';
import { DaySummary, viewSetting } from './day-summary.tsx';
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
import { useShortcuts } from './use-shortcuts.ts';
import { WelcomeBack } from './welcome-back.tsx';

export function TodayPage() {
  const { data: today, error, refetch } = useToday();
  // Запрашиваем сразу, чтобы итоги и реплика питомца не появлялись с опозданием.
  useWeekRecap();
  useBehavior();

  if (!today)
    return <StatusScreen error={error} onRetry={() => void refetch()} />;

  if (today.habits.length > 0) return <HabitBoard today={today} />;
  return (
    <>
      <FirstHabit />
      <MoreLinks archived={today.archivedHabits.length} />
    </>
  );
}

function HabitBoard({ today }: { today: TodayView }) {
  const isPaused = today.freezes.days.some((day) => day.date === today.date);
  const scheduled = today.habits.filter((habit) => habit.isScheduledToday);
  const others = today.habits.filter((habit) => !habit.isScheduledToday);
  const hasQuestion = today.missedDays.length > 0;
  const newRecap = useNewRecap();
  const progress = useArrivingProgress(readProgress(today, isPaused));
  const mascot = useRef<HTMLDivElement>(null);
  const isMascotVisible = useInView(mascot, { initial: true });
  const isReturning = isAfterBreak(today);
  const folded = useFoldedHabits(scheduled);
  const isList = viewSetting.use() === 'list';
  const [view, setView] = useState({ isList, isSwitched: false });
  if (view.isList !== isList) setView({ isList, isSwitched: true });
  // С новым ключом карточки собираются заново: иначе текст растягивался бы вместе с ними.
  const grid = {
    className: styles.grid,
    'data-list': isList || undefined,
    'data-switched': view.isSwitched || undefined,
  };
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
        {/* Над карточками всегда не больше одного сообщения. */}
        {isReturning && <WelcomeBack hasStarted={progress.closed > 0} />}
        <AnimatePresence initial={false}>
          {!isReturning && hasQuestion && (
            <motion.div key="missed" {...unfold}>
              <MissedCard misses={today.missedDays} />
            </motion.div>
          )}
          {!isReturning && !hasQuestion && newRecap && (
            <motion.div key="recap" {...unfold}>
              <RecapBanner recap={newRecap} to="/recap" />
            </motion.div>
          )}
        </AnimatePresence>
        <div key={String(isList)} {...grid}>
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
                isRow={isList}
              />
            ))}
          </AnimatePresence>
        </div>
        {others.length > 0 && (
          <section>
            <h2 className={styles.subtitle}>В другие дни</h2>
            <div key={String(isList)} {...grid}>
              {others.map((habit) => (
                <HabitCard
                  key={habit.id}
                  habit={habit}
                  date={today.date}
                  isPaused={isPaused}
                  isRow={isList}
                />
              ))}
            </div>
          </section>
        )}
        <DayWork />
        <DayNote date={today.date} note={today.note} />
        <MoreLinks archived={today.archivedHabits.length} />
      </div>
    </div>
  );
}

/** То, что нужно редко, лежит внизу одной строкой. */
function MoreLinks({ archived }: { archived: number }) {
  const { data: telegram } = useTelegram();
  return (
    <nav className={styles.more} aria-label="Ещё">
      <Link to="/connectors">Коннекторы</Link>
      {/* Без запущенного бота подключать нечего. */}
      {telegram?.botName && <Link to="/telegram">Telegram-бот</Link>}
      <Link to="/support">Личное</Link>
      <ArchiveLink count={archived} />
    </nav>
  );
}

function ArchiveLink({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <Link to="/archive">
      Архив: {plural(count, 'привычка', 'привычки', 'привычек')}
    </Link>
  );
}
