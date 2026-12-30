import { CaretRightIcon } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import { lively } from './motion.ts';
import styles from './speech-bubble.module.css';

interface Props {
  text: string;
  /** Если передан, пузырь становится кнопкой. */
  onClick?: () => void;
}

/** Реплика питомца. Новая фраза сменяет старую хлопком. */
export function SpeechBubble({ text, onClick }: Props) {
  const bubble = {
    className: styles.bubble,
    initial: { opacity: 0, scale: 0.6 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 0.8, transition: { duration: 0.12 } },
    transition: lively,
  };

  return (
    <AnimatePresence initial={false} mode="wait">
      {onClick ? (
        <motion.button key={text} type="button" onClick={onClick} {...bubble}>
          <span>{text}</span>
          <CaretRightIcon size={16} weight="bold" aria-hidden />
        </motion.button>
      ) : (
        <motion.p key={text} {...bubble}>
          {text}
        </motion.p>
      )}
    </AnimatePresence>
  );
}
