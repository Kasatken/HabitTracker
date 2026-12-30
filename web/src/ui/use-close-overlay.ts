import { useLocation, useNavigate } from 'react-router';

/** Закрывает окно так же, как это сделала бы кнопка «Назад». */
export function useCloseOverlay(): () => void {
  const { key, pathname } = useLocation();
  const navigate = useNavigate();

  return () => {
    // У первой открытой страницы истории ещё нет, возвращаться некуда.
    if (key !== 'default') void navigate(-1);
    else {
      const page = pathname.startsWith('/insights') ? '/insights' : '/';
      void navigate(page, { replace: true });
    }
  };
}
