import type { ConnectInput, ConnectorView } from '@contract';
import { CaretDownIcon, CheckIcon, WarningIcon } from '@phosphor-icons/react';
import type { FormEvent } from 'react';
import { useConnect, useDisconnect, useWork } from '../api/queries.ts';
import { Sheet } from '../ui/sheet.tsx';
import { CONNECTORS, type ConnectorInfo } from './connectors.ts';
import styles from './connectors-sheet.module.css';

const DAYS = 14;

/** Откуда трекер узнаёт о работе за день. */
export function ConnectorsSheet({ onClose }: { onClose: () => void }) {
  const { data: work } = useWork(DAYS);
  return (
    <Sheet title="Коннекторы" label="Коннекторы" onClose={onClose}>
      <p className={styles.note}>
        Трекер раз в десять минут читает, что сделано за день, и может сам
        заполнять счётчики привычек. Токены хранятся зашифрованными.
      </p>
      <ul className={styles.list}>
        {CONNECTORS.map((info) => (
          <Connector
            key={info.source}
            info={info}
            state={work?.connectors.find(
              ({ source }) => source === info.source,
            )}
          />
        ))}
      </ul>
    </Sheet>
  );
}

interface ConnectorProps {
  info: ConnectorInfo;
  state?: ConnectorView;
}

function Connector({ info, state }: ConnectorProps) {
  const { source, name, icon: Icon, about, hint, fields } = info;
  const connect = useConnect();
  const disconnect = useDisconnect();
  const isConnected = state?.isConnected ?? false;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = Object.fromEntries(new FormData(form)) as ConnectInput;
    // Токен не должен оставаться на экране, когда он уже не нужен.
    connect.mutate({ source, input }, { onSuccess: () => form.reset() });
  }

  return (
    <li>
      <details className={styles.connector} data-on={isConnected || undefined}>
        <summary>
          <Icon size={24} weight="fill" aria-hidden />
          <span>
            <strong>{name}</strong>
            <small>{state?.error ?? about}</small>
          </span>
          <Status state={state} />
          <CaretDownIcon size={16} weight="bold" aria-hidden />
        </summary>
        <p>{hint}</p>
        {source === 'phone' && <PhoneRequest />}
        {(fields.length > 0 || source === 'obsidian') && (
          <form onSubmit={submit}>
            {fields.map(({ name: field, label, placeholder, isOptional }) => (
              <label key={field}>
                <span>
                  {label}
                  {isOptional && ', если есть'}
                </span>
                <input
                  name={field}
                  type={field === 'token' ? 'password' : 'text'}
                  autoComplete="off"
                  required={!isOptional}
                  placeholder={placeholder}
                />
              </label>
            ))}
            <button type="submit" disabled={connect.isPending}>
              {chooseLabel(connect.isPending, isConnected)}
            </button>
          </form>
        )}
        {isConnected && (
          <button
            type="button"
            className={styles.disconnect}
            onClick={() => disconnect.mutate({ source })}
          >
            Отключить и стереть собранные числа
          </button>
        )}
      </details>
    </li>
  );
}

function Status({ state }: { state?: ConnectorView }) {
  if (!state?.isConnected) return null;
  return state.error ? (
    <WarningIcon size={20} weight="fill" aria-label="Не обновляется" />
  ) : (
    <CheckIcon size={20} weight="bold" aria-label="Подключён" />
  );
}

/** Что вписать в действие «Получить содержимое URL». */
function PhoneRequest() {
  return (
    <dl className={styles.request}>
      <dt>Адрес</dt>
      <dd>{window.location.origin}/api/work/phone</dd>
      <dt>Метод</dt>
      <dd>POST</dd>
      <dt>Заголовок</dt>
      <dd>x-tracker-client: phone</dd>
      <dt>Тело, JSON</dt>
      <dd>steps, sleep и workout: шаги и минуты, любое из трёх</dd>
    </dl>
  );
}

function chooseLabel(isPending: boolean, isConnected: boolean): string {
  if (isPending) return 'Проверяю…';
  return isConnected ? 'Обновить доступ' : 'Подключить';
}
