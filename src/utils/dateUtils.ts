export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Format local Date as YYYY-MM-DD without UTC timezone drift */
export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate(); // month is 1-12
}

/** Sun (0) through Thu (4) are working days; Fri (5) & Sat (6) are Week-Offs */
export function isWeekOff(year: number, month: number, day: number): boolean {
  const dow = new Date(year, month - 1, day).getDay();
  return dow === 5 || dow === 6;
}

export function getWorkingDaysInMonth(year: number, month: number): number {
  const total = getDaysInMonth(year, month);
  let working = 0;
  for (let d = 1; d <= total; d++) {
    if (!isWeekOff(year, month, d)) working++;
  }
  return working;
}

export function getMonthlyEstimatedHours(year: number, month: number): number {
  return getWorkingDaysInMonth(year, month) * 8;
}

export interface SunThuWeek {
  index: number;
  label: string;
  days: {
    dateStr: string;
    dayNum: number;
    dayName: string;
    inMonth: boolean;
    isWeekend: boolean;
  }[];
}

/** Build all Sun–Sat weeks that overlap the selected month */
export function getSunThuWeeksInMonth(year: number, month: number): SunThuWeek[] {
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month - 1, getDaysInMonth(year, month));

  // Back up to the Sunday of the first week
  const cursor = new Date(firstDay);
  cursor.setDate(cursor.getDate() - cursor.getDay());

  const weeks: SunThuWeek[] = [];
  let idx = 1;

  while (cursor <= lastDay) {
    const days: SunThuWeek['days'] = [];
    let hasMonthDay = false;

    for (let offset = 0; offset < 7; offset++) {
      const d = new Date(cursor);
      d.setDate(cursor.getDate() + offset);
      const inMonth = d.getFullYear() === year && d.getMonth() === month - 1;
      const dow = d.getDay();
      if (inMonth) hasMonthDay = true;
      days.push({
        dateStr: toISODate(d),
        dayNum: d.getDate(),
        dayName: DAY_SHORT[dow],
        inMonth,
        isWeekend: dow === 5 || dow === 6,
      });
    }

    if (hasMonthDay) {
      const validDays = days.filter((d) => d.inMonth);
      const startLabel = `${MONTH_NAMES[month - 1].slice(0, 3)} ${String(validDays[0].dayNum).padStart(2, '0')}`;
      const endLabel = `${MONTH_NAMES[month - 1].slice(0, 3)} ${String(validDays[validDays.length - 1].dayNum).padStart(2, '0')}`;
      weeks.push({
        index: idx++,
        label: `Week ${idx - 1} (${startLabel} – ${endLabel})`,
        days,
      });
    }

    cursor.setDate(cursor.getDate() + 7);
  }

  return weeks;
}