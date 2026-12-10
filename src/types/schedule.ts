export type ShiftCategory = 'day' | 'evening' | 'night' | 'off';

export type ShiftColorTheme =
  | 'sky'
  | 'amber'
  | 'indigo'
  | 'emerald'
  | 'teal'
  | 'violet'
  | 'rose'
  | 'slate';

export interface ShiftDefinition {
  code: string;
  name: string;
  shortLabel: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  hours: number;
  fteWeight: number; // e.g., 1 for full shift, 0.25 for 2h support, 0 for OFF
  category: ShiftCategory;
  color: ShiftColorTheme;
  isWork: boolean;
  isSystem?: boolean;
}

export type DayType = 'weekday' | 'saturday' | 'sunday';

export interface SubstitutionRule {
  id: string;
  name: string;
  enabled: boolean;
  dayTypes: DayType[];
  shiftA: string; // e.g. 'D88'
  shiftB: string; // e.g. 'E88'
  replacesShift: string; // e.g. 'E'
  replacesAmount: number; // e.g. 1
  maxPairsPerDay: number; // e.g. 1
}

export interface StaffingRequirements {
  weekday: Record<string, number>;
  saturday: Record<string, number>;
  sunday: Record<string, number>;
  customDateOverrides: Record<string, Record<string, number>>;
}

export interface SchedulingConstraints {
  cycleStartDay: number; // Default 21
  minRestHours: number; // Default 11
  maxConsecutiveWorkDays: number; // Default 6
  maxConsecutiveWorkHours: number; // Default 48 (6 days x 8h)
  maxConsecutiveNightShifts: number; // Default 4
  offDaysMode: 'auto' | 'fixed';
  fixedOffDays: number;
  nationalHolidays: string[]; // YYYY-MM-DD
  prioritizePreRequests: boolean;
  fairnessPriority: 'high' | 'medium' | 'low';
}

export interface Nurse {
  id: string;
  employeeId: string;
  name: string;
  level: string;
  excludedShifts: string[];
  targetOffDays: number | null; // null = use cycle default
  active: boolean;
}

export interface CellAssignment {
  shiftCode: string; // '' if unassigned
  isPreRequest: boolean;
  isLocked: boolean;
}

// Map key: `${nurseId}__${date}`
export type ScheduleGrid = Record<string, CellAssignment>;

export interface CycleDay {
  date: string; // YYYY-MM-DD
  dayOfMonth: number;
  month: number;
  year: number;
  dayOfWeek: number; // 0 = Sun, 1 = Mon ... 6 = Sat
  dayLabel: string; // '日', '一', ...
  dayType: DayType;
  isHoliday: boolean;
  isPrevCycle?: boolean; // Last N days of previous cycle shown for continuity
}

export interface ValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  type: 'understaffed' | 'overstaffed' | 'rest_interval' | 'consecutive_days' | 'consecutive_hours' | 'consecutive_nights' | 'excluded_shift' | 'pre_request_violated' | 'pair_mismatch';
  date?: string;
  nurseId?: string;
  message: string;
}

export interface NurseStats {
  nurseId: string;
  offDays: number;
  preRequestOffDays: number;
  workDays: number;
  totalHours: number;
  weekendWorkDays: number;
  shiftCounts: Record<string, number>;
}
