import {
  CalendarCheckIcon,
  ChartLineUpIcon,
  GraphIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import {
  AnimatePresence,
  motion,
  type MotionStyle,
  useIsPresent,
  usePresenceData,
} from 'motion/react';
import { memo, type ReactNode, useLayoutEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import styles from './app.module.css';
import { InsightsPage } from './insights/insights-page.tsx';
import { PatternsPage } from './patterns/patterns-page.tsx';
import { RecapStories } from './recap/recap-stories.tsx';
import { intro } from './splash/intro.ts';
import { Splash } from './splash/splash.tsx';
import { TimerBar } from './timer/timer-bar.tsx';
import { TodayOverlays } from './today/today-overlays.tsx';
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

interface Turn {
  /** С какой стороны приезжает новая страница. */
  side: number;
  /** Сдвиг, который удерживает прежнюю страницу на месте. */
  shift: number;
}

/** Страница уезжает в сторону своей вкладки, новая приезжает с противоположной. */
const pageMotion = {
  enter: ({ side }: Turn) => ({ x: side * 60, opacity: 0 }),
  shown: { x: 0, opacity: 1 },
  leave: ({ side }: Turn) => ({ x: side * -60, opacity: 0 }),
};

export function App() {
  const { pathname } = useLocation();
  const closeOverlay = useCloseOverlay();
  const [shown, setShown] = useState({
    tab: findTab(pathname) ?? 0,
    side: 1,
    shift: 0,
    /** Где остановились в каждом разделе. */
    scrolls: TABS.map(() => 0),
  });
  // Окно открывается поверх раздела и не переключает его.
  const tab = findTab(pathname) ?? shown.tab;
  const { Page } = TABS[tab]!;
  if (shown.tab !== tab) {
    setShown({
      tab,
      side: tab > shown.tab ? 1 : -1,
      shift: shown.scrolls[tab]! - window.scrollY,
      scrolls: shown.scrolls.with(shown.tab, window.scrollY),
    });
  }

  const scrollTop = shown.scrolls[tab]!;
  useLayoutEffect(() => {
    window.scrollTo(0, scrollTop);
  }, [tab, scrollTop]);

  return (
    <>
      <div className={styles.pages}>
        <AnimatePresence initial={false} custom={shown}>
          <PageFrame key={tab}>
            <Page />
          </PageFrame>
        </AnimatePresence>
      </div>
      <Navigation activeTab={tab} />
      <TimerBar />
      <TodayOverlays />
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

/** Раздел по адресу или null, если это адрес окна. */
function findTab(pathname: string): number | null {
  const page = pathname.replace(/\/(recap)?$/, '') || '/';
  const tab = TABS.findIndex(({ path }) => path === page);
  return tab === -1 ? null : tab;
}

/** Прокрутка меняется сразу, а уходящая страница сдвигом остаётся на месте. */
function PageFrame({ children }: { children: ReactNode }) {
  const turn = usePresenceData() as Turn;
  const shift = useIsPresent() ? 0 : turn.shift;

  return (
    <motion.main
      className={styles.page}
      style={{ y: shift, '--shift': `${-shift}px` } as MotionStyle}
      tabIndex={-1}
      custom={turn}
      variants={pageMotion}
      initial="enter"
      animate="shown"
      exit="leave"
      transition={smooth}
    >
      {children}
    </motion.main>
  );
}

function Navigation({ activeTab }: { activeTab: number }) {
  return (
    <nav className={styles.navigation} aria-label="Разделы">
      <div className={styles.tabs}>
        {/* Сдвиг считается от самой панели, поэтому прокрутка страницы на него не влияет. */}
        <motion.span
          className={styles.activeTab}
          initial={false}
          animate={{ x: `${activeTab * 100}%` }}
          transition={smooth}
        />
        {TABS.map(({ path, label, icon: Icon }, index) => {
          const isActive = index === activeTab;
          return (
            <NavLink
              key={path}
              to={path}
              className={styles.tab}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => {
                if (isActive) window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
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
