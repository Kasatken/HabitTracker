import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './app.tsx';
import './styles.css';

// Сеть проверяем сами: телефон бывает в интернете, но вне Tailscale.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      networkMode: 'always',
      refetchOnReconnect: true,
    },
    mutations: { networkMode: 'always' },
  },
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const { pathname } = new URL(import.meta.url);
  void navigator.serviceWorker.register(`/service-worker.js?${pathname}`);
  // Первые данные пришли мимо него, поэтому запрашиваем их ещё раз и сохраняем.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    void queryClient.invalidateQueries();
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
);
