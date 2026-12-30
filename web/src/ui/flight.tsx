import { AnimatePresence, motion } from 'motion/react';
import styles from './flight.module.css';
import { createStore } from './store.ts';

interface Flight {
  id: number;
  color: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
}

export const FLIGHT_MS = 420;
const store = createStore<Flight[]>([]);
let nextId = 0;

/** Отправляет точку от нажатой кнопки к лицу дня, чтобы было видно, что изменилось. */
export function launchDot(source: Element) {
  const target = [...document.querySelectorAll('[data-flight-target]')].find(
    isOnScreen,
  );
  if (!target) return;

  const flight: Flight = {
    id: nextId++,
    color: getComputedStyle(source).getPropertyValue('--accent'),
    from: centerOf(source),
    to: centerOf(target),
  };
  store.set([...store.get(), flight]);
}

export function FlightLayer() {
  const flights = store.use();
  return (
    <div className={styles.layer} aria-hidden>
      <AnimatePresence>
        {flights.map(({ id, color, from, to }) => (
          <motion.i
            key={id}
            style={{ background: color }}
            initial={{ x: from.x, y: from.y, scale: 0.4 }}
            animate={{ x: to.x, y: to.y, scale: [0.4, 1.4, 0.7] }}
            exit={{ opacity: 0, transition: { duration: 0.08 } }}
            transition={{
              duration: FLIGHT_MS / 1000,
              // Разные кривые по осям превращают прямую в дугу.
              x: { duration: FLIGHT_MS / 1000, ease: [0.5, 0, 0.9, 0.6] },
              y: { duration: FLIGHT_MS / 1000, ease: [0.1, 0.5, 0.4, 1] },
            }}
            onAnimationComplete={() =>
              store.set(store.get().filter((flight) => flight.id !== id))
            }
          />
        ))}
      </AnimatePresence>
    </div>
  );
}

function centerOf(element: Element) {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}

function isOnScreen(element: Element) {
  const { top, bottom } = element.getBoundingClientRect();
  return bottom > 0 && top < window.innerHeight;
}
