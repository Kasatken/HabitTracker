import { useLocation, useNavigate } from 'react-router';

/** Закрывает окно так же, как это сделала бы кнопка «Назад». */
export function useCloseOverlay(): () => void {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  return () => {
    // Окно уже уезжает: второе нажатие увело бы дальше, чем нужно.
    if (window.location.pathname !== pathname) return;

    // У первой открытой страницы истории ещё нет, возвращаться некуда.
    const { idx = 0 } = (window.history.state ?? {}) as { idx?: number };
    if (idx > 0) void navigate(-1);
    else {
      const page = pathname.startsWith('/insights') ? '/insights' : '/';
      void navigate(page, { replace: true });
    }
  };
}
