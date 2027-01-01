import {
  mkdir,
  readdir,
  readFile,
  rename,
  stat,
  writeFile,
} from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { config } from '../config.js';
import { type FetchDay, SourceError } from './source.js';

/** Трекер пишет в заметку дня только между этими метками, остальное не трогает. */
const START = '%% трекер: начало, этот блок обновляется сам %%';
const END = '%% трекер: конец %%';
const DEFAULT_FOLDER = 'Дневник';

/** Сколько заметок менял сегодня сам человек. */
export const fetchObsidian: FetchDay = async ({ folder }, range) => {
  const vault = openVault();
  const own = dailyPath(vault, folder, range.day);
  const files = await readdir(vault, { recursive: true, withFileTypes: true });
  let changed = 0;
  for (const file of files) {
    const path = join(file.parentPath, file.name);
    // Скрытые папки хранят настройки и корзину Obsidian.
    const isNote =
      file.isFile() &&
      file.name.endsWith('.md') &&
      !path.slice(vault.length).includes(`${sep}.`);
    if (!isNote || path === own) continue;
    const { mtime } = await stat(path);
    if (mtime >= range.start && mtime < range.end) changed += 1;
  }
  return [{ metric: 'obsidian.notes', value: changed }];
};

/** Обновляет блок трекера в заметке дня. Файл подменяется целиком, чтобы не побить его. */
export async function writeDaily(
  folder: string | undefined,
  day: string,
  text: string,
): Promise<void> {
  const path = dailyPath(openVault(), folder, day);
  const before = await readFile(path, 'utf8').catch((error) => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return '';
    throw new SourceError('Не могу прочитать заметку дня');
  });
  const after = putBlock(before, text);
  if (after === before) return;

  await mkdir(dirname(path), { recursive: true });
  const draft = `${path}.tracker-tmp`;
  await writeFile(draft, after, 'utf8');
  await rename(draft, path);
}

export function putBlock(note: string, text: string): string {
  const clean = text.replaceAll(START, '').replaceAll(END, '').trim();
  const block = `${START}\n${clean}\n${END}`;
  const from = note.indexOf(START);
  const to = note.indexOf(END, from);
  if (from === -1 || to === -1) {
    return note.trim() ? `${note.trimEnd()}\n\n${block}\n` : `${block}\n`;
  }
  return note.slice(0, from) + block + note.slice(to + END.length);
}

function openVault(): string {
  if (!config.OBSIDIAN_DIR) {
    throw new SourceError('Впиши OBSIDIAN_DIR в .env на сервере');
  }
  return resolve(config.OBSIDIAN_DIR);
}

function dailyPath(
  vault: string,
  folder: string | undefined,
  day: string,
): string {
  const path = resolve(vault, folder || DEFAULT_FOLDER, `${day}.md`);
  // «../» в названии папки не должно вывести за пределы хранилища.
  if (!path.startsWith(vault + sep)) {
    throw new SourceError('Папка должна быть внутри хранилища');
  }
  return path;
}
