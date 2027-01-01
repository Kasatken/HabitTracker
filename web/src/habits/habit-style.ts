import type { HabitInput } from '@contract';
import {
  BarbellIcon,
  BookOpenIcon,
  BroomIcon,
  CodeIcon,
  DeviceMobileSlashIcon,
  DropIcon,
  FlowerLotusIcon,
  ForkKnifeIcon,
  HeartIcon,
  type Icon,
  MathOperationsIcon,
  MoonIcon,
  MusicNotesIcon,
  PencilSimpleIcon,
  PersonSimpleRunIcon,
  PersonSimpleWalkIcon,
  TranslateIcon,
} from '@phosphor-icons/react';

type HabitIcon = HabitInput['icon'];
type HabitColor = HabitInput['color'];

export const HABIT_ICONS: Record<HabitIcon, { icon: Icon; name: string }> = {
  math: { icon: MathOperationsIcon, name: 'Математика' },
  book: { icon: BookOpenIcon, name: 'Книга' },
  code: { icon: CodeIcon, name: 'Код' },
  language: { icon: TranslateIcon, name: 'Язык' },
  write: { icon: PencilSimpleIcon, name: 'Письмо' },
  run: { icon: PersonSimpleRunIcon, name: 'Бег' },
  gym: { icon: BarbellIcon, name: 'Зал' },
  walk: { icon: PersonSimpleWalkIcon, name: 'Прогулка' },
  meditate: { icon: FlowerLotusIcon, name: 'Медитация' },
  sleep: { icon: MoonIcon, name: 'Сон' },
  water: { icon: DropIcon, name: 'Вода' },
  food: { icon: ForkKnifeIcon, name: 'Еда' },
  music: { icon: MusicNotesIcon, name: 'Музыка' },
  clean: { icon: BroomIcon, name: 'Уборка' },
  'no-phone': { icon: DeviceMobileSlashIcon, name: 'Без телефона' },
  heart: { icon: HeartIcon, name: 'Здоровье' },
};

export const HABIT_COLORS: Record<HabitColor, string> = {
  orange: 'Оранжевый',
  yellow: 'Жёлтый',
  lime: 'Лаймовый',
  green: 'Зелёный',
  blue: 'Голубой',
  violet: 'Фиолетовый',
  pink: 'Розовый',
  silver: 'Серебристый',
};

const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];

/** Готовые привычки, чтобы начать в два нажатия. */
export const HABIT_TEMPLATES: HabitInput[] = [
  {
    title: 'Математика',
    icon: 'math',
    color: 'orange',
    fullGoal: '45 минут',
    minimumGoal: '1 задача',
    step: null,
    metric: null,
    weekdays: EVERY_DAY,
  },
  {
    title: 'Чтение',
    icon: 'book',
    color: 'violet',
    fullGoal: '20 страниц',
    minimumGoal: '2 страницы',
    step: null,
    metric: null,
    weekdays: EVERY_DAY,
  },
  {
    title: 'Вода',
    icon: 'water',
    color: 'lime',
    fullGoal: '8 стаканов',
    minimumGoal: '2 стакана',
    step: 1,
    metric: null,
    weekdays: EVERY_DAY,
  },
  {
    title: 'Тренировка',
    icon: 'gym',
    color: 'pink',
    fullGoal: '1 час',
    minimumGoal: '10 минут',
    step: null,
    metric: null,
    weekdays: [1, 3, 5],
  },
  {
    title: 'Прогулка',
    icon: 'walk',
    color: 'green',
    fullGoal: '8000 шагов',
    minimumGoal: '15 минут',
    step: null,
    metric: null,
    weekdays: EVERY_DAY,
  },
  {
    title: 'Английский',
    icon: 'language',
    color: 'blue',
    fullGoal: '30 минут',
    minimumGoal: '5 слов',
    step: null,
    metric: null,
    weekdays: EVERY_DAY,
  },
  {
    title: 'Сон до полуночи',
    icon: 'sleep',
    color: 'yellow',
    fullGoal: 'В кровати в 23:00',
    minimumGoal: 'До 00:30',
    step: null,
    metric: null,
    weekdays: EVERY_DAY,
  },
];
