import type { InsightsView } from '@contract';
import { motion } from 'motion/react';
import { smooth } from '../ui/motion.ts';
import { MISS_REASONS } from '../ui/reasons.ts';
import { ChartCard } from './chart-card.tsx';
import styles from './miss-reasons.module.css';

export function MissReasons({
  reasons,
}: {
  reasons: InsightsView['missReasons'];
}) {
  const total = reasons.reduce((sum, { count }) => sum + count, 0);
  const rows = reasons.flatMap(({ reason, count }) => {
    const info = MISS_REASONS.find((item) => item.reason === reason);
    return info ? [{ ...info, share: Math.round((count / total) * 100) }] : [];
  });
  const leaders = rows.filter((row) => row.share === rows[0]?.share);
  const summary = `Чаще всего: ${leaders.map((row) => row.label.toLowerCase()).join(', ')}.`;

  return (
    <ChartCard title="Что мешает" summary={summary}>
      <ul className={styles.reasons}>
        {rows.map(({ reason, label, icon: Icon, share }) => (
          <li key={reason}>
            <Icon size={20} weight="fill" aria-hidden />
            <span>{label}</span>
            <strong>{share}%</strong>
            <span className={styles.track}>
              <motion.i
                initial={{ scaleX: 0 }}
                animate={{ scaleX: share / 100 }}
                transition={smooth}
              />
            </span>
          </li>
        ))}
      </ul>
    </ChartCard>
  );
}
