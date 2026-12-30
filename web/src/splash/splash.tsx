import { motion, type Transition } from 'motion/react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useToday } from '../api/queries.ts';
import { readProgress } from '../today/progress.ts';
import { DayMascot } from '../ui/day-mascot.tsx';
import { StickerText } from '../ui/sticker-text.tsx';
import { nameEpisode } from './episode.ts';
import { finishIntro } from './intro.ts';
import styles from './splash.module.css';

/** Монтаж идёт «в долю»: каждый удар — новый кадр. */
const BEAT = 0.2;
const PLAY_MS = 2500;
const LEAVE_MS = 520;
const FONT_WAIT_MS = 700;

const slam: Transition = { type: 'spring', bounce: 0.45, duration: 0.42 };
const leave: Transition = { duration: 0.2, ease: [0.6, 0, 0.9, 0.4] };

interface Landing {
  x: number;
  y: number;
  scale: number;
}

/** Заставка дня в духе титров ситкома. Нажатие сразу ведёт в трекер. */
export function Splash() {
  const { data: today } = useToday();
  const mascot = useRef<HTMLDivElement>(null);
  const isFontReady = useDisplayFont();
  const [landing, setLanding] = useState<Landing | null>(null);
  const isLeaving = landing !== null;

  useEffect(() => {
    if (!isFontReady || isLeaving) return;
    const timer = setTimeout(
      () => setLanding(findLanding(mascot.current)),
      PLAY_MS,
    );
    return () => clearTimeout(timer);
  }, [isFontReady, isLeaving]);

  useEffect(() => {
    if (!isLeaving) return;
    const timer = setTimeout(finishIntro, LEAVE_MS);
    return () => clearTimeout(timer);
  }, [isLeaving]);

  // Пока питомец летит на своё место, он принимает настоящее настроение дня.
  const isPaused = today?.freezes.days.some((day) => day.date === today.date);
  const mood =
    isLeaving && today
      ? readProgress(today, Boolean(isPaused)).mood
      : 'started';

  return (
    <button
      type="button"
      className={styles.splash}
      aria-label="Пропустить заставку"
      onClick={() => setLanding(findLanding(mascot.current))}
    >
      <motion.span
        className={styles.backdrop}
        animate={{ opacity: isLeaving ? 0 : 1 }}
        // Сначала улетают наклейки, потом открывается трекер.
        transition={{ duration: 0.24, delay: isLeaving ? 0.26 : 0 }}
      />
      {isFontReady && (
        <motion.span
          className={styles.scene}
          animate={{ x: [0, -9, 7, -4, 0], y: [0, 5, -4, 2, 0] }}
          transition={{ duration: 0.3, delay: BEAT * 3 + 0.08 }}
        >
          <motion.span
            className={styles.band}
            initial={{ x: '-105%' }}
            animate={{ x: isLeaving ? '105%' : 0 }}
            transition={
              isLeaving ? leave : { duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }
            }
          />
          <span className={styles.lettering}>
            <Sticker
              name="first"
              beat={1}
              from={{ x: -160, rotate: -30 }}
              isLeaving={isLeaving}
            >
              <StickerText tone="brand">сделай</StickerText>
            </Sticker>
            <Sticker
              name="second"
              beat={2}
              from={{ x: 180, rotate: 24 }}
              isLeaving={isLeaving}
            >
              <StickerText>хотя бы</StickerText>
            </Sticker>
            <Sticker
              name="third"
              beat={3}
              from={{ y: -40, scale: 2.4 }}
              isLeaving={isLeaving}
            >
              <StickerText>минимум</StickerText>
            </Sticker>
            <Sticker
              name="marks"
              beat={4}
              from={{ scale: 0, rotate: -50 }}
              isLeaving={isLeaving}
            >
              <StickerText tone="brand">!!</StickerText>
            </Sticker>
            <motion.span
              className={styles.mascot}
              initial={{ y: 90, scale: 0.3, opacity: 0 }}
              animate={{ x: 0, y: 0, scale: 1, ...landing, opacity: 1 }}
              transition={
                isLeaving
                  ? { type: 'spring', bounce: 0.15, duration: 0.5 }
                  : { ...slam, delay: BEAT * 4 }
              }
            >
              <span ref={mascot}>
                <DayMascot mood={mood} />
              </span>
            </motion.span>
          </span>
          {today && (
            <motion.span
              className={styles.episode}
              initial={{ y: 60, opacity: 0, rotate: 3 }}
              animate={
                isLeaving
                  ? { y: 220, opacity: 0, rotate: 6 }
                  : { y: 0, opacity: 1, rotate: -1.5 }
              }
              transition={isLeaving ? leave : { ...slam, delay: BEAT * 5.5 }}
            >
              <span className={styles.number}>
                <StickerText tone="brand">
                  {`серия ${today.dayNumber}`}
                </StickerText>
              </span>
              {nameEpisode(today)}
            </motion.span>
          )}
        </motion.span>
      )}
    </button>
  );
}

interface StickerProps {
  name: keyof typeof EXITS;
  /** На каком ударе наклейка прилетает. */
  beat: number;
  from: { x?: number; y?: number; scale?: number; rotate?: number };
  isLeaving: boolean;
  children: ReactNode;
}

/** Каждая строка уезжает за свой край экрана, поэтому они не пересекаются. */
const EXITS = {
  first: () => ({ x: -innerWidth }),
  second: () => ({ x: innerWidth }),
  third: () => ({ x: -innerWidth }),
  marks: () => ({ scale: 0 }),
};

/** Наклейка влетает на своём ударе, слегка дрожит и улетает. */
function Sticker({ name, beat, from, isLeaving, children }: StickerProps) {
  const start = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 0, ...from };
  return (
    <motion.span
      className={styles[name]}
      initial={start}
      animate={{
        x: 0,
        y: 0,
        scale: 1,
        rotate: 0,
        opacity: 1,
        ...(isLeaving && EXITS[name]()),
      }}
      transition={
        isLeaving
          ? { ...leave, delay: (4 - beat) * 0.02 }
          : {
              ...slam,
              delay: BEAT * beat,
              opacity: { delay: BEAT * beat, duration: 0.05 },
            }
      }
    >
      <span className={styles.jitter}>{children}</span>
    </motion.span>
  );
}

/** Куда приземлиться: на место питомца главного экрана. */
function findLanding(mascot: HTMLElement | null): Landing {
  const target = document.querySelector('main [data-flight-target]');
  if (!mascot || !target) return { x: 0, y: 0, scale: 0 };
  const from = mascot.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  return {
    x: to.left + to.width / 2 - (from.left + from.width / 2),
    y: to.top + to.height / 2 - (from.top + from.height / 2),
    scale: to.width / from.width,
  };
}

/** Надписи без своего шрифта теряют смысл, поэтому немного ждём его загрузки. */
function useDisplayFont(): boolean {
  const [isReady, setReady] = useState(false);
  useEffect(() => {
    const timeout = new Promise((resolve) => setTimeout(resolve, FONT_WAIT_MS));
    const font = document.fonts.load('900 1em "Montserrat Alternates"', 'ж!');
    void Promise.race([font, timeout]).then(() => setReady(true));
  }, []);
  return isReady;
}
