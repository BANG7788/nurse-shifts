import type {
  CycleDay,
  DayType,
  SchedulingConstraints,
  ShiftDefinition,
  StaffingRequirements,
} from '../types/schedule';

const DAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'];

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDayType(dayOfWeek: number): DayType {
  if (dayOfWeek === 0) return 'sunday';
  if (dayOfWeek === 6) return 'saturday';
  return 'weekday';
}

/**
 * Generate the scheduling cycle starting on `cycleStartDay` (default 21) of `(year, month)`
 * and ending on `cycleStartDay - 1` of the following month.
 * Note: `month` is 1-indexed (1 = Jan, 12 = Dec).
 */
export function generateCycleDays(
  year: number,
  month: number,
  cycleStartDay = 21,
  nationalHolidays: string[] = [],
  prevCycleDaysCount = 6
): CycleDay[] {
  const holidaySet = new Set(nationalHolidays);
  const startDate = new Date(year, month - 1, cycleStartDay);
  const endDate = new Date(year, month, cycleStartDay - 1);

  const days: CycleDay[] = [];

  if (prevCycleDaysCount > 0) {
    const prevStart = new Date(startDate);
    prevStart.setDate(prevStart.getDate() - prevCycleDaysCount);
    const prevCursor = new Date(prevStart);
    while (prevCursor < startDate) {
      const iso = formatDateISO(prevCursor);
      const dow = prevCursor.getDay();
      days.push({
        date: iso,
        dayOfMonth: prevCursor.getDate(),
        month: prevCursor.getMonth() + 1,
        year: prevCursor.getFullYear(),
        dayOfWeek: dow,
        dayLabel: DAY_LABELS[dow],
        dayType: getDayType(dow),
        isHoliday: holidaySet.has(iso),
        isPrevCycle: true,
      });
      prevCursor.setDate(prevCursor.getDate() + 1);
    }
  }

  const cursor = new Date(startDate);
  while (cursor <= endDate) {
    const iso = formatDateISO(cursor);
    const dow = cursor.getDay();
    days.push({
      date: iso,
      dayOfMonth: cursor.getDate(),
      month: cursor.getMonth() + 1,
      year: cursor.getFullYear(),
      dayOfWeek: dow,
      dayLabel: DAY_LABELS[dow],
      dayType: getDayType(dow),
      isHoliday: holidaySet.has(iso),
      isPrevCycle: false,
    });
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

export function getDefaultCycleTargetOffDays(days: CycleDay[]): number {
  let count = 0;
  for (const d of days) {
    if (d.isPrevCycle) continue;
    if (d.dayOfWeek === 0 || d.dayOfWeek === 6 || d.isHoliday) {
      count += 1;
    }
  }
  return count;
}

export function getTargetOffDays(
  days: CycleDay[],
  constraints: SchedulingConstraints,
  nurseTargetOffDays: number | null
): number {
  if (nurseTargetOffDays !== null && nurseTargetOffDays >= 0) {
    return nurseTargetOffDays;
  }
  if (constraints.offDaysMode === 'fixed') {
    return constraints.fixedOffDays;
  }
  return getDefaultCycleTargetOffDays(days);
}

export function getEffectiveRequirementsForDay(
  day: CycleDay,
  staffing: StaffingRequirements
): Record<string, number> {
  if (staffing.customDateOverrides[day.date]) {
    return { ...staffing.customDateOverrides[day.date] };
  }
  return { ...staffing[day.dayType] };
}

export function cellKey(nurseId: string, date: string): string {
  return `${nurseId}__${date}`;
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * Compute rest hours between `prevShift` on day D and `nextShift` on day D+1.
 * For hospital night shifts starting at 00:00 (e.g. 大夜 00:00-08:00),
 * the shift belongs to the night of day D (i.e. 24:00 of day D to 32:00).
 */
export function computeRestHours(
  prevShift: ShiftDefinition | undefined,
  nextShift: ShiftDefinition | undefined
): number {
  if (!prevShift || !prevShift.isWork || !nextShift || !nextShift.isWork) {
    return 24;
  }

  let prevStart = parseMinutes(prevShift.startTime);
  if (prevShift.category === 'night' && prevStart < 4 * 60) {
    prevStart += 24 * 60;
  }
  let prevEnd = parseMinutes(prevShift.endTime);
  if (prevEnd <= prevStart) {
    prevEnd += 24 * 60;
  }

  let nextStart = parseMinutes(nextShift.startTime);
  if (nextShift.category === 'night' && nextStart < 4 * 60) {
    nextStart += 24 * 60;
  }
  const nextStartAbsolute = 24 * 60 + nextStart;

  return (nextStartAbsolute - prevEnd) / 60;
}
