import type { FreezeReason, MissReason } from '@contract';
import {
  AirplaneTiltIcon,
  BatteryLowIcon,
  BedIcon,
  CloudIcon,
  type Icon,
  LightningIcon,
  StackIcon,
  ThermometerIcon,
} from '@phosphor-icons/react';

export const MISS_REASONS: {
  reason: Exclude<MissReason, 'SKIPPED'>;
  label: string;
  icon: Icon;
}[] = [
  { reason: 'SLEEP', label: 'Недосып', icon: BedIcon },
  { reason: 'OVERLOAD', label: 'Перегруз', icon: StackIcon },
  { reason: 'FORGOT', label: 'Забыл', icon: CloudIcon },
  { reason: 'NO_ENERGY', label: 'Не было ресурса', icon: BatteryLowIcon },
];

export const FREEZE_REASONS: {
  reason: FreezeReason;
  label: string;
  icon: Icon;
}[] = [
  { reason: 'SICK', label: 'Болею', icon: ThermometerIcon },
  { reason: 'TRAVEL', label: 'В дороге', icon: AirplaneTiltIcon },
  { reason: 'EMERGENCY', label: 'Форс-мажор', icon: LightningIcon },
];
