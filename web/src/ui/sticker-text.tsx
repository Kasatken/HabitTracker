import styles from './sticker-text.module.css';

interface Props {
  children: string;
  /** brand — кислотная с чёрной обводкой, ink — чёрная. Белый край есть у обеих. */
  tone?: 'brand' | 'ink';
}

/** Плотная надпись, будто вырезанная ножницами. */
export function StickerText({ children, tone = 'ink' }: Props) {
  return (
    <span className={styles.sticker} data-tone={tone}>
      <span className={styles.size}>{children}</span>
      <svg aria-hidden>
        {['edge', 'outline', 'fill'].map((layer) => (
          <text key={layer} className={styles[layer]} y="50%">
            {children}
          </text>
        ))}
      </svg>
    </span>
  );
}
