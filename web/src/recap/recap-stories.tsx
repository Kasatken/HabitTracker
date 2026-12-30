import type { Day, ForecastDay, HabitCard, WeekRecap } from '@contract';
import { XIcon } from '@phosphor-icons/react';
import { AnimatePresence, motion, type PanInfo } from 'motion/react';
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useBehavior, useToday, useWeekRecap } from '../api/queries.ts';
import { smooth } from '../ui/motion.ts';
import { FACES } from '../ui/shapes.ts';
import { useModal } from '../ui/use-modal.ts';
import { seenWeek } from './recap-banner.tsx';
import styles from './recap-stories.module.css';
import {
  AheadSlide,
  chooseMood,
  DaysSlide,
  FreshStartSlide,
  HabitsSlide,
  MinimumSlide,
  ScoreSlide,
} from './slides.tsx';

interface Slide {
  id: string;
  color: string;
  content: ReactNode;
}

const SWIPE_DISTANCE = 60;

/** Новый кадр приезжает с той стороны, куда листают. */
const slideMotion = {
  enter: (side: number) => ({ x: `${side * 40}%`, opacity: 0 }),
  shown: { x: 0, opacity: 1 },
  leave: (side: number) => ({ x: `${side * -40}%`, opacity: 0 }),
};

/** Итоги недели в виде историй: листаются нажатием, свайпом и стрелками. */
export function RecapStories({ onClose }: { onClose: () => void }) {
  const { data: recap } = useWeekRecap();
  const { data: today } = useToday();
  const { data: behavior, isPending } = useBehavior();
  if (!recap || !today || isPending) return null;

  return (
    <Stories
      slides={createSlides(recap, today.habits, today.date, behavior?.forecast)}
      week={recap.firstDay}
      onClose={onClose}
    />
  );
}

function createSlides(
  recap: WeekRecap,
  habits: HabitCard[],
  today: Day,
  forecast: ForecastDay[] | null | undefined,
): Slide[] {
  // Пустая неделя не повод показывать пять экранов с нулями.
  if (recap.closedFull + recap.closedMinimum === 0) {
    return [{ id: 'fresh', color: '#5fe06a', content: <FreshStartSlide /> }];
  }

  const slides: Slide[] = [
    {
      id: 'score',
      color: FACES[chooseMood(recap.consistency)].color,
      content: <ScoreSlide recap={recap} />,
    },
    { id: 'days', color: '#5cb8f0', content: <DaysSlide recap={recap} /> },
    {
      id: 'habits',
      color: '#ff7a2f',
      content: <HabitsSlide recap={recap} habits={habits} />,
    },
  ];
  if (recap.closedMinimum > 0) {
    slides.push({
      id: 'minimum',
      color: '#ffc928',
      content: <MinimumSlide recap={recap} />,
    });
  }
  if (forecast) {
    slides.push({
      id: 'ahead',
      color: '#9a8cff',
      content: <AheadSlide forecast={forecast} habits={habits} today={today} />,
    });
  }
  return slides;
}

interface StoriesProps {
  slides: Slide[];
  week: Day;
  onClose: () => void;
}

function Stories({ slides, week, onClose }: StoriesProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [{ index, side }, setPosition] = useState({ index: 0, side: 1 });
  const slide = slides[index]!;
  const isLast = index === slides.length - 1;

  useModal(dialog);
  useEffect(() => seenWeek.set(week), [week]);

  function move(step: 1 | -1) {
    if (step === 1 && isLast) onClose();
    else if (index + step >= 0)
      setPosition({ index: index + step, side: step });
  }

  function moveBySwipe(_event: unknown, { offset }: PanInfo) {
    if (offset.x < -SWIPE_DISTANCE) move(1);
    if (offset.x > SWIPE_DISTANCE) move(-1);
  }

  function moveByKey(event: KeyboardEvent) {
    if (event.key === 'ArrowRight') move(1);
    if (event.key === 'ArrowLeft') move(-1);
  }

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      tabIndex={-1}
      aria-label="Итоги недели"
      onKeyDown={moveByKey}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <motion.div
        className={styles.stage}
        style={{ '--mood': slide.color } as CSSProperties}
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.94 }}
        transition={smooth}
      >
        <header className={styles.header}>
          <span className={styles.steps} aria-hidden>
            {slides.map(({ id }, position) => (
              <i key={id}>
                <motion.b
                  initial={false}
                  animate={{ scaleX: position <= index ? 1 : 0 }}
                  transition={smooth}
                />
              </i>
            ))}
          </span>
          <button
            type="button"
            className={styles.close}
            aria-label="Закрыть"
            onClick={onClose}
          >
            <XIcon size={18} weight="bold" />
          </button>
        </header>

        <div className={styles.slides}>
          <AnimatePresence initial={false} mode="popLayout" custom={side}>
            <motion.div
              key={slide.id}
              className={styles.slide}
              custom={side}
              variants={slideMotion}
              initial="enter"
              animate="shown"
              exit="leave"
              transition={smooth}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.3}
              onDragEnd={moveBySwipe}
              aria-live="polite"
            >
              {slide.content}
            </motion.div>
          </AnimatePresence>
        </div>

        <footer className={styles.footer}>
          {index > 0 && (
            <button
              type="button"
              className={styles.back}
              onClick={() => move(-1)}
            >
              Назад
            </button>
          )}
          <button type="button" className={styles.next} onClick={() => move(1)}>
            {isLast ? 'Готово' : 'Дальше'}
          </button>
        </footer>
      </motion.div>
    </dialog>
  );
}
