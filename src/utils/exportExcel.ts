import * as XLSX from 'xlsx';
import type {
  CycleDay,
  Nurse,
  NurseStats,
  ScheduleGrid,
  ShiftDefinition,
} from '../types/schedule';
import { cellKey } from './cycle';

export function exportScheduleToExcel(
  cycleLabel: string,
  days: CycleDay[],
  nurses: Nurse[],
  grid: ScheduleGrid,
  shifts: ShiftDefinition[],
  nurseStats: Record<string, NurseStats>
): void {
  const shiftsByCode: Record<string, ShiftDefinition> = {};
  for (const s of shifts) {
    shiftsByCode[s.code] = s;
  }

  const activeNurses = nurses.filter((n) => n.active);
  const workShifts = shifts.filter((s) => s.isWork);

  const headerRow1 = [
    '員編',
    '姓名',
    '職級',
    ...days.map((d) => `${d.month}/${d.dayOfMonth}(${d.dayLabel})`),
    '休假天數',
    '預假天數',
    '總工時',
    ...workShifts.map((s) => s.name),
  ];

  const rows: (string | number)[][] = [headerRow1];

  for (const nurse of activeNurses) {
    const stats = nurseStats[nurse.id];
    const dayCells = days.map((d) => {
      const cell = grid[cellKey(nurse.id, d.date)];
      if (!cell || !cell.shiftCode) return '';
      const label = shiftsByCode[cell.shiftCode]?.shortLabel || cell.shiftCode;
      return cell.isPreRequest ? `${label}(預)` : label;
    });

    rows.push([
      nurse.employeeId,
      nurse.name,
      nurse.level,
      ...dayCells,
      stats?.offDays ?? 0,
      stats?.preRequestOffDays ?? 0,
      stats?.totalHours ?? 0,
      ...workShifts.map((s) => stats?.shiftCounts[s.code] ?? 0),
    ]);
  }

  // Daily coverage summary rows
  for (const ws of workShifts) {
    const counts = days.map((d) => {
      let c = 0;
      for (const n of activeNurses) {
        if (grid[cellKey(n.id, d.date)]?.shiftCode === ws.code) c += 1;
      }
      return c;
    });
    rows.push(['', `${ws.name}人數`, '', ...counts]);
  }

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, '護理師班表');

  XLSX.writeFile(workbook, `長庚護理師班表_${cycleLabel}.xlsx`);
}
