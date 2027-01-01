import type { SupportInput, SupportView } from '@contract';
import { type FormEvent, useState } from 'react';
import { useForget, useSaveSupport, useSupport } from '../api/queries.ts';
import { Sheet } from '../ui/sheet.tsx';
import { showToast } from '../ui/toast.tsx';
import styles from './support-sheet.module.css';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const MAX_HOURS = 4;

const QUESTIONS: {
  name: Exclude<keyof SupportInput, 'hardHours'>;
  label: string;
}[] = [
  { name: 'problem', label: 'С чем хочется справиться' },
  { name: 'before', label: 'Что обычно бывает за час до этого' },
  { name: 'helped', label: 'Что раньше хоть немного помогало' },
  { name: 'plan', label: 'Если потянет, то я сразу…' },
  { name: 'contact', label: 'Кому можно написать' },
];

/** Личное: то же знакомство, что и в боте, но без Telegram между нами. */
export function SupportSheet({ onClose }: { onClose: () => void }) {
  const { data: support } = useSupport();
  return (
    <Sheet title="Личное" label="Личное" onClose={onClose}>
      {support && <Personal support={support} onSaved={onClose} />}
    </Sheet>
  );
}

interface PersonalProps {
  support: SupportView;
  onSaved: () => void;
}

function Personal({ support, onSaved }: PersonalProps) {
  const { profile, moments } = support;
  const save = useSaveSupport();
  const [hours, setHours] = useState(profile?.hardHours ?? []);

  function toggleHour(hour: number) {
    setHours((current) =>
      current.includes(hour)
        ? current.filter((item) => item !== hour)
        : [...current, hour].slice(-MAX_HOURS),
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const words = Object.fromEntries(new FormData(event.currentTarget)) as Omit<
      SupportInput,
      'hardHours'
    >;
    save.mutate(
      { ...words, hardHours: hours },
      {
        onSuccess: () => {
          showToast({ text: 'Сохранено. Это видишь только ты' });
          onSaved();
        },
      },
    );
  }

  return (
    <div className={styles.content}>
      {moments.length > 0 && <Moments support={support} />}
      <p>
        Здесь то, о чём бот будет спрашивать бережно. Слова хранятся
        зашифрованными, в Obsidian и аналитику не попадают.
        {!support.hasModel &&
          ' Собеседник ещё не подключён: добавь OPENROUTER_API_KEY в .env. Остальное уже работает.'}
      </p>
      <form onSubmit={submit}>
        {QUESTIONS.map(({ name, label }) => (
          <label key={name}>
            <span>{label}</span>
            <textarea
              name={name}
              rows={1}
              maxLength={1000}
              defaultValue={profile?.[name]}
            />
          </label>
        ))}
        <fieldset>
          <legend>Трудные часы, до четырёх</legend>
          <div className={styles.hours}>
            {HOURS.map((hour) => (
              <button
                key={hour}
                type="button"
                aria-pressed={hours.includes(hour)}
                aria-label={`${hour}:00`}
                onClick={() => toggleHour(hour)}
              >
                {hour}
              </button>
            ))}
          </div>
        </fieldset>
        <button
          type="submit"
          className={styles.submit}
          disabled={save.isPending}
        >
          Сохранить
        </button>
      </form>
      {profile && <Forget />}
    </div>
  );
}

/** Счёт спокойных дней и часы, в которые обычно тянет. */
function Moments({ support }: { support: SupportView }) {
  const { calmDays, countedDays, hardHours, moments } = support;
  const counts = HOURS.map(
    (hour) =>
      moments.filter(
        ({ kind, minute }) =>
          kind !== 'CALM' && Math.floor(minute / 60) === hour,
      ).length,
  );
  const max = Math.max(...counts, 1);
  return (
    <section className={styles.moments}>
      <p>
        <strong>{calmDays}</strong> из {countedDays} дней без срыва
      </p>
      <div className={styles.chart} aria-hidden>
        {counts.map((count, hour) => (
          <i key={hour} style={{ height: `${8 + (count / max) * 92}%` }} />
        ))}
      </div>
      <p className={styles.axis} aria-hidden>
        <span>0:00</span>
        <span>12:00</span>
        <span>23:00</span>
      </p>
      {hardHours.length > 0 && (
        <p>
          Напишу незадолго до{' '}
          {hardHours.map((hour) => `${hour}:00`).join(' и ')}
        </p>
      )}
    </section>
  );
}

function Forget() {
  const forget = useForget();
  const [isAsking, setIsAsking] = useState(false);
  if (!isAsking) {
    return (
      <button
        type="button"
        className={styles.forget}
        onClick={() => setIsAsking(true)}
      >
        Стереть всё личное
      </button>
    );
  }
  return (
    <div className={styles.confirm}>
      <p>Анкета, отметки и переписка исчезнут навсегда.</p>
      <button type="button" data-danger onClick={() => forget.mutate()}>
        Стереть
      </button>
      <button type="button" onClick={() => setIsAsking(false)}>
        Нет
      </button>
    </div>
  );
}
