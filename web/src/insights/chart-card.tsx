import type { ReactNode } from 'react';
import styles from './chart-card.module.css';

interface Props {
  title: string;
  /** Вывод словами: его должно хватить, чтобы не разбираться в графике. */
  summary: string;
  children?: ReactNode;
}

export function ChartCard({ title, summary, children }: Props) {
  return (
    <section className={styles.card}>
      <h2>{title}</h2>
      <p>{summary}</p>
      {children}
    </section>
  );
}
