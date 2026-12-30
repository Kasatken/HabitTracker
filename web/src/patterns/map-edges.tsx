import type { HabitCard, MapEdge } from '@contract';
import { motion, useTransform } from 'motion/react';
import type { Offset } from './decision-map.tsx';
import styles from './decision-map.module.css';
import { connect, type Route, type Spot } from './map-layout.ts';
import type { Decision } from './simulate.ts';

export interface EdgeProps {
  edge: MapEdge;
  from: Spot;
  to: Spot;
  fromOffset: Offset;
  toOffset: Offset;
  route: Route;
  decision?: Decision;
  color?: HabitCard['color'];
  isFaded: boolean;
}

/** Стрелка от ранней привычки к поздней. */
export function EdgeLine(props: EdgeProps) {
  const { edge, decision, color, isFaded } = props;
  const shape = useShape(props);
  const line = useTransform(() => shape.get().line);
  const head = useTransform(() => shape.get().head);
  const strength = Math.abs(edge.rateIfDone - edge.rateIfSkipped);

  return (
    <motion.g
      className={styles.edge}
      data-color={color}
      data-decision={decision}
      initial={{ opacity: 0 }}
      animate={{ opacity: isFaded ? 0.25 : 1 }}
      transition={{ duration: 0.3, delay: isFaded ? 0 : 0.4 }}
    >
      <motion.path d={line} strokeWidth={3 + Math.min(strength, 70) / 12} />
      <motion.path d={head} className={styles.head} />
      {/* По активной связи бегут точки: видно, куда идёт влияние. */}
      {decision && <motion.path d={line} className={styles.flow} />}
    </motion.g>
  );
}

/** Подпись лежит поверх кругов, чтобы её ничто не закрывало. */
export function EdgeLabel(props: EdgeProps) {
  const { edge, isFaded } = props;
  const shape = useShape(props);
  const x = useTransform(() => shape.get().label.x);
  const y = useTransform(() => shape.get().label.y);

  return (
    <motion.g
      className={styles.label}
      style={{ x, y }}
      initial={{ opacity: 0 }}
      animate={{ opacity: isFaded ? 0 : 1 }}
      transition={{ duration: 0.3, delay: isFaded ? 0 : 0.5 }}
    >
      <rect x={-38} y={-14} width={76} height={28} rx={14} />
      <text textAnchor="middle" dominantBaseline="central">
        {edge.rateIfSkipped}→{edge.rateIfDone}%
      </text>
    </motion.g>
  );
}

/** Линия тянется за кругами, когда их двигают. */
function useShape({ from, to, fromOffset, toOffset, route }: EdgeProps) {
  return useTransform(() =>
    connect(
      {
        ...from,
        x: from.x + fromOffset.x.get(),
        y: from.y + fromOffset.y.get(),
      },
      { ...to, x: to.x + toOffset.x.get(), y: to.y + toOffset.y.get() },
      route,
    ),
  );
}
