import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Settings2,
  Stethoscope,
  Users,
} from 'lucide-react';
import { ScheduleGridView } from './components/ScheduleGridView';
import { StaffingConfigView } from './components/StaffingConfigView';
import { StaffRosterView } from './components/StaffRosterView';
import { StatsView } from './components/StatsView';
import { runAutoSchedule } from './engine/scheduler';
import { validateSchedule } from './engine/validator';
import type { ScheduleGrid } from './types/schedule';
import { cellKey, generateCycleDays, getDefaultCycleTargetOffDays } from './utils/cycle';
import { exportScheduleToExcel } from './utils/exportExcel';
import { loadPersistedState, savePersistedState } from './utils/storage';

type TabKey = 'schedule' | 'config' | 'staff' | 'stats';

export function App() {
  const [persisted, setPersisted] = useState(() => loadPersistedState());
  const [activeTab, setActiveTab] = useState<TabKey>('schedule');

  // Default to current year/month (if today is before 21st, show current cycle starting prev month 21st; else current month 21st)
  const [cycleYearMonth, setCycleYearMonth] = useState(() => {
    const now = new Date();
    const startDay = persisted.constraints.cycleStartDay || 21;
    if (now.getDate() < startDay) {
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return { year: prev.getFullYear(), month: prev.getMonth() + 1 };
    }
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });

  useEffect(() => {
    savePersistedState(persisted);
  }, [persisted]);

  const cycleKey = `${cycleYearMonth.year}-${String(cycleYearMonth.month).padStart(2, '0')}`;
  const prevCycleDate = new Date(cycleYearMonth.year, cycleYearMonth.month - 2, 1);
  const prevCycleKey = `${prevCycleDate.getFullYear()}-${String(prevCycleDate.getMonth() + 1).padStart(2, '0')}`;

  const days = useMemo(
    () =>
      generateCycleDays(
        cycleYearMonth.year,
        cycleYearMonth.month,
        persisted.constraints.cycleStartDay,
        persisted.constraints.nationalHolidays,
        5
      ),
    [
      cycleYearMonth.year,
      cycleYearMonth.month,
      persisted.constraints.cycleStartDay,
      persisted.constraints.nationalHolidays,
    ]
  );

  const currentCycleDays = useMemo(
    () => days.filter((d) => !d.isPrevCycle),
    [days]
  );

  const currentGrid: ScheduleGrid = useMemo(() => {
    const raw = persisted.gridsByCycle[cycleKey] || {};
    const prevRaw = persisted.gridsByCycle[prevCycleKey] || {};
    const merged: ScheduleGrid = { ...raw };
    for (const d of days) {
      if (!d.isPrevCycle) continue;
      for (const n of persisted.nurses) {
        const k = cellKey(n.id, d.date);
        if (!merged[k] && prevRaw[k]) {
          merged[k] = prevRaw[k];
        }
      }
    }
    return merged;
  }, [persisted.gridsByCycle, persisted.nurses, cycleKey, prevCycleKey, days]);

  const validation = useMemo(
    () =>
      validateSchedule(
        days,
        persisted.nurses,
        currentGrid,
        persisted.shifts,
        persisted.staffing,
        persisted.substitutionRules,
        persisted.constraints
      ),
    [
      days,
      persisted.nurses,
      currentGrid,
      persisted.shifts,
      persisted.staffing,
      persisted.substitutionRules,
      persisted.constraints,
    ]
  );

  const setGridForCurrentCycle = (nextGrid: ScheduleGrid) => {
    setPersisted((prev) => ({
      ...prev,
      gridsByCycle: {
        ...prev.gridsByCycle,
        [cycleKey]: nextGrid,
      },
    }));
  };

  const handleUpdateCell = (
    nurseId: string,
    date: string,
    updater: (prev: ScheduleGrid[string] | undefined) => ScheduleGrid[string]
  ) => {
    const k = cellKey(nurseId, date);
    const nextCell = updater(currentGrid[k]);
    setGridForCurrentCycle({
      ...currentGrid,
      [k]: nextCell,
    });
  };

  const handleToggleHoliday = (date: string) => {
    setPersisted((prev) => {
      const exists = prev.constraints.nationalHolidays.includes(date);
      const nextHolidays = exists
        ? prev.constraints.nationalHolidays.filter((d) => d !== date)
        : [...prev.constraints.nationalHolidays, date];
      return {
        ...prev,
        constraints: {
          ...prev.constraints,
          nationalHolidays: nextHolidays,
        },
      };
    });
  };

  const handleAutoSchedule = () => {
    const result = runAutoSchedule(
      days,
      persisted.nurses,
      currentGrid,
      persisted.shifts,
      persisted.staffing,
      persisted.substitutionRules,
      persisted.constraints
    );
    setGridForCurrentCycle(result.grid);
  };

  const prevCycleDateSet = useMemo(
    () => new Set(days.filter((d) => d.isPrevCycle).map((d) => d.date)),
    [days]
  );

  const handleClearUnlocked = () => {
    const next: ScheduleGrid = {};
    for (const [k, cell] of Object.entries(currentGrid)) {
      const datePart = k.split('__')[1];
      if (cell.isPreRequest || cell.isLocked || (datePart && prevCycleDateSet.has(datePart))) {
        next[k] = cell;
      }
    }
    setGridForCurrentCycle(next);
  };

  const handleExportExcel = () => {
    exportScheduleToExcel(
      cycleKey,
      currentCycleDays,
      persisted.nurses,
      currentGrid,
      persisted.shifts,
      validation.nurseStats
    );
  };

  const shiftCycleMonth = (delta: number) => {
    setCycleYearMonth((prev) => {
      const d = new Date(prev.year, prev.month - 1 + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() + 1 };
    });
  };

  const firstDay = currentCycleDays[0];
  const lastDay = currentCycleDays[currentCycleDays.length - 1];
  const defaultOffCount = getDefaultCycleTargetOffDays(days);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 no-print">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                長庚護理師排班系統
              </h1>
              <p className="text-xs text-slate-500">
                每月 {persisted.constraints.cycleStartDay} 號起排班・預假優先・班別與人力可自訂
              </p>
            </div>
          </div>

          {/* Cycle Selector */}
          <div className="flex items-center gap-2 bg-slate-100 px-2 py-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => shiftCycleMonth(-1)}
              className="p-1.5 rounded-lg hover:bg-white text-slate-600 transition cursor-pointer"
              title="上一個排班週期"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="text-center px-2">
              <div className="text-sm font-bold text-slate-800">
                {cycleYearMonth.year}年 {cycleYearMonth.month}月期
              </div>
              <div className="text-[11px] text-slate-500">
                {firstDay?.month}/{firstDay?.dayOfMonth} ～ {lastDay?.month}/
                {lastDay?.dayOfMonth}（共 {currentCycleDays.length} 天・含上期前5天・建議休{' '}
                {persisted.constraints.offDaysMode === 'fixed'
                  ? persisted.constraints.fixedOffDays
                  : defaultOffCount}{' '}
                天）
              </div>
            </div>
            <button
              type="button"
              onClick={() => shiftCycleMonth(1)}
              className="p-1.5 rounded-lg hover:bg-white text-slate-600 transition cursor-pointer"
              title="下一個排班週期"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Navigation Tabs */}
          <nav className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('schedule')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                activeTab === 'schedule'
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-4 h-4" />
              排班表
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('config')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                activeTab === 'config'
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Settings2 className="w-4 h-4" />
              班別與人力設定
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('staff')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                activeTab === 'staff'
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-4 h-4" />
              人員管理
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('stats')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                activeTab === 'stats'
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              統計與匯出
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-5">
        {activeTab === 'schedule' && (
          <ScheduleGridView
            days={days}
            nurses={persisted.nurses}
            grid={currentGrid}
            shifts={persisted.shifts}
            constraints={persisted.constraints}
            issues={validation.issues}
            dailySummaries={validation.dailySummaries}
            nurseStats={validation.nurseStats}
            onUpdateCell={handleUpdateCell}
            onToggleHoliday={handleToggleHoliday}
            onAutoSchedule={handleAutoSchedule}
            onClearUnlocked={handleClearUnlocked}
            onExportExcel={handleExportExcel}
          />
        )}

        {activeTab === 'config' && (
          <StaffingConfigView
            shifts={persisted.shifts}
            staffing={persisted.staffing}
            substitutionRules={persisted.substitutionRules}
            constraints={persisted.constraints}
            onChangeShifts={(shifts) => setPersisted((p) => ({ ...p, shifts }))}
            onChangeStaffing={(staffing) => setPersisted((p) => ({ ...p, staffing }))}
            onChangeSubstitutionRules={(substitutionRules) =>
              setPersisted((p) => ({ ...p, substitutionRules }))
            }
            onChangeConstraints={(constraints) =>
              setPersisted((p) => ({ ...p, constraints }))
            }
          />
        )}

        {activeTab === 'staff' && (
          <StaffRosterView
            nurses={persisted.nurses}
            shifts={persisted.shifts}
            onChangeNurses={(nurses) => setPersisted((p) => ({ ...p, nurses }))}
          />
        )}

        {activeTab === 'stats' && (
          <StatsView
            days={days}
            nurses={persisted.nurses}
            shifts={persisted.shifts}
            constraints={persisted.constraints}
            nurseStats={validation.nurseStats}
            onExportExcel={handleExportExcel}
          />
        )}
      </main>
    </div>
  );
}

export default App;
