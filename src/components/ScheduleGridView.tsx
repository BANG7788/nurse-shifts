import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarOff,
  CheckCircle2,
  Download,
  Eraser,
  Lock,
  Paintbrush,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { COLOR_THEME_STYLES } from '../data/defaults';
import type { DailyCoverageSummary } from '../engine/validator';
import type {
  CycleDay,
  Nurse,
  NurseStats,
  ScheduleGrid,
  SchedulingConstraints,
  ShiftDefinition,
  ValidationIssue,
} from '../types/schedule';
import { cellKey, getTargetOffDays } from '../utils/cycle';

type EditMode = 'prerequest' | 'paint' | 'lock';

interface ScheduleGridViewProps {
  days: CycleDay[];
  nurses: Nurse[];
  grid: ScheduleGrid;
  shifts: ShiftDefinition[];
  constraints: SchedulingConstraints;
  issues: ValidationIssue[];
  dailySummaries: Record<string, DailyCoverageSummary>;
  nurseStats: Record<string, NurseStats>;
  onUpdateCell: (
    nurseId: string,
    date: string,
    updater: (prev: ScheduleGrid[string] | undefined) => ScheduleGrid[string]
  ) => void;
  onToggleHoliday: (date: string) => void;
  onAutoSchedule: () => void;
  onClearUnlocked: () => void;
  onExportExcel: () => void;
}

export const ScheduleGridView: React.FC<ScheduleGridViewProps> = ({
  days,
  nurses,
  grid,
  shifts,
  constraints,
  issues,
  dailySummaries,
  nurseStats,
  onUpdateCell,
  onToggleHoliday,
  onAutoSchedule,
  onClearUnlocked,
  onExportExcel,
}) => {
  const [editMode, setEditMode] = useState<EditMode>('prerequest');
  const [selectedShiftCode, setSelectedShiftCode] = useState<string>('D');

  const activeNurses = useMemo(() => nurses.filter((n) => n.active), [nurses]);

  const shiftsByCode = useMemo(() => {
    const map: Record<string, ShiftDefinition> = {};
    for (const s of shifts) map[s.code] = s;
    return map;
  }, [shifts]);

  const cellErrors = useMemo(() => {
    const map = new Map<string, ValidationIssue[]>();
    for (const issue of issues) {
      if (issue.nurseId && issue.date) {
        const k = cellKey(issue.nurseId, issue.date);
        const list = map.get(k) || [];
        list.push(issue);
        map.set(k, list);
      }
    }
    return map;
  }, [issues]);

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  const handleCellClick = (nurseId: string, date: string) => {
    if (editMode === 'prerequest') {
      onUpdateCell(nurseId, date, (prev) => {
        const isCurrentlyPreReq = prev?.isPreRequest ?? false;
        if (isCurrentlyPreReq) {
          return { shiftCode: '', isPreRequest: false, isLocked: false };
        }
        return { shiftCode: 'OFF', isPreRequest: true, isLocked: true };
      });
    } else if (editMode === 'paint') {
      onUpdateCell(nurseId, date, () => {
        if (selectedShiftCode === '__CLEAR__') {
          return { shiftCode: '', isPreRequest: false, isLocked: false };
        }
        return {
          shiftCode: selectedShiftCode,
          isPreRequest: false,
          isLocked: true,
        };
      });
    } else if (editMode === 'lock') {
      onUpdateCell(nurseId, date, (prev) => {
        if (!prev || !prev.shiftCode) {
          return { shiftCode: '', isPreRequest: false, isLocked: false };
        }
        return {
          ...prev,
          isLocked: !prev.isLocked,
          isPreRequest: prev.isLocked ? false : prev.isPreRequest,
        };
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 mr-1">
            點擊模式：
          </span>
          <button
            type="button"
            onClick={() => setEditMode('prerequest')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
              editMode === 'prerequest'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <CalendarOff className="w-4 h-4" />
            預假標記
          </button>
          <button
            type="button"
            onClick={() => setEditMode('paint')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
              editMode === 'paint'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Paintbrush className="w-4 h-4" />
            手動排班
          </button>
          <button
            type="button"
            onClick={() => setEditMode('lock')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
              editMode === 'lock'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Lock className="w-4 h-4" />
            鎖定/解鎖
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAutoSchedule}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-teal-600 text-white hover:bg-teal-700 shadow-sm transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            一鍵自動排班
          </button>
          <button
            type="button"
            onClick={onClearUnlocked}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition cursor-pointer"
          >
            <Eraser className="w-4 h-4" />
            清除未鎖定
          </button>
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium bg-slate-800 text-white hover:bg-slate-900 transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            匯出 Excel
          </button>
        </div>
      </div>

      {/* Paint Palette (when in paint mode) */}
      {editMode === 'paint' && (
        <div className="bg-teal-50/70 border border-teal-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-teal-800 mr-1">
            選擇要填入的班別：
          </span>
          {shifts.map((s) => {
            const theme = COLOR_THEME_STYLES[s.color];
            const active = selectedShiftCode === s.code;
            return (
              <button
                key={s.code}
                type="button"
                onClick={() => setSelectedShiftCode(s.code)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition cursor-pointer ${
                  theme.badge
                } ${active ? 'ring-2 ring-teal-600 ring-offset-1' : 'opacity-80 hover:opacity-100'}`}
              >
                {s.shortLabel} ({s.name})
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setSelectedShiftCode('__CLEAR__')}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold border border-slate-300 bg-white text-slate-600 transition cursor-pointer ${
              selectedShiftCode === '__CLEAR__' ? 'ring-2 ring-teal-600 ring-offset-1' : ''
            }`}
          >
            清除空格
          </button>
        </div>
      )}

      {/* Status Banner */}
      <div
        className={`rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm ${
          errorCount === 0 && warningCount === 0
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : errorCount > 0
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-amber-50 border-amber-200 text-amber-800'
        }`}
      >
        <div className="flex items-center gap-2 font-medium">
          {errorCount === 0 && warningCount === 0 ? (
            <>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>所有每日人力需求、預假優先與勞基法排班規則皆已滿足。</span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                檢核結果：{errorCount} 項錯誤、{warningCount} 項提醒
              </span>
            </>
          )}
        </div>
        <span className="text-xs opacity-75">
          提示：點擊日期表頭可切換「國定假日/紅字」；預假格會優先保留為休假
        </span>
      </div>

      {/* Main Matrix */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200">
                <th className="sticky left-0 z-20 bg-slate-100 px-3 py-2 text-left font-semibold text-slate-700 border-r border-slate-200 min-w-[120px]">
                  護理師
                </th>
                {days.map((d, idx) => {
                  const isWeekend = d.dayOfWeek === 0 || d.dayOfWeek === 6 || d.isHoliday;
                  const isPrevBoundary =
                    d.isPrevCycle && !days[idx + 1]?.isPrevCycle;
                  return (
                    <th
                      key={d.date}
                      onClick={() => !d.isPrevCycle && onToggleHoliday(d.date)}
                      title={
                        d.isPrevCycle
                          ? `${d.date}（上期最後6天參考，可手動填入班別以利銜接）`
                          : `${d.date}（點擊切換國定假日）`
                      }
                      className={`px-1 py-1.5 text-center font-medium border-r border-slate-200 min-w-[42px] select-none transition ${
                        isPrevBoundary ? 'border-r-2 border-r-teal-600' : ''
                      } ${
                        d.isPrevCycle
                          ? 'bg-slate-200/80 text-slate-600'
                          : isWeekend
                            ? 'bg-rose-50/90 text-rose-700 cursor-pointer hover:bg-slate-200/70'
                            : 'text-slate-700 cursor-pointer hover:bg-slate-200/70'
                      }`}
                    >
                      {d.isPrevCycle && (
                        <div className="text-[8px] font-bold text-slate-500 leading-none mb-0.5">
                          上期
                        </div>
                      )}
                      <div className="text-[11px] leading-tight">
                        {d.month}/{d.dayOfMonth}
                      </div>
                      <div className="text-[10px] font-bold">
                        {d.dayLabel}
                        {!d.isPrevCycle && d.isHoliday ? '假' : ''}
                      </div>
                    </th>
                  );
                })}
                <th className="px-2 py-2 text-center font-semibold text-slate-700 border-l border-slate-200 bg-slate-100 min-w-[56px]">
                  休/應休
                </th>
                <th className="px-2 py-2 text-center font-semibold text-slate-700 bg-slate-100 min-w-[44px]">
                  大夜
                </th>
                <th className="px-2 py-2 text-center font-semibold text-slate-700 bg-slate-100 min-w-[44px]">
                  小夜
                </th>
                <th className="px-2 py-2 text-center font-semibold text-slate-700 bg-slate-100 min-w-[48px]">
                  工時
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {activeNurses.map((nurse) => {
                const stats = nurseStats[nurse.id];
                const targetOff = getTargetOffDays(days, constraints, nurse.targetOffDays);
                const offDiff = (stats?.offDays ?? 0) - targetOff;

                return (
                  <tr key={nurse.id} className="hover:bg-slate-50/60">
                    <td className="sticky left-0 z-10 bg-white px-3 py-1.5 border-r border-slate-200">
                      <div className="font-semibold text-slate-800 leading-tight">
                        {nurse.name}
                      </div>
                      <div className="text-[10px] text-slate-500 flex items-center gap-1">
                        <span>{nurse.level}</span>
                        {nurse.excludedShifts.length > 0 && (
                          <span className="text-rose-600 font-medium">
                            (免{nurse.excludedShifts.join('/')})
                          </span>
                        )}
                      </div>
                    </td>

                    {days.map((d, idx) => {
                      const k = cellKey(nurse.id, d.date);
                      const cell = grid[k];
                      const shift = cell?.shiftCode ? shiftsByCode[cell.shiftCode] : undefined;
                      const theme = shift ? COLOR_THEME_STYLES[shift.color] : null;
                      const errs = cellErrors.get(k);
                      const hasError = errs && errs.some((e) => e.severity === 'error');
                      const isWeekend =
                        d.dayOfWeek === 0 || d.dayOfWeek === 6 || d.isHoliday;
                      const isPrevBoundary =
                        d.isPrevCycle && !days[idx + 1]?.isPrevCycle;

                      return (
                        <td
                          key={d.date}
                          onClick={() => handleCellClick(nurse.id, d.date)}
                          title={
                            errs?.map((e) => e.message).join('\n') ||
                            `${nurse.name} ${d.month}/${d.dayOfMonth}${d.isPrevCycle ? ' (上期參考)' : ''}`
                          }
                          className={`p-0.5 border-r border-slate-200 text-center cursor-pointer select-none transition ${
                            isPrevBoundary ? 'border-r-2 border-r-teal-600' : ''
                          } ${
                            d.isPrevCycle
                              ? 'bg-slate-100/90'
                              : isWeekend
                                ? 'bg-rose-50/30'
                                : ''
                          }`}
                        >
                          <div
                            className={`relative h-8 rounded flex items-center justify-center font-semibold border transition ${
                              d.isPrevCycle ? 'opacity-80' : ''
                            } ${
                              theme
                                ? `${theme.bg} ${theme.text} ${theme.border}`
                                : 'bg-white border-dashed border-slate-200 text-slate-300 hover:border-slate-400'
                            } ${hasError ? 'ring-2 ring-rose-500' : ''}`}
                          >
                            <span>
                              {shift ? shift.shortLabel : '·'}
                            </span>
                            {cell?.isPreRequest && (
                              <span className="absolute top-0 right-0.5 text-[8px] font-bold text-rose-600">
                                預
                              </span>
                            )}
                            {!cell?.isPreRequest && cell?.isLocked && (
                              <Lock className="absolute top-0.5 right-0.5 w-2.5 h-2.5 text-slate-500 opacity-75" />
                            )}
                          </div>
                        </td>
                      );
                    })}

                    <td
                      className={`px-2 py-1.5 text-center border-l border-slate-200 font-semibold ${
                        offDiff < 0
                          ? 'text-rose-600'
                          : offDiff > 0
                            ? 'text-emerald-600'
                            : 'text-slate-700'
                      }`}
                    >
                      {stats?.offDays ?? 0}/{targetOff}
                    </td>
                    <td className="px-2 py-1.5 text-center text-indigo-700 font-medium">
                      {(stats?.shiftCounts['N'] || 0) + (stats?.shiftCounts['E88'] || 0)}
                    </td>
                    <td className="px-2 py-1.5 text-center text-amber-700 font-medium">
                      {stats?.shiftCounts['E'] || 0}
                    </td>
                    <td className="px-2 py-1.5 text-center text-slate-700 font-medium">
                      {stats?.totalHours ?? 0}
                    </td>
                  </tr>
                );
              })}
            </tbody>

            {/* Daily Coverage Footer */}
            <tfoot>
              <tr className="bg-slate-50 border-t-2 border-slate-300">
                <td className="sticky left-0 z-10 bg-slate-100 px-3 py-2 font-semibold text-slate-700 border-r border-slate-200">
                  人力檢核
                </td>
                {days.map((d, idx) => {
                  const isPrevBoundary =
                    d.isPrevCycle && !days[idx + 1]?.isPrevCycle;
                  if (d.isPrevCycle) {
                    return (
                      <td
                        key={d.date}
                        className={`px-0.5 py-1.5 text-center border-r border-slate-200 bg-slate-200/60 text-slate-500 text-[9px] align-middle ${
                          isPrevBoundary ? 'border-r-2 border-r-teal-600' : ''
                        }`}
                      >
                        上期
                      </td>
                    );
                  }
                  const summary = dailySummaries[d.date];
                  const ok = summary?.isSatisfied ?? false;
                  return (
                    <td
                      key={d.date}
                      className={`px-0.5 py-1.5 text-center border-r border-slate-200 align-top ${
                        ok ? 'bg-emerald-50/60' : 'bg-rose-50'
                      }`}
                    >
                      {summary &&
                        Object.entries(summary.required).map(([code, req]) => {
                          if (req <= 0) return null;
                          const eff = summary.effective[code] || 0;
                          const met = eff + 1e-6 >= req;
                          const label = shiftsByCode[code]?.shortLabel || code;
                          return (
                            <div
                              key={code}
                              className={`text-[9px] leading-tight font-medium ${
                                met ? 'text-emerald-700' : 'text-rose-700 font-bold'
                              }`}
                            >
                              {label}
                              {Number(eff.toFixed(2))}/{req}
                            </div>
                          );
                        })}
                      {summary && summary.substitutionUsed > 0 && (
                        <div className="text-[8px] text-teal-700 font-semibold mt-0.5">
                          88×{summary.substitutionUsed}
                        </div>
                      )}
                    </td>
                  );
                })}
                <td colSpan={4} className="px-2 py-2 text-center text-slate-500 text-[11px]">
                  <span className="inline-flex items-center gap-1">
                    <Unlock className="w-3 h-3" /> 點擊格位依模式編輯
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Validation Issues List */}
      {issues.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-800 mb-2 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            排班規則與人力檢核明細 ({issues.length})
          </h3>
          <div className="max-h-48 overflow-y-auto space-y-1 text-xs">
            {issues.map((issue) => (
              <div
                key={issue.id}
                className={`px-2.5 py-1.5 rounded-md flex items-center gap-2 ${
                  issue.severity === 'error'
                    ? 'bg-rose-50 text-rose-800'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                <span className="font-bold">
                  {issue.severity === 'error' ? '[錯誤]' : '[提醒]'}
                </span>
                <span>{issue.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
