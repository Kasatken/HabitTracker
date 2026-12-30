import type { BehaviorView, HabitCard } from '@contract';
import { motion, type MotionValue, motionValue } from 'motion/react';
import {
  type CSSProperties,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { isClosed } from '../api/optimistic.ts';
import { plural } from '../ui/dates.ts';
import { formatNumber, RollingNumber } from '../ui/rolling-number.tsx';
import styles from './decision-map.module.css';
import { DecisionPanel } from './decision-panel.tsx';
import { EdgeLabel, EdgeLine, type EdgeProps } from './map-edges.tsx';
import { type Direction, findRoutes, layoutMap } from './map-layout.ts';
import { MapNodeButton } from './map-node-button.tsx';
import {
  type Decision,
  type Decisions,
  simulate,
  sumChances,
  weighHabit,
} from './simulate.ts';

/** На сколько круг оттянули пальцем от его места. */
export interface Offset {
  x: MotionValue<number>;
  y: MotionValue<number>;
}

interface Props {
  map: BehaviorView['map'];
  habits: HabitCard[];
}

const DIRECTIONS: Record<Direction, string> = {
  right: 'Слева направо',
  down: 'Сверху вниз',
  rows: 'Строка за строкой',
};

/** Карта решений: порядок дня, сила связей и симулятор «а что, если». */
export function DecisionMap({ map, habits }: Props) {
  const [choices, setChoices] = useState<Decisions>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [width, setWidth] = useState(0);
  const field = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry!.contentRect.width),
    );
    observer.observe(field.current!);
    return () => observer.disconnect();
  }, []);

  const weights = useMemo(
    () =>
      new Map(
        map.nodes.map(({ habitId }) => [habitId, weighHabit(map, habitId)]),
      ),
    [map],
  );
  const layout = useMemo(
    () => layoutMap(map.nodes, weights, width),
    [map, weights, width],
  );
  const offsets = useMemo(
    () =>
      new Map<string, Offset>(
        map.nodes.map((node) => [
          node.habitId,
          { x: motionValue(0), y: motionValue(0) },
        ]),
      ),
    [map],
  );

  // Сделанное сегодня — уже факт, остальное можно примерять.
  const facts: Decisions = Object.fromEntries(
    habits
      .filter((habit) => isClosed(habit.status))
      .map((habit) => [habit.id, 'done']),
  );
  const decisions = { ...choices, ...facts };
  const withoutDecisions = simulate(map, {});
  const withFacts = simulate(map, facts);
  const chances = simulate(map, decisions);
  const known = [...chances.values()].filter((chance) => chance !== null);
  const hasChoices = Object.keys(choices).length > 0;
  const selected = habits.find((habit) => habit.id === selectedId);

  function decide(habitId: string, decision: Decision | null) {
    setChoices((current) => {
      const next = { ...current };
      if (decision) next[habitId] = decision;
      else delete next[habitId];
      return next;
    });
  }

  /** Первое нажатие сразу примеряет «сделаю», повторное снимает решение. */
  function toggle(habitId: string) {
    const isSame = selectedId === habitId;
    setSelectedId(isSame ? null : habitId);
    if (isSame) decide(habitId, null);
    else if (!decisions[habitId]) decide(habitId, 'done');
  }

  const ends = map.edges.map((edge) => ({
    from: layout.spots.get(edge.from)!,
    to: layout.spots.get(edge.to)!,
  }));
  const routes = findRoutes(ends, [...layout.spots.values()], {
    width,
    height: layout.height,
  });
  const edges = map.edges.map((edge, index): EdgeProps => {
    return {
      edge,
      ...ends[index]!,
      fromOffset: offsets.get(edge.from)!,
      toOffset: offsets.get(edge.to)!,
      route: routes[index]!,
      decision: decisions[edge.from],
      color: habits.find((habit) => habit.id === edge.from)?.color,
      isFaded:
        selectedId !== null &&
        edge.from !== selectedId &&
        edge.to !== selectedId,
    };
  });

  return (
    <section className={styles.map} aria-labelledby="map-title">
      <header className={styles.header}>
        <div>
          <h2 id="map-title">Карта решений</h2>
          <p>
            {hasChoices
              ? `Без этих решений было бы ${formatNumber(roundToTenth(sumChances(withFacts)))}`
              : 'Нажми на привычку и примерь решение на сегодня'}
          </p>
        </div>
        {known.length > 0 && (
          <p className={styles.expected} role="status">
            <span className="visually-hidden">Сегодня закроется примерно</span>
            <strong>
              <RollingNumber value={roundToTenth(sumChances(chances))} />
            </strong>
            <span>из {plural(map.nodes.length, 'дела', 'дел', 'дел')}</span>
          </p>
        )}
      </header>

      <div
        ref={field}
        className={styles.field}
        data-direction={layout.direction}
        style={
          {
            height: layout.height,
            '--caption': `${layout.captionWidth}px`,
          } as CSSProperties
        }
      >
        {width > 0 && (
          <>
            {layout.zones.map(({ name, start, size, isLabelLeft }) => (
              <span
                key={name}
                className={styles.zone}
                data-zone={name}
                data-left={isLabelLeft || undefined}
                style={
                  layout.direction === 'right'
                    ? { left: start, width: size }
                    : { top: start, height: size }
                }
                aria-hidden
              >
                {name}
              </span>
            ))}
            <svg className={styles.edges} aria-hidden>
              {edges.map((props) => (
                <EdgeLine key={props.edge.from + props.edge.to} {...props} />
              ))}
            </svg>
            <ol className={styles.nodes}>
              {map.nodes.map((node, index) => {
                const habit = habits.find((item) => item.id === node.habitId);
                return (
                  habit && (
                    <MapNodeButton
                      key={node.habitId}
                      node={node}
                      habit={habit}
                      index={index}
                      spot={layout.spots.get(node.habitId)!}
                      offset={offsets.get(node.habitId)!}
                      chance={chances.get(node.habitId) ?? null}
                      usualChance={withoutDecisions.get(node.habitId) ?? null}
                      decision={decisions[node.habitId]}
                      isFact={node.habitId in facts}
                      isSelected={node.habitId === selectedId}
                      onToggle={() => toggle(node.habitId)}
                    />
                  )
                );
              })}
            </ol>
            <svg className={styles.edges} aria-hidden>
              {edges.map((props) => (
                <EdgeLabel key={props.edge.from + props.edge.to} {...props} />
              ))}
            </svg>
          </>
        )}
      </div>

      <motion.div layout className={styles.footer}>
        {selected ? (
          <DecisionPanel
            habit={selected}
            habits={habits}
            weight={weights.get(selected.id) ?? 0}
            edges={map.edges.filter((edge) => edge.from === selected.id)}
            decision={decisions[selected.id]}
            isFact={selected.id in facts}
            onDecide={(decision) => decide(selected.id, decision)}
          />
        ) : (
          <p className={styles.hint}>
            {explainMap(DIRECTIONS[layout.direction], map)}
          </p>
        )}
        {hasChoices && (
          <button
            type="button"
            className={styles.reset}
            onClick={() => {
              setChoices({});
              setSelectedId(null);
            }}
          >
            Сбросить
          </button>
        )}
      </motion.div>
    </section>
  );
}

function explainMap(direction: string, { edges }: BehaviorView['map']): string {
  return edges.length > 0
    ? `${direction} идёт время. На стрелке шанс второй привычки без первой и с ней.`
    : `${direction} идёт время. Стрелки появятся, когда найдутся связи.`;
}

/** Десятые доли нужны, чтобы было видно влияние даже одного решения. */
function roundToTenth(value: number): number {
  return Math.round(value * 10) / 10;
}
