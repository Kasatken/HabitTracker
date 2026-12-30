import {
  animate,
  AnimatePresence,
  motion,
  useAnimationControls,
  useReducedMotion,
  useSpring,
} from 'motion/react';
import { type RefObject, useEffect, useId, useRef, useState } from 'react';
import styles from './day-mascot.module.css';
import { lively } from './motion.ts';
import {
  createEye,
  createMouth,
  createOutline,
  FACES,
  mixOutlines,
  type Mood,
  toPath,
} from './shapes.ts';

const MAX_GAZE = 7;
const FACE_SCALE = 1.24;
const EYES = [-25, 25];
const SPARKS = Array.from({ length: 12 }, (_, index) => index * 30);
/** Три штриха у головы, как в комиксах. */
const DASHES = ['M80-90l10-18', 'M95-74l18-14', 'M104-54l20-6'];

interface Props {
  mood: Mood;
  /** При каждом изменении питомец радостно подпрыгивает. */
  beat?: number;
  /** Следит глазами за курсором или пальцем и отвечает на нажатие. */
  isLively?: boolean;
  onPoke?: () => void;
}

/** Питомец: форма, цвет и выражение показывают, как идёт день. */
export function DayMascot({ mood, beat = 0, isLively = false, onPoke }: Props) {
  const face = FACES[mood];
  const isReduced = useReducedMotion();
  const body = useAnimationControls();
  const [firstMood] = useState(mood);
  const lastBeat = useRef(beat);
  const root = useRef<HTMLDivElement>(null);
  const gaze = useGaze(root, isLively && !isReduced);
  const isExcited = mood === 'happy' || mood === 'proud';
  const isCelebrating = mood === 'proud' && firstMood !== 'proud';

  useEffect(() => {
    if (beat > lastBeat.current && !isReduced) {
      void body.start({
        scaleX: [1, 1.14, 0.94, 1],
        scaleY: [1, 0.84, 1.1, 1],
        transition: { duration: 0.5 },
      });
    }
    lastBeat.current = beat;
  }, [beat, body, isReduced]);

  function poke() {
    if (!isLively) return;
    onPoke?.();
    if (isReduced) return;
    void body.start({
      scale: [1, 0.9, 1.08, 1],
      rotate: [0, -9, 7, 0],
      transition: { duration: 0.6 },
    });
  }

  return (
    <div ref={root} className={styles.mascot} onPointerDown={poke} aria-hidden>
      <AnimatePresence>
        {isCelebrating && !isReduced && <Sparks key="sparks" />}
      </AnimatePresence>
      <motion.svg viewBox="-120 -120 240 240" animate={body}>
        <motion.g
          initial={false}
          animate={{ color: face.color }}
          transition={{ duration: 0.4 }}
        >
          <Body mood={mood} />
          <motion.g style={{ x: gaze.x, y: gaze.y, scale: FACE_SCALE }}>
            <Eyes open={face.eyesOpen} brows={face.brows} />
            <motion.path
              className={styles.mouth}
              initial={false}
              animate={{ d: createMouth(face.smile) }}
              transition={lively}
            />
          </motion.g>
        </motion.g>
        <AnimatePresence>
          {isExcited &&
            DASHES.map((path, index) => (
              <motion.path
                key={path}
                d={path}
                className={styles.dash}
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, delay: 0.3 + index * 0.07 }}
              />
            ))}
        </AnimatePresence>
      </motion.svg>
    </div>
  );
}

/** Скучающие глаза с тяжёлым веком и очки. */
function Eyes({ open, brows }: { open: number; brows: number }) {
  const clip = useId();
  const { white, lid } = createEye(open);

  return (
    <>
      <clipPath id={clip}>
        <motion.path
          initial={false}
          animate={{ d: white }}
          transition={lively}
        />
      </clipPath>
      {EYES.map((x) => (
        <g key={x} transform={`translate(${x} -8)`}>
          <g className={styles.eye}>
            <motion.path
              className={styles.white}
              initial={false}
              animate={{ d: white }}
              transition={lively}
            />
            <g clipPath={`url(#${clip})`}>
              <circle cx={x < 0 ? 3 : -3} cy="3" r="9" />
              <circle cx={x < 0 ? 0 : -6} cy="-1" r="3" fill="#fff" />
            </g>
            <motion.path
              className={styles.lid}
              initial={false}
              animate={{ d: lid }}
              transition={lively}
            />
          </g>
          <motion.path
            className={styles.brow}
            d={x < 0 ? 'M-15-30Q0-38 13-32' : 'M-13-32Q0-38 15-30'}
            initial={false}
            animate={{ y: 4 - brows * 9 }}
            transition={lively}
          />
          <rect
            className={styles.glasses}
            x="-22"
            y="-20"
            width="44"
            height="40"
            rx="15"
          />
        </g>
      ))}
      <path className={styles.glasses} d="M-4-12Q0-16 4-12" />
    </>
  );
}

/** Насколько лицо сдвинуто в сторону последнего касания. */
function useGaze(root: RefObject<HTMLElement | null>, isOn: boolean) {
  const x = useSpring(0, { stiffness: 160, damping: 20 });
  const y = useSpring(0, { stiffness: 160, damping: 20 });

  useEffect(() => {
    if (!isOn) return;
    function look(event: PointerEvent) {
      const rect = root.current?.getBoundingClientRect();
      if (!rect) return;
      const dx = event.clientX - (rect.left + rect.width / 2);
      const dy = event.clientY - (rect.top + rect.height / 2);
      const distance = Math.hypot(dx, dy) || 1;
      const strength = Math.min(distance / 200, 1) * MAX_GAZE;
      x.set((dx / distance) * strength);
      y.set((dy / distance) * strength);
    }
    window.addEventListener('pointermove', look);
    window.addEventListener('pointerdown', look);
    return () => {
      window.removeEventListener('pointermove', look);
      window.removeEventListener('pointerdown', look);
    };
  }, [root, isOn, x, y]);

  return { x, y };
}

/** Тело-наклейка. Контур начинает движение с того места, где он сейчас, даже посреди анимации. */
function Body({ mood }: { mood: Mood }) {
  const isReduced = useReducedMotion();
  const root = useRef<SVGGElement>(null);
  const [firstOutline] = useState(() => createOutline(mood));
  const points = useRef(firstOutline);

  useEffect(() => {
    const from = points.current;
    const to = createOutline(mood);

    function draw(progress: number) {
      points.current = mixOutlines(from, to, progress);
      const path = toPath(points.current);
      root.current
        ?.querySelectorAll('path')
        .forEach((element) => element.setAttribute('d', path));
    }

    const animation = animate(0, 1, {
      ...(isReduced ? { duration: 0 } : { ...lively, duration: 0.8 }),
      onUpdate: draw,
    });
    return () => animation.stop();
  }, [mood, isReduced]);

  const path = toPath(firstOutline);
  return (
    <g ref={root}>
      <path d={path} className={styles.sticker} />
      <path d={path} className={styles.body} />
    </g>
  );
}

function Sparks() {
  return (
    <motion.div
      className={styles.sparks}
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      {SPARKS.map((angle, index) => (
        <span key={angle} style={{ rotate: `${angle}deg` }}>
          <motion.i
            initial={{ y: 0, scale: 0 }}
            animate={{ y: [0, -46, -58], scale: [0, 1, 0] }}
            transition={{ duration: 0.9, delay: 0.25 + (index % 3) * 0.05 }}
          />
        </span>
      ))}
    </motion.div>
  );
}
