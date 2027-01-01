import { mkdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { boundsOf } from '../calendar.js';
import { config } from '../config.js';
import { fetchObsidian, putBlock, writeDaily } from './obsidian.js';

const vault = config.OBSIDIAN_DIR!;
const DAY = '2026-03-02';
const range = { day: DAY, timezone: 'UTC', ...boundsOf(DAY, 'UTC') };

beforeAll(() => mkdir(join(vault, '.obsidian'), { recursive: true }));
afterAll(() => rm(vault, { recursive: true }));

it('меняет только свой блок, текст человека остаётся', () => {
  const first = putBlock('Мои мысли\n', 'Было');
  const edited = `${first}\nДописал ниже\n`;
  const second = putBlock(edited, 'Стало');

  expect(second).toContain('Мои мысли');
  expect(second).toContain('Дописал ниже');
  expect(second).toContain('Стало');
  expect(second).not.toContain('Было');
  expect(putBlock(second, 'Стало')).toBe(second);
});

it('пишет заметку дня и не выходит за пределы хранилища', async () => {
  await writeDaily(undefined, DAY, '3 из 7');
  const text = await readFile(join(vault, 'Дневник', `${DAY}.md`), 'utf8');
  expect(text).toContain('3 из 7');
  await expect(writeDaily('../чужое', DAY, '')).rejects.toThrow('внутри');
});

it('считает заметки человека, а не свои и не служебные', async () => {
  const touch = async (path: string, time: string) => {
    await writeFile(join(vault, path), 'текст');
    await utimes(join(vault, path), new Date(time), new Date(time));
  };
  await touch('идея.md', `${DAY}T12:00:00Z`);
  await touch('старая.md', '2026-02-01T12:00:00Z');
  await touch('картинка.png', `${DAY}T12:00:00Z`);
  await touch('.obsidian/служебная.md', `${DAY}T12:00:00Z`);

  expect(await fetchObsidian({}, range)).toEqual([
    { metric: 'obsidian.notes', value: 1 },
  ]);
});
