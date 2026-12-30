import { useBehavior, useToday } from '../api/queries.ts';
import { plural } from '../ui/dates.ts';
import { DayMascot } from '../ui/day-mascot.tsx';
import { SpeechBubble } from '../ui/speech-bubble.tsx';
import { StatusScreen } from '../ui/status-screen.tsx';
import { DecisionMap } from './decision-map.tsx';
import { PatternList } from './pattern-list.tsx';
import styles from './patterns-page.module.css';
import { WeekForecast } from './week-forecast.tsx';

const MIN_MAP_SAMPLES = 10;

export function PatternsPage() {
  const today = useToday();
  const behavior = useBehavior();

  if (!today.data || !behavior.data) {
    return (
      <StatusScreen
        error={today.error ?? behavior.error}
        onRetry={() => void Promise.all([today.refetch(), behavior.refetch()])}
      />
    );
  }

  const { habits, date } = today.data;
  const { map, patterns, samples } = behavior.data;
  if (habits.length === 0) {
    return (
      <div className={styles.empty}>
        <h1>Паттерны</h1>
        <div className={styles.pet}>
          <DayMascot mood="started" isLively />
        </div>
        <p>Здесь появится карта твоих решений. Начни с первой привычки.</p>
      </div>
    );
  }

  // Пока отметок мало, карта состояла бы из одних догадок.
  const hasMap =
    samples.collected >= MIN_MAP_SAMPLES &&
    map.nodes.some((node) => node.chance !== null);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.pet}>
          <DayMascot
            mood={patterns.length > 0 ? 'happy' : 'started'}
            isLively
          />
        </div>
        <div>
          <h1>Паттерны</h1>
          <SpeechBubble text={introduce(patterns.length, hasMap)} />
        </div>
      </header>
      {patterns.length > 0 && (
        <PatternList patterns={patterns} habits={habits} />
      )}
      {hasMap && <DecisionMap map={map} habits={habits} />}
      <WeekForecast behavior={behavior.data} habits={habits} today={date} />
    </div>
  );
}

function introduce(count: number, hasMap: boolean): string {
  if (count === 0) {
    return hasMap
      ? 'Ярких находок пока нет, зато карта готова'
      : 'Пока присматриваюсь. Находки появятся сами';
  }
  return `Смотри, что я подметил: ${plural(count, 'находка', 'находки', 'находок')}`;
}
