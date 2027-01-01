import type { ConnectInput, SourceId } from '@contract';
import {
  ClockIcon,
  CodeIcon,
  DeviceMobileIcon,
  GithubLogoIcon,
  GitlabLogoIcon,
  type Icon,
  ListChecksIcon,
  NotebookIcon,
  TrophyIcon,
} from '@phosphor-icons/react';

interface Field {
  name: keyof ConnectInput;
  label: string;
  placeholder?: string;
  isOptional?: boolean;
}

export interface ConnectorInfo {
  source: SourceId;
  name: string;
  icon: Icon;
  /** Что появится в работе за день. */
  about: string;
  /** Где взять доступ. */
  hint: string;
  fields: Field[];
}

const TOKEN: Field = { name: 'token', label: 'Токен' };

/** Сервисы, которые умеет читать трекер. Он только читает и ничего в них не меняет. */
export const CONNECTORS: ConnectorInfo[] = [
  {
    source: 'github',
    name: 'GitHub',
    icon: GithubLogoIcon,
    about: 'Коммиты во всех ветках и новые pull request',
    hint: 'GitHub → Settings → Developer settings → Fine-grained tokens. Выбери репозитории и дай только чтение: Contents, Metadata и Pull requests.',
    fields: [TOKEN],
  },
  {
    source: 'wakatime',
    name: 'WakaTime или Wakapi',
    icon: CodeIcon,
    about: 'Время за кодом и главные проекты',
    hint: 'Для WakaTime нужен токен со страницы wakatime.com/developers: ключ плагина читать данные не даёт. Для своего Wakapi впиши его адрес и ключ.',
    fields: [
      TOKEN,
      {
        name: 'url',
        label: 'Адрес своего Wakapi',
        placeholder: 'https://wakapi.example.net',
        isOptional: true,
      },
    ],
  },
  {
    source: 'todoist',
    name: 'Todoist',
    icon: ListChecksIcon,
    about: 'Выполненные задачи вместе с повторяющимися',
    hint: 'Todoist → Настройки → Интеграции → Для разработчиков → API-токен.',
    fields: [TOKEN],
  },
  {
    source: 'toggl',
    name: 'Toggl Track',
    icon: ClockIcon,
    about: 'Учтённое время, даже если таймер ещё идёт',
    hint: 'Toggl Track → Profile settings → API Token, внизу страницы.',
    fields: [TOKEN],
  },
  {
    source: 'gitlab',
    name: 'GitLab',
    icon: GitlabLogoIcon,
    about: 'Отправленные коммиты',
    hint: 'GitLab → Preferences → Access tokens, право read_user.',
    fields: [
      TOKEN,
      {
        name: 'url',
        label: 'Адрес своего GitLab',
        placeholder: 'https://gitlab.com',
        isOptional: true,
      },
    ],
  },
  {
    source: 'codeforces',
    name: 'Codeforces',
    icon: TrophyIcon,
    about: 'Решённые задачи',
    hint: 'Решения открыты всем, поэтому хватит имени.',
    fields: [{ name: 'handle', label: 'Имя на Codeforces' }],
  },
  {
    source: 'obsidian',
    name: 'Obsidian',
    icon: NotebookIcon,
    about: 'Пишет день в заметку и считает твои заметки',
    hint: 'Трекер обновляет только свой блок, твой текст не трогает. Папку хранилища на сервере задаёт OBSIDIAN_DIR в .env.',
    fields: [
      {
        name: 'folder',
        label: 'Папка для заметок дня',
        placeholder: 'Дневник',
        isOptional: true,
      },
    ],
  },
  {
    source: 'phone',
    name: 'iPhone и другие',
    icon: DeviceMobileIcon,
    about: 'Шаги, сон и тренировки',
    hint: 'Создай в «Командах» автоматизацию на вечер: найди шаги за сегодня и отправь их действием «Получить содержимое URL».',
    fields: [],
  },
];
