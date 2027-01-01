import type { HabitCard, MapNode } from '@contract';
import { motion, type MotionStyle } from 'motion/react';
import { useRef } from 'react';
import { HabitIcon } from '../habits/habit-icon.tsx';
import { formatMinute } from '../ui/dates.ts';
import { lively } from '../ui/motion.ts';
import { RollingNumber } from '../ui/rolling-number.tsx';
import type { Offset } from './decision-map.tsx';
import styles from './decision-map.module.css';
import type { Spot } from './map-layout.ts';
import type { Decision } from './simulate.ts';

interface Props {
  node: MapNode;
  habit: HabitCard;
  index: number;
  spot: Spot;
  offset: Offset;
  chance: number | null;
  usualChance: number | null;
  decision?: Decision;
  /** Привычка уже сделана сегодня. */
  isFact: boolean;
  isSelected: boolean;
  onToggle: () => void;
}

/** Привычка на карте. Круг можно оттянуть, он вернётся на место. */
export function MapNodeButton({
  node,
  habit,
  index,
  spot,
  offset,
  chance,
  usualChance,
  decision,
  isFact,
  isSelected,
  onToggle,
}: Props) {
  const wasDragged = useRef(false);
  const percent = chance === null ? null : Math.round(chance * 100);
  const change =
    percent === null || usualChance === null
      ? 0
      : percent - Math.round(usualChance * 100);
  const time =
    node.usualMinute === null ? null : `в ${formatMinute(node.usualMinute)}`;
  const state = describeState(decision, isFact);

  return (
    <motion.li
      className={styles.node}
      data-color={habit.color}
      data-decision={decision}
      style={
        {
          left: spot.x,
          top: spot.y,
          x: offset.x,
          y: offset.y,
          '--radius': `${spot.radius}px`,
        } as MotionStyle
      }
      initial={{ opacity: 0, scale: 0.4 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ ...lively, delay: index * 0.05 }}
      drag
      dragSnapToOrigin
      dragMomentum={false}
      dragElastic={0.5}
      dragConstraints={{ top: 0, bottom: 0, left: 0, right: 0 }}
      onDragStart={() => {
        wasDragged.current = true;
      }}
      onDragEnd={() => {
        // Круг отпустили мимо: нажатия не будет, а следующее не должно пропасть.
        wasDragged.current = false;
      }}
    >
      <motion.button
        type="button"
        className={styles.circle}
        aria-expanded={isSelected}
        whileTap={{ scale: 0.92 }}
        onClick={() => {
          if (!wasDragged.current) onToggle();
          wasDragged.current = false;
        }}
      >
        <svg viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="50" r="46" />
          <motion.circle
            cx="50"
            cy="50"
            r="46"
            className={styles.chance}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: chance ?? 0 }}
            transition={{ ...lively, delay: decision ? 0 : 0.2 }}
          />
        </svg>
        <HabitIcon name={habit.icon} size={spot.radius * 0.85} />
        <span className="visually-hidden">
          {[
            habit.title,
            time && `обычно ${time}`,
            state ??
              (percent === null ? 'ещё нет отметок' : `шанс ${percent}%`),
          ]
            .filter(Boolean)
            .join(', ')}
        </span>
      </motion.button>
      <span className={styles.caption} aria-hidden>
        <span className={styles.name}>{habit.title}</span>
        <span className={styles.numbers}>
          {state ??
            (percent !== null && (
              <span>
                <RollingNumber value={percent} />%
              </span>
            ))}
          {!state && change !== 0 && (
            <em data-worse={change < 0 || undefined}>
              {change > 0 ? '+' : '−'}
              {Math.abs(change)}
            </em>
          )}
        </span>
      </span>
    </motion.li>
  );
}

function describeState(decision: Decision | undefined, isFact: boolean) {
  if (isFact) return 'сделано';
  if (decision === 'done') return 'сделаю';
  return decision === 'skipped' ? 'пропущу' : null;
}
