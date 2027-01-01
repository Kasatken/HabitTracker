import { PaperPlaneTiltIcon } from '@phosphor-icons/react';
import {
  useTelegram,
  useTelegramDisconnect,
  useTelegramLink,
  useTelegramSettings,
} from '../api/queries.ts';
import { Sheet } from '../ui/sheet.tsx';
import styles from './telegram-sheet.module.css';

const TONES = [
  { isStrict: false, label: 'Мягкий', note: 'Поддержит и напомнит о минимуме' },
  {
    isStrict: true,
    label: 'Строгий',
    note: 'Поспорит с отговоркой, не с тобой',
  },
];

/** Подключение бота и выбор тона. Сам разговор идёт в Telegram. */
export function TelegramSheet({ onClose }: { onClose: () => void }) {
  const { data: telegram } = useTelegram();
  const link = useTelegramLink();
  const configure = useTelegramSettings();
  const disconnect = useTelegramDisconnect();

  return (
    <Sheet title="Telegram-бот" label="Telegram-бот" onClose={onClose}>
      <div className={styles.content}>
        {telegram?.isLinked ? (
          <>
            <p>
              Пишет не чаще двух раз в день. Отмечать привычки и вести дневник
              можно прямо в чате.
            </p>
            <div className={styles.tones} role="group" aria-label="Тон">
              {TONES.map(({ isStrict, label, note }) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={telegram.isStrict === isStrict}
                  onClick={() => configure.mutate({ isStrict })}
                >
                  <strong>{label}</strong>
                  <span>{note}</span>
                </button>
              ))}
            </div>
            <a
              className={styles.open}
              href={`https://t.me/${telegram.botName}`}
              target="_blank"
              rel="noreferrer"
            >
              <PaperPlaneTiltIcon size={20} weight="fill" />
              Открыть чат
            </a>
            <button
              type="button"
              className={styles.disconnect}
              onClick={() => disconnect.mutate()}
            >
              Отключить
            </button>
          </>
        ) : (
          <>
            <p>
              Напомнит, когда рискованное дело обычно уже сделано, и вечером,
              пока день можно спасти. Названия привычек и заметки при этом
              проходят через серверы Telegram.
            </p>
            {link.data ? (
              <a
                className={styles.open}
                href={link.data.url}
                target="_blank"
                rel="noreferrer"
              >
                <PaperPlaneTiltIcon size={20} weight="fill" />
                Открыть и нажать «Запустить»
              </a>
            ) : (
              <button
                type="button"
                className={styles.open}
                disabled={link.isPending}
                onClick={() => link.mutate()}
              >
                Подключить
              </button>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
