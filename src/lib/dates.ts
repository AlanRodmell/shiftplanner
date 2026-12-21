import type { ShiftPattern } from '../types/roster';

export function formatDateISO(dateObj: Date): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNextMondayStr(): string {
  const d = new Date();
  const day = d.getDay();
  const diff = (day === 0 ? -6 : 1) - day;
  d.setDate(d.getDate() + diff);
  return formatDateISO(d);
}

export function parseISODate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysISO(dateStr: string, days: number): string {
  const dt = parseISODate(dateStr);
  dt.setDate(dt.getDate() + days);
  return formatDateISO(dt);
}

export function formatDisplayDate(dateStr: string): string {
  const dt = parseISODate(dateStr);
  return dt.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

export function parseTimeToMinutes(timeStr: string): number {
  if (!timeStr || !timeStr.includes(':')) return 420;
  const [hh, mm] = timeStr.split(':').map(Number);
  return (hh || 0) * 60 + (mm || 0);
}

export interface ShiftTimeWindow {
  startAbs: number;
  endAbs: number;
  spansMidnight: boolean;
  durationWallHrs: number;
}

export function getShiftTimeWindow(
  shiftObj: ShiftPattern,
  dayOffsetFromAnchor = 0
): ShiftTimeWindow {
  const dayBaseMins = dayOffsetFromAnchor * 1440;
  const startM = parseTimeToMinutes(shiftObj.start);
  const endM = parseTimeToMinutes(shiftObj.end);
  const startAbs = dayBaseMins + startM;
  const spansMidnight = endM <= startM;
  const endAbs = dayBaseMins + endM + (spansMidnight ? 1440 : 0);
  return {
    startAbs,
    endAbs,
    spansMidnight,
    durationWallHrs: (endAbs - startAbs) / 60,
  };
}

export function getBlockIndexForDate(horizonStartDate: string, dateStr: string): number {
  const start = parseISODate(horizonStartDate).getTime();
  const target = parseISODate(dateStr).getTime();
  const diffDays = Math.floor((target - start) / 86_400_000);
  if (diffDays < 0) return -1;
  return Math.floor(diffDays / 28);
}
