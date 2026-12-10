import type {
  CycleDay,
  Nurse,
  NurseStats,
  ScheduleGrid,
  SchedulingConstraints,
  ShiftDefinition,
  StaffingRequirements,
  SubstitutionRule,
  ValidationIssue,
} from '../types/schedule';
import {
  cellKey,
  computeRestHours,
  getEffectiveRequirementsForDay,
} from '../utils/cycle';

export interface DailyCoverageSummary {
  date: string;
  required: Record<string, number>;
  actual: Record<string, number>; // raw shift counts
  effective: Record<string, number>; // after applying fteWeight & 88-pair substitutions
  substitutionUsed: number; // number of 88 pairs applied
  isSatisfied: boolean;
}

export function evaluateDayCoverage(
  day: CycleDay,
  nurses: Nurse[],
  grid: ScheduleGrid,
  shiftsByCode: Record<string, ShiftDefinition>,
  staffing: StaffingRequirements,
  substitutionRules: SubstitutionRule[]
): DailyCoverageSummary {
  const required = getEffectiveRequirementsForDay(day, staffing);
  const actual: Record<string, number> = {};
  const effective: Record<string, number> = {};

  for (const nurse of nurses) {
    if (!nurse.active) continue;
    const cell = grid[cellKey(nurse.id, day.date)];
    if (!cell || !cell.shiftCode) continue;
    const shift = shiftsByCode[cell.shiftCode];
    if (!shift || !shift.isWork) continue;

    actual[shift.code] = (actual[shift.code] || 0) + 1;

    // Group fractional support shifts like D025 / E025 into their parent code
    if (shift.code === 'E025') {
      effective['E'] = (effective['E'] || 0) + shift.fteWeight;
    } else if (shift.code === 'D025') {
      effective['D'] = (effective['D'] || 0) + shift.fteWeight;
    } else {
      effective[shift.code] = (effective[shift.code] || 0) + shift.fteWeight;
    }
  }

  let substitutionUsed = 0;

  // Apply enabled substitution rules (e.g. D88 + E88 replaces E)
  for (const rule of substitutionRules) {
    if (!rule.enabled || !rule.dayTypes.includes(day.dayType)) continue;
    const countA = actual[rule.shiftA] || 0;
    const countB = actual[rule.shiftB] || 0;
    const pairs = Math.min(countA, countB, rule.maxPairsPerDay);
    if (pairs > 0) {
      substitutionUsed += pairs;
      effective[rule.replacesShift] =
        (effective[rule.replacesShift] || 0) + pairs * rule.replacesAmount;
      // Consume the substituted pairs from effective D88/E88 so they aren't flagged as extra
      effective[rule.shiftA] = Math.max(0, (effective[rule.shiftA] || 0) - pairs);
      effective[rule.shiftB] = Math.max(0, (effective[rule.shiftB] || 0) - pairs);
    }
  }

  let isSatisfied = true;
  for (const [code, reqCount] of Object.entries(required)) {
    if (reqCount <= 0) continue;
    const eff = effective[code] || 0;
    if (eff + 1e-6 < reqCount) {
      isSatisfied = false;
      break;
    }
  }

  return {
    date: day.date,
    required,
    actual,
    effective,
    substitutionUsed,
    isSatisfied,
  };
}

export function validateSchedule(
  days: CycleDay[],
  nurses: Nurse[],
  grid: ScheduleGrid,
  shifts: ShiftDefinition[],
  staffing: StaffingRequirements,
  substitutionRules: SubstitutionRule[],
  constraints: SchedulingConstraints
): {
  issues: ValidationIssue[];
  dailySummaries: Record<string, DailyCoverageSummary>;
  nurseStats: Record<string, NurseStats>;
} {
  const shiftsByCode: Record<string, ShiftDefinition> = {};
  for (const s of shifts) {
    shiftsByCode[s.code] = s;
  }

  const issues: ValidationIssue[] = [];
  const dailySummaries: Record<string, DailyCoverageSummary> = {};
  const activeNurses = nurses.filter((n) => n.active);

  // 1. Daily staffing & substitution pair checks
  for (const day of days) {
    const summary = evaluateDayCoverage(
      day,
      activeNurses,
      grid,
      shiftsByCode,
      staffing,
      substitutionRules
    );
    dailySummaries[day.date] = summary;

    if (day.isPrevCycle) continue;

    for (const [code, reqCount] of Object.entries(summary.required)) {
      if (reqCount <= 0) continue;
      const eff = summary.effective[code] || 0;
      const shiftName = shiftsByCode[code]?.name || code;
      if (eff + 1e-6 < reqCount) {
        issues.push({
          id: `under-${day.date}-${code}`,
          severity: 'error',
          type: 'understaffed',
          date: day.date,
          message: `${day.month}/${day.dayOfMonth}(${day.dayLabel}) ${shiftName}人力不足：需要 ${reqCount}，目前 ${Number(eff.toFixed(2))}`,
        });
      }
    }

    // Check unpaired D88/E88
    for (const rule of substitutionRules) {
      if (!rule.enabled || !rule.dayTypes.includes(day.dayType)) continue;
      const countA = summary.actual[rule.shiftA] || 0;
      const countB = summary.actual[rule.shiftB] || 0;
      if (countA !== countB) {
        issues.push({
          id: `pair-${day.date}-${rule.id}`,
          severity: 'warning',
          type: 'pair_mismatch',
          date: day.date,
          message: `${day.month}/${day.dayOfMonth}(${day.dayLabel}) ${shiftsByCode[rule.shiftA]?.name || rule.shiftA}(${countA}) 與 ${shiftsByCode[rule.shiftB]?.name || rule.shiftB}(${countB}) 未成對`,
        });
      }
    }
  }

  // 2. Per-nurse constraints & stats
  const nurseStats: Record<string, NurseStats> = {};

  for (const nurse of activeNurses) {
    const stats: NurseStats = {
      nurseId: nurse.id,
      offDays: 0,
      preRequestOffDays: 0,
      workDays: 0,
      totalHours: 0,
      weekendWorkDays: 0,
      shiftCounts: {},
    };

    let consecutiveWork = 0;
    let consecutiveHours = 0;
    let consecutiveNight = 0;

    for (let i = 0; i < days.length; i++) {
      const day = days[i];
      const cell = grid[cellKey(nurse.id, day.date)];
      const shift = cell?.shiftCode ? shiftsByCode[cell.shiftCode] : undefined;

      if (cell?.isPreRequest) {
        if (!day.isPrevCycle) {
          stats.preRequestOffDays += 1;
        }
        if (shift && shift.isWork && !day.isPrevCycle) {
          issues.push({
            id: `prereq-${nurse.id}-${day.date}`,
            severity: 'error',
            type: 'pre_request_violated',
            date: day.date,
            nurseId: nurse.id,
            message: `${nurse.name} ${day.month}/${day.dayOfMonth} 為預假，不可排入「${shift.name}」`,
          });
        }
      }

      if (!shift || !shift.isWork) {
        if (!day.isPrevCycle && shift && shift.code === 'OFF') {
          stats.offDays += 1;
        }
        consecutiveWork = 0;
        consecutiveHours = 0;
        consecutiveNight = 0;
        continue;
      }

      // Working shift
      if (!day.isPrevCycle) {
        stats.workDays += 1;
        stats.totalHours += shift.hours;
        stats.shiftCounts[shift.code] = (stats.shiftCounts[shift.code] || 0) + 1;
        if (day.dayOfWeek === 0 || day.dayOfWeek === 6 || day.isHoliday) {
          stats.weekendWorkDays += 1;
        }
      }

      if (!day.isPrevCycle && nurse.excludedShifts.includes(shift.code)) {
        issues.push({
          id: `excl-${nurse.id}-${day.date}`,
          severity: 'error',
          type: 'excluded_shift',
          date: day.date,
          nurseId: nurse.id,
          message: `${nurse.name} 設定不可排「${shift.name}」(${day.month}/${day.dayOfMonth})`,
        });
      }

      consecutiveWork += 1;
      consecutiveHours += shift.hours;
      if (!day.isPrevCycle && consecutiveWork > constraints.maxConsecutiveWorkDays) {
        issues.push({
          id: `consec-${nurse.id}-${day.date}`,
          severity: 'error',
          type: 'consecutive_days',
          date: day.date,
          nurseId: nurse.id,
          message: `${nurse.name} 至 ${day.month}/${day.dayOfMonth} 已連續上班 ${consecutiveWork} 天（上限 ${constraints.maxConsecutiveWorkDays} 天）`,
        });
      }
      if (!day.isPrevCycle && consecutiveHours > constraints.maxConsecutiveWorkHours) {
        issues.push({
          id: `consec-hrs-${nurse.id}-${day.date}`,
          severity: 'error',
          type: 'consecutive_hours',
          date: day.date,
          nurseId: nurse.id,
          message: `${nurse.name} 至 ${day.month}/${day.dayOfMonth} 連續上班累積已達 ${consecutiveHours} 小時（上限 ${constraints.maxConsecutiveWorkHours} 小時）`,
        });
      }

      if (shift.category === 'night') {
        consecutiveNight += 1;
        if (!day.isPrevCycle && consecutiveNight > constraints.maxConsecutiveNightShifts) {
          issues.push({
            id: `night-${nurse.id}-${day.date}`,
            severity: 'warning',
            type: 'consecutive_nights',
            date: day.date,
            nurseId: nurse.id,
            message: `${nurse.name} 至 ${day.month}/${day.dayOfMonth} 已連續夜班 ${consecutiveNight} 天（建議上限 ${constraints.maxConsecutiveNightShifts} 天）`,
          });
        }
      } else {
        consecutiveNight = 0;
      }

      // Check 11h rest interval with previous day
      if (i > 0 && !day.isPrevCycle) {
        const prevDay = days[i - 1];
        const prevCell = grid[cellKey(nurse.id, prevDay.date)];
        const prevShift = prevCell?.shiftCode
          ? shiftsByCode[prevCell.shiftCode]
          : undefined;
        const restHours = computeRestHours(prevShift, shift);
        if (restHours < constraints.minRestHours) {
          issues.push({
            id: `rest-${nurse.id}-${day.date}`,
            severity: 'error',
            type: 'rest_interval',
            date: day.date,
            nurseId: nurse.id,
            message: `${nurse.name} ${prevDay.month}/${prevDay.dayOfMonth}(${prevShift?.shortLabel}) 接 ${day.month}/${day.dayOfMonth}(${shift.shortLabel}) 僅休 ${restHours} 小時（低於 ${constraints.minRestHours} 小時）`,
          });
        }
      }
    }

    nurseStats[nurse.id] = stats;
  }

  return { issues, dailySummaries, nurseStats };
}
