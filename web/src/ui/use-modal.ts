import { type RefObject, useEffect } from 'react';

/** Открывает окно поверх страницы, а после закрытия возвращает фокус туда, где он был. */
export function useModal(dialog: RefObject<HTMLDialogElement | null>) {
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const element = dialog.current;
    element?.showModal();
    // Без этого браузер выделил бы крестик.
    element?.focus({ preventScroll: true });
    document.documentElement.style.overflow = 'hidden';

    return () => {
      document.documentElement.style.overflow = '';
      // Кнопка, открывшая окно, могла исчезнуть: тогда фокус получает страница.
      const target = previousFocus?.isConnected
        ? previousFocus
        : document.querySelector('main');
      target?.focus({ preventScroll: true });
    };
  }, [dialog]);
}
