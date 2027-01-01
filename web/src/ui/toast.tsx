import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { smooth } from './motion.ts';
import { createStore } from './store.ts';
import styles from './toast.module.css';

interface Toast {
  text: string;
  action?: { label: string; onClick: () => void };
}

const VISIBLE_MS = 5000;
const store = createStore<Toast | null>(null);

export const showToast = store.set;

export function ToastArea() {
  const toast = store.use();
  const area = useRef<HTMLDivElement>(null);

  // Поверх открытого окна виден только тот popover, который показали после него.
  useLayoutEffect(() => {
    if (!toast) return;
    area.current?.hidePopover();
    area.current?.showPopover();
  }, [toast]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => showToast(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <div ref={area} popover="manual" className={styles.area} role="status">
      <AnimatePresence mode="popLayout">
        {toast && (
          <motion.div
            key={toast.text}
            className={styles.toast}
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={smooth}
          >
            <span>{toast.text}</span>
            {toast.action && (
              <button
                type="button"
                className={styles.action}
                onClick={() => {
                  toast.action?.onClick();
                  showToast(null);
                }}
              >
                {toast.action.label}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
