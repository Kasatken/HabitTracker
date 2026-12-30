import {
  CalendarCheckIcon,
  ChartLineUpIcon,
  GraphIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import { memo, useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import styles from './app.module.css';
import { InsightsPage } from './insights/insights-page.tsx';
import { PatternsPage } from './patterns/patterns-page.tsx';
import { RecapStories } from './recap/recap-stories.tsx';
import { intro } from './splash/intro.ts';
import { Splash } from './splash/splash.tsx';
import { TodayPage } from './today/today-page.tsx';
import { Announcer } from './ui/announcer.tsx';
import { FlightLayer } from './ui/flight.tsx';
import { smooth } from './ui/motion.ts';
import { ToastArea } from './ui/toast.tsx';
import { useCloseOverlay } from './ui/use-close-overlay.ts';

const TABS = [
  {
    path: '/',
    label: 'Сегодня',
    icon: CalendarCheckIcon,
    Page: memo(TodayPage),
  },
  {
    path: '/insights',
    label: 'Аналитика',
    icon: ChartLineUpIcon,
    Page: memo(InsightsPage),
  },
  {
    path: '/patterns',
    label: 'Паттерны',
    icon: GraphIcon,
    Page: memo(PatternsPage),
  },
];

/** Страница уезжает в сторону своей вкладки, новая приезжает с противоположной. */
const pageMotion = {
  enter: (side: number) => ({ x: side * 60, opacity: 0 }),
  shown: { x: 0, opacity: 1 },
  leave: (side: number) => ({ x: side * -60, opacity: 0 }),
};

export function App() {
  const { pathname } = useLocation();
  const closeOverlay = useCloseOverlay();
  const tab = Math.max(
    TABS.findIndex(({ path }) => path !== '/' && pathname.startsWith(path)),
    0,
  );
  const { Page } = TABS[tab]!;
  const [shown, setShown] = useState({ tab, side: 1 });
  if (shown.tab !== tab) setShown({ tab, side: tab > shown.tab ? 1 : -1 });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  return (
    <>
      <AnimatePresence initial={false} mode="popLayout" custom={shown.side}>
        <motion.main
          key={tab}
          className={styles.page}
          tabIndex={-1}
          custom={shown.side}
          variants={pageMotion}
          initial="enter"
          animate="shown"
          exit="leave"
          transition={smooth}
        >
          <Page />
        </motion.main>
      </AnimatePresence>
      <Navigation activeTab={tab} />
      <AnimatePresence>
        {pathname.endsWith('/recap') && (
          <RecapStories key="recap" onClose={closeOverlay} />
        )}
      </AnimatePresence>
      <FlightLayer />
      <ToastArea />
      <Announcer />
      {intro.use() && <Splash />}
    </>
  );
}

function Navigation({ activeTab }: { activeTab: number }) {
  return (
    <nav className={styles.navigation} aria-label="Разделы">
      <div className={styles.tabs}>
        {TABS.map(({ path, label, icon: Icon }, index) => {
          const isActive = index === activeTab;
          return (
            <NavLink
              key={path}
              to={path}
              className={styles.tab}
              aria-current={isActive ? 'page' : undefined}
            >
              {isActive && (
                <motion.span
                  layoutId="active-tab"
                  className={styles.activeTab}
                  style={{ borderRadius: 26 }}
                  transition={smooth}
                />
              )}
              <Icon size={22} weight={isActive ? 'fill' : 'regular'} />
              <span>{label}</span>
            </NavLink>
          );
        })}
      </div>
      <NavLink
        to="/habits/new"
        className={styles.add}
        aria-label="Новая привычка"
      >
        <PlusIcon size={24} weight="bold" />
      </NavLink>
    </nav>
  );
}
