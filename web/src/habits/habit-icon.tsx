import type { HabitInput } from '@contract';
import { HABIT_ICONS } from './habit-style.ts';

export function HabitIcon({
  name,
  size = 20,
}: {
  name: HabitInput['icon'];
  size?: number;
}) {
  const { icon: Icon } = HABIT_ICONS[name];
  return <Icon size={size} weight="fill" color="var(--accent)" aria-hidden />;
}
