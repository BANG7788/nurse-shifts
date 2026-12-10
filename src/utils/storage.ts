import {
  DEFAULT_CONSTRAINTS,
  DEFAULT_NURSES,
  DEFAULT_SHIFTS,
  DEFAULT_STAFFING_REQUIREMENTS,
  DEFAULT_SUBSTITUTION_RULES,
} from '../data/defaults';
import type {
  Nurse,
  ScheduleGrid,
  SchedulingConstraints,
  ShiftDefinition,
  StaffingRequirements,
  SubstitutionRule,
} from '../types/schedule';

const STORAGE_KEY = 'cgmh_nurse_shift_scheduler_v2';

export interface PersistedState {
  shifts: ShiftDefinition[];
  staffing: StaffingRequirements;
  substitutionRules: SubstitutionRule[];
  constraints: SchedulingConstraints;
  nurses: Nurse[];
  gridsByCycle: Record<string, ScheduleGrid>; // key: "YYYY-MM"
}

export function loadPersistedState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        shifts: DEFAULT_SHIFTS,
        staffing: DEFAULT_STAFFING_REQUIREMENTS,
        substitutionRules: DEFAULT_SUBSTITUTION_RULES,
        constraints: DEFAULT_CONSTRAINTS,
        nurses: DEFAULT_NURSES,
        gridsByCycle: {},
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      shifts: parsed.shifts?.length ? parsed.shifts : DEFAULT_SHIFTS,
      staffing: parsed.staffing || DEFAULT_STAFFING_REQUIREMENTS,
      substitutionRules: parsed.substitutionRules || DEFAULT_SUBSTITUTION_RULES,
      constraints: { ...DEFAULT_CONSTRAINTS, ...(parsed.constraints || {}) },
      nurses: parsed.nurses?.length ? parsed.nurses : DEFAULT_NURSES,
      gridsByCycle: parsed.gridsByCycle || {},
    };
  } catch {
    return {
      shifts: DEFAULT_SHIFTS,
      staffing: DEFAULT_STAFFING_REQUIREMENTS,
      substitutionRules: DEFAULT_SUBSTITUTION_RULES,
      constraints: DEFAULT_CONSTRAINTS,
      nurses: DEFAULT_NURSES,
      gridsByCycle: {},
    };
  }
}

export function savePersistedState(state: PersistedState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}
