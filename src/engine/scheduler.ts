import type {
  CycleDay,
  Nurse,
  ScheduleGrid,
  SchedulingConstraints,
  ShiftDefinition,
  StaffingRequirements,
  SubstitutionRule,
} from '../types/schedule';
import {
  cellKey,
  computeRestHours,
  getEffectiveRequirementsForDay,
  getTargetOffDays,
} from '../utils/cycle';
import { validateSchedule } from './validator';

export interface AutoScheduleResult {
  grid: ScheduleGrid;
  issuesCount: number;
  errorCount: number;
  warningCount: number;
}

interface NurseTracker {
  nurse: Nurse;
  targetWorkDays: number;
  workDays: number;
  weekendDays: number;
  shiftCounts: Record<string, number>;
}

function buildShiftSlotsForDay(
  day: CycleDay,
  required: Record<string, number>,
  lockedCounts: Record<string, number>,
  shiftsByCode: Record<string, ShiftDefinition>
): string[] {
  const slots: string[] = [];

  for (const [code, reqVal] of Object.entries(required)) {
    const locked = lockedCounts[code] || 0;
    let remaining = Math.max(0, reqVal - locked);

    // Handle fractional support (e.g. Saturday E = 1.25 -> 1x E + 1x E025)
    const whole = Math.floor(remaining + 1e-6);
    const frac = remaining - whole;

    for (let i = 0; i < whole; i++) {
      slots.push(code);
    }

    if (frac > 0.05) {
      if (code === 'E' && shiftsByCode['E025']) {
        const locked025 = lockedCounts['E025'] || 0;
        if (locked025 === 0) {
          slots.push('E025');
        }
      } else if (code === 'D' && shiftsByCode['D025']) {
        const lockedD025 = lockedCounts['D025'] || 0;
        if (lockedD025 === 0) {
          slots.push('D025');
        }
      } else {
        // Fallback: round up if no fractional support shift exists
        slots.push(code);
      }
    }
  }

  // Sort slots: Night first, then Evening, then Day (most constrained first)
  const priority: Record<string, number> = {
    night: 0,
    evening: 1,
    day: 2,
    off: 3,
  };
  slots.sort((a, b) => {
    const pa = priority[shiftsByCode[a]?.category || 'day'] ?? 2;
    const pb = priority[shiftsByCode[b]?.category || 'day'] ?? 2;
    return pa - pb;
  });

  // Also ensure any locked D88/E88 pairs are noted (already handled by lockedCounts)
  void day;
  return slots;
}

function getConsecutiveWorkIfAssigned(
  nurseId: string,
  dayIndex: number,
  days: CycleDay[],
  grid: ScheduleGrid,
  shiftsByCode: Record<string, ShiftDefinition>
): number {
  let count = 1;
  // Backward
  for (let i = dayIndex - 1; i >= 0; i--) {
    const cell = grid[cellKey(nurseId, days[i].date)];
    const s = cell?.shiftCode ? shiftsByCode[cell.shiftCode] : undefined;
    if (s && s.isWork) {
      count += 1;
    } else {
      break;
    }
  }
  // Forward (in case of locked shifts ahead)
  for (let i = dayIndex + 1; i < days.length; i++) {
    const cell = grid[cellKey(nurseId, days[i].date)];
    const s = cell?.shiftCode ? shiftsByCode[cell.shiftCode] : undefined;
    if (s && s.isWork) {
      count += 1;
    } else {
      break;
    }
  }
  return count;
}

function getConsecutiveHoursIfAssigned(
  nurseId: string,
  dayIndex: number,
  candidateHours: number,
  days: CycleDay[],
  grid: ScheduleGrid,
  shiftsByCode: Record<string, ShiftDefinition>
): number {
  let hours = candidateHours;
  for (let i = dayIndex - 1; i >= 0; i--) {
    const cell = grid[cellKey(nurseId, days[i].date)];
    const s = cell?.shiftCode ? shiftsByCode[cell.shiftCode] : undefined;
    if (s && s.isWork) {
      hours += s.hours;
    } else {
      break;
    }
  }
  for (let i = dayIndex + 1; i < days.length; i++) {
    const cell = grid[cellKey(nurseId, days[i].date)];
    const s = cell?.shiftCode ? shiftsByCode[cell.shiftCode] : undefined;
    if (s && s.isWork) {
      hours += s.hours;
    } else {
      break;
    }
  }
  return hours;
}

function getConsecutiveNightIfAssigned(
  nurseId: string,
  dayIndex: number,
  days: CycleDay[],
  grid: ScheduleGrid,
  shiftsByCode: Record<string, ShiftDefinition>
): number {
  let count = 1;
  for (let i = dayIndex - 1; i >= 0; i--) {
    const cell = grid[cellKey(nurseId, days[i].date)];
    const s = cell?.shiftCode ? shiftsByCode[cell.shiftCode] : undefined;
    if (s && s.category === 'night') {
      count += 1;
    } else {
      break;
    }
  }
  for (let i = dayIndex + 1; i < days.length; i++) {
    const cell = grid[cellKey(nurseId, days[i].date)];
    const s = cell?.shiftCode ? shiftsByCode[cell.shiftCode] : undefined;
    if (s && s.category === 'night') {
      count += 1;
    } else {
      break;
    }
  }
  return count;
}

function canAssignShift(
  nurse: Nurse,
  shiftCode: string,
  dayIndex: number,
  days: CycleDay[],
  grid: ScheduleGrid,
  shiftsByCode: Record<string, ShiftDefinition>,
  constraints: SchedulingConstraints
): boolean {
  const day = days[dayIndex];
  const existing = grid[cellKey(nurse.id, day.date)];
  if (existing && (existing.shiftCode !== '' || existing.isPreRequest || existing.isLocked)) {
    return false;
  }

  if (nurse.excludedShifts.includes(shiftCode)) {
    return false;
  }

  const candidateShift = shiftsByCode[shiftCode];
  if (!candidateShift || !candidateShift.isWork) return false;

  // Check rest hours with dayIndex - 1
  if (dayIndex > 0) {
    const prevCell = grid[cellKey(nurse.id, days[dayIndex - 1].date)];
    const prevShift = prevCell?.shiftCode ? shiftsByCode[prevCell.shiftCode] : undefined;
    if (computeRestHours(prevShift, candidateShift) < constraints.minRestHours) {
      return false;
    }
  }

  // Check rest hours with dayIndex + 1 (if locked)
  if (dayIndex < days.length - 1) {
    const nextCell = grid[cellKey(nurse.id, days[dayIndex + 1].date)];
    const nextShift = nextCell?.shiftCode ? shiftsByCode[nextCell.shiftCode] : undefined;
    if (computeRestHours(candidateShift, nextShift) < constraints.minRestHours) {
      return false;
    }
  }

  if (
    getConsecutiveWorkIfAssigned(nurse.id, dayIndex, days, grid, shiftsByCode) >
    constraints.maxConsecutiveWorkDays
  ) {
    return false;
  }

  if (
    getConsecutiveHoursIfAssigned(
      nurse.id,
      dayIndex,
      candidateShift.hours,
      days,
      grid,
      shiftsByCode
    ) > constraints.maxConsecutiveWorkHours
  ) {
    return false;
  }

  if (candidateShift.category === 'night') {
    if (
      getConsecutiveNightIfAssigned(nurse.id, dayIndex, days, grid, shiftsByCode) >
      constraints.maxConsecutiveNightShifts
    ) {
      return false;
    }
  }

  return true;
}

function scoreCandidate(
  tracker: NurseTracker,
  shiftCode: string,
  dayIndex: number,
  days: CycleDay[],
  grid: ScheduleGrid,
  shiftsByCode: Record<string, ShiftDefinition>,
  constraints: SchedulingConstraints,
  avgShiftCount: number
): number {
  const day = days[dayIndex];
  let score = 0;

  // 1. Remaining work capacity (crucial for hitting target off days)
  const remainingNeeded = tracker.targetWorkDays - tracker.workDays;
  score += remainingNeeded * 12;

  // 2. Fairness on this specific shift type
  const fairnessWeight =
    constraints.fairnessPriority === 'high'
      ? 10
      : constraints.fairnessPriority === 'medium'
        ? 5
        : 2;
  const currentShiftCount = tracker.shiftCounts[shiftCode] || 0;
  score += (avgShiftCount - currentShiftCount) * fairnessWeight;

  // 3. Weekend fairness
  if (day.dayOfWeek === 0 || day.dayOfWeek === 6 || day.isHoliday) {
    score -= tracker.weekendDays * 4;
  }

  // 4. Continuity bonus (prefer block scheduling over switching shifts every day)
  if (dayIndex > 0) {
    const prevCell = grid[cellKey(tracker.nurse.id, days[dayIndex - 1].date)];
    const prevCode = prevCell?.shiftCode;
    if (prevCode === shiftCode) {
      score += 8; // Same shift block bonus
    } else if (prevCode && prevCode !== 'OFF') {
      const prevCat = shiftsByCode[prevCode]?.category;
      const curCat = shiftsByCode[shiftCode]?.category;
      if (prevCat && curCat && prevCat !== curCat) {
        score -= 4; // Avoid unnecessary shift switching
      }
    }
  }

  // 5. Avoid leaving a nurse with negative work-day budget
  if (tracker.workDays >= tracker.targetWorkDays) {
    score -= 25;
  }

  return score;
}

export function runAutoSchedule(
  days: CycleDay[],
  nurses: Nurse[],
  currentGrid: ScheduleGrid,
  shifts: ShiftDefinition[],
  staffing: StaffingRequirements,
  substitutionRules: SubstitutionRule[],
  constraints: SchedulingConstraints
): AutoScheduleResult {
  const activeNurses = nurses.filter((n) => n.active);
  const shiftsByCode: Record<string, ShiftDefinition> = {};
  for (const s of shifts) {
    shiftsByCode[s.code] = s;
  }

  // Clone grid, preserving pre-requests and locked cells
  const grid: ScheduleGrid = {};
  const trackers: Record<string, NurseTracker> = {};

  const currentCycleDaysCount = days.filter((d) => !d.isPrevCycle).length;

  for (const nurse of activeNurses) {
    const targetOff = getTargetOffDays(days, constraints, nurse.targetOffDays);
    trackers[nurse.id] = {
      nurse,
      targetWorkDays: Math.max(0, currentCycleDaysCount - targetOff),
      workDays: 0,
      weekendDays: 0,
      shiftCounts: {},
    };

    for (const day of days) {
      const key = cellKey(nurse.id, day.date);
      const existing = currentGrid[key];

      if (day.isPrevCycle) {
        // Keep previous cycle carryover days as read-only context
        if (existing) {
          grid[key] = { ...existing };
        }
        continue;
      }

      if (existing?.isPreRequest && constraints.prioritizePreRequests) {
        grid[key] = {
          shiftCode: 'OFF',
          isPreRequest: true,
          isLocked: true,
        };
      } else if (existing?.isLocked && existing.shiftCode) {
        grid[key] = { ...existing };
        const s = shiftsByCode[existing.shiftCode];
        if (s && s.isWork) {
          trackers[nurse.id].workDays += 1;
          trackers[nurse.id].shiftCounts[s.code] =
            (trackers[nurse.id].shiftCounts[s.code] || 0) + 1;
          if (day.dayOfWeek === 0 || day.dayOfWeek === 6 || day.isHoliday) {
            trackers[nurse.id].weekendDays += 1;
          }
        }
      } else {
        grid[key] = {
          shiftCode: '',
          isPreRequest: existing?.isPreRequest || false,
          isLocked: false,
        };
      }
    }
  }

  // Assign day by day (skipping previous-cycle reference days)
  for (let dayIndex = 0; dayIndex < days.length; dayIndex++) {
    const day = days[dayIndex];
    if (day.isPrevCycle) continue;
    const required = getEffectiveRequirementsForDay(day, staffing);

    // Count locked work shifts on this day
    const lockedCounts: Record<string, number> = {};
    for (const nurse of activeNurses) {
      const cell = grid[cellKey(nurse.id, day.date)];
      if (cell?.shiftCode && shiftsByCode[cell.shiftCode]?.isWork) {
        lockedCounts[cell.shiftCode] = (lockedCounts[cell.shiftCode] || 0) + 1;
      }
    }

    // Check if any enabled substitution rule already has locked D88/E88 reducing E
    const effectiveReq = { ...required };
    for (const rule of substitutionRules) {
      if (!rule.enabled || !rule.dayTypes.includes(day.dayType)) continue;
      const lockedPairs = Math.min(
        lockedCounts[rule.shiftA] || 0,
        lockedCounts[rule.shiftB] || 0,
        rule.maxPairsPerDay
      );
      if (lockedPairs > 0 && effectiveReq[rule.replacesShift]) {
        effectiveReq[rule.replacesShift] = Math.max(
          0,
          effectiveReq[rule.replacesShift] - lockedPairs * rule.replacesAmount
        );
      }
    }

    const slots = buildShiftSlotsForDay(day, effectiveReq, lockedCounts, shiftsByCode);
    const unassignedSlots: string[] = [];

    for (const shiftCode of slots) {
      const eligible = activeNurses.filter((n) =>
        canAssignShift(n, shiftCode, dayIndex, days, grid, shiftsByCode, constraints)
      );

      if (eligible.length === 0) {
        unassignedSlots.push(shiftCode);
        continue;
      }

      const totalOfShift = activeNurses.reduce(
        (acc, n) => acc + (trackers[n.id].shiftCounts[shiftCode] || 0),
        0
      );
      const avgShift = totalOfShift / Math.max(1, activeNurses.length);

      eligible.sort((a, b) => {
        const sa = scoreCandidate(
          trackers[a.id],
          shiftCode,
          dayIndex,
          days,
          grid,
          shiftsByCode,
          constraints,
          avgShift
        );
        const sb = scoreCandidate(
          trackers[b.id],
          shiftCode,
          dayIndex,
          days,
          grid,
          shiftsByCode,
          constraints,
          avgShift
        );
        return sb - sa;
      });

      const chosen = eligible[0];
      grid[cellKey(chosen.id, day.date)] = {
        shiftCode,
        isPreRequest: false,
        isLocked: false,
      };
      trackers[chosen.id].workDays += 1;
      trackers[chosen.id].shiftCounts[shiftCode] =
        (trackers[chosen.id].shiftCounts[shiftCode] || 0) + 1;
      if (day.dayOfWeek === 0 || day.dayOfWeek === 6 || day.isHoliday) {
        trackers[chosen.id].weekendDays += 1;
      }
    }

    // Try 88-pair substitution if an E slot could not be filled normally
    if (unassignedSlots.length > 0) {
      for (let i = unassignedSlots.length - 1; i >= 0; i--) {
        const missingCode = unassignedSlots[i];
        const matchingRule = substitutionRules.find(
          (r) =>
            r.enabled &&
            r.dayTypes.includes(day.dayType) &&
            r.replacesShift === missingCode
        );
        if (!matchingRule) continue;

        const eligA = activeNurses.filter((n) =>
          canAssignShift(n, matchingRule.shiftA, dayIndex, days, grid, shiftsByCode, constraints)
        );
        const eligB = activeNurses.filter((n) =>
          canAssignShift(n, matchingRule.shiftB, dayIndex, days, grid, shiftsByCode, constraints)
        );

        const nurseA = eligA[0];
        const nurseB = eligB.find((n) => n.id !== nurseA?.id);
        if (nurseA && nurseB) {
          grid[cellKey(nurseA.id, day.date)] = {
            shiftCode: matchingRule.shiftA,
            isPreRequest: false,
            isLocked: false,
          };
          grid[cellKey(nurseB.id, day.date)] = {
            shiftCode: matchingRule.shiftB,
            isPreRequest: false,
            isLocked: false,
          };
          trackers[nurseA.id].workDays += 1;
          trackers[nurseB.id].workDays += 1;
          trackers[nurseA.id].shiftCounts[matchingRule.shiftA] =
            (trackers[nurseA.id].shiftCounts[matchingRule.shiftA] || 0) + 1;
          trackers[nurseB.id].shiftCounts[matchingRule.shiftB] =
            (trackers[nurseB.id].shiftCounts[matchingRule.shiftB] || 0) + 1;
          unassignedSlots.splice(i, 1);
        }
      }
    }

    // Note: Strict hard limit on maxConsecutiveWorkDays & maxConsecutiveWorkHours (no relaxed fallback)
    void unassignedSlots;

    // Fill remaining unassigned nurses on this day with OFF
    for (const nurse of activeNurses) {
      const key = cellKey(nurse.id, day.date);
      if (!grid[key]?.shiftCode) {
        grid[key] = {
          shiftCode: 'OFF',
          isPreRequest: grid[key]?.isPreRequest || false,
          isLocked: false,
        };
      }
    }
  }

  const validation = validateSchedule(
    days,
    activeNurses,
    grid,
    shifts,
    staffing,
    substitutionRules,
    constraints
  );

  return {
    grid,
    issuesCount: validation.issues.length,
    errorCount: validation.issues.filter((i) => i.severity === 'error').length,
    warningCount: validation.issues.filter((i) => i.severity === 'warning').length,
  };
}
