import { XIcon } from '@phosphor-icons/react';
import {
  motion,
  type PanInfo,
  useDragControls,
  useReducedMotion,
} from 'motion/react';
import { type ReactNode, useRef } from 'react';
import { smooth } from './motion.ts';
import styles from './sheet.module.css';
import { useModal } from './use-modal.ts';

interface Props {
  title: ReactNode;
  /** Название для программ чтения с экрана. */
  label: string;
  color?: string;
  /** Если передан, окно вырастает из элемента с таким же layoutId. */
  growsFrom?: string;
  onClose: () => void;
  children: ReactNode;
}

const CLOSE_DISTANCE = 120;
const CLOSE_VELOCITY = 500;

/** transform целиком анимирует видеокарта, поэтому занятый процессор въезду не мешает. */
const slide = {
  initial: { transform: 'translateY(100dvh)' },
  animate: { transform: 'translateY(0dvh)' },
  exit: { transform: 'translateY(100dvh)' },
};

/** Для тех, кто просил систему меньше двигаться. */
const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
};

/** Окно поверх страницы. Закрывается крестиком, Esc, нажатием мимо и смахиванием вниз. */
export function Sheet({
  title,
  label,
  color,
  growsFrom,
  onClose,
  children,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useDragControls();
  const isReduced = useReducedMotion();

  useModal(dialog);

  /**
   * Поле получает фокус только после въезда, чтобы ничего не дёрнулось.
   * На телефоне не трогаем: клавиатура закрыла бы половину формы.
   */
  function focusField() {
    const field =
      dialog.current?.querySelector<HTMLElement>('[data-autofocus]');
    if (window.matchMedia('(pointer: fine)').matches) {
      field?.focus({ preventScroll: true });
    }
  }

  function closeAfterSwipe(_event: unknown, { offset, velocity }: PanInfo) {
    if (offset.y > CLOSE_DISTANCE || velocity.y > CLOSE_VELOCITY) onClose();
  }

  const contentMotion = {
    // Содержимое появляется, когда фон уже почти занял своё место.
    initial: { opacity: growsFrom ? 0 : 1 },
    animate: { opacity: 1, transition: { duration: 0.2, delay: 0.14 } },
    exit: growsFrom && { opacity: 0, transition: { duration: 0.1 } },
    // А когда догружаются подробности, оно едет вверх вместе с фоном.
    layout: growsFrom ? ('position' as const) : false,
    transition: smooth,
  };

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      tabIndex={-1}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <motion.div
        className={styles.scrim}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
        onClick={onClose}
      />
      <motion.div
        className={styles.slide}
        {...(!growsFrom && (isReduced ? fade : slide))}
        transition={smooth}
        onAnimationComplete={focusField}
      >
        <motion.section
          className={styles.panel}
          data-color={color}
          drag="y"
          dragListener={false}
          dragControls={drag}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0.05, bottom: 0.9 }}
          onDragEnd={closeAfterSwipe}
        >
          <motion.div
            layoutId={growsFrom}
            layoutCrossfade={false}
            className={styles.background}
            style={{ borderRadius: 32 }}
            transition={smooth}
          />
          <motion.header
            className={styles.header}
            onPointerDown={(event) => drag.start(event)}
            {...contentMotion}
          >
            <h2 className={styles.title}>{title}</h2>
            <button
              type="button"
              className={styles.close}
              aria-label="Закрыть"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={onClose}
            >
              <XIcon size={18} weight="bold" />
            </button>
          </motion.header>
          <motion.div className={styles.content} {...contentMotion}>
            {children}
          </motion.div>
        </motion.section>
      </motion.div>
    </dialog>
  );
}
