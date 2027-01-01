import type { Day, DayNote as Note } from '@contract';
import { CaretDownIcon } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import { type FormEvent, useRef, useState } from 'react';
import { useSaveNote } from '../api/queries.ts';
import { DayMascot } from '../ui/day-mascot.tsx';
import { DAY_MOODS } from '../ui/day-moods.ts';
import { unfold } from '../ui/motion.ts';
import styles from './day-note.module.css';

const UNFOLD_MS = 400;

interface Props {
  date: Day;
  note: Note | null;
}

type Words = Omit<Note, 'mood'>;

const QUESTIONS: { name: keyof Words; label: string }[] = [
  { name: 'liked', label: 'Что понравилось' },
  { name: 'disliked', label: 'Что не понравилось' },
  { name: 'tomorrow', label: 'Что завтра иначе' },
];

const EMPTY: Words = { text: '', liked: '', disliked: '', tomorrow: '' };

/** Дневник в одно нажатие: лицо дня и пара слов, если хочется. */
export function DayNote({ date, note }: Props) {
  const saveNote = useSaveNote();
  const [draft, setDraft] = useState<Partial<Words>>({});
  const form = useRef<HTMLFormElement>(null);
  const saved: Words = { ...EMPTY, ...note };
  const words = { ...saved, ...draft };
  const names = Object.keys(EMPTY) as (keyof Words)[];
  const isChanged = names.some((name) => words[name].trim() !== saved[name]);
  const hasWords = names.some((name) => saved[name]);

  /** Повторное нажатие убирает запись, но только пока в ней нет слов. */
  function choose(mood: number) {
    const isSame = note?.mood === mood;
    saveNote({
      date,
      note: isSame && !hasWords ? null : { ...saved, mood },
    });
    // Поле раскрывается внизу экрана, под меню: показываем его целиком.
    setTimeout(() => {
      form.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, UNFOLD_MS);
  }

  function saveText(event: FormEvent) {
    event.preventDefault();
    if (note) saveNote({ date, note: { ...words, mood: note.mood } });
    setDraft({});
  }

  return (
    <section className={styles.note} aria-labelledby="note-title">
      <h2 id="note-title">Как день?</h2>
      <div className={styles.moods} role="group" aria-labelledby="note-title">
        {DAY_MOODS.map(({ mood, face, label }) => (
          <button
            key={mood}
            type="button"
            aria-pressed={note?.mood === mood}
            data-dimmed={(note && note.mood !== mood) || undefined}
            onClick={() => choose(mood)}
          >
            <span className={styles.face}>
              <DayMascot mood={face} />
            </span>
            {label}
          </button>
        ))}
      </div>
      <AnimatePresence initial={false}>
        {note && (
          <motion.form
            key="text"
            ref={form}
            className={styles.text}
            onSubmit={saveText}
            {...unfold}
          >
            <textarea
              aria-label="Заметка о дне"
              rows={1}
              maxLength={2000}
              placeholder="Пара слов, если хочется"
              value={words.text}
              onChange={(event) =>
                setDraft({ ...draft, text: event.target.value })
              }
            />
            {/* Ответы из бота видны сразу, а пустые вопросы не мешают. */}
            <details
              open={Boolean(note.liked || note.disliked || note.tomorrow)}
            >
              <summary>
                Понравилось, не понравилось, завтра
                <CaretDownIcon size={16} weight="bold" aria-hidden />
              </summary>
              {QUESTIONS.map(({ name, label }) => (
                <label key={name}>
                  <span>{label}</span>
                  <textarea
                    rows={1}
                    maxLength={1000}
                    value={words[name]}
                    onChange={(event) =>
                      setDraft({ ...draft, [name]: event.target.value })
                    }
                  />
                </label>
              ))}
            </details>
            {isChanged && <button type="submit">Сохранить</button>}
          </motion.form>
        )}
      </AnimatePresence>
    </section>
  );
}
