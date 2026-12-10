import React, { useState } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  COLOR_THEME_STYLES,
  DEFAULT_CONSTRAINTS,
  DEFAULT_SHIFTS,
  DEFAULT_STAFFING_REQUIREMENTS,
  DEFAULT_SUBSTITUTION_RULES,
} from '../data/defaults';
import type {
  DayType,
  SchedulingConstraints,
  ShiftCategory,
  ShiftColorTheme,
  ShiftDefinition,
  StaffingRequirements,
  SubstitutionRule,
} from '../types/schedule';

interface StaffingConfigViewProps {
  shifts: ShiftDefinition[];
  staffing: StaffingRequirements;
  substitutionRules: SubstitutionRule[];
  constraints: SchedulingConstraints;
  onChangeShifts: (shifts: ShiftDefinition[]) => void;
  onChangeStaffing: (staffing: StaffingRequirements) => void;
  onChangeSubstitutionRules: (rules: SubstitutionRule[]) => void;
  onChangeConstraints: (constraints: SchedulingConstraints) => void;
}

const DAY_TYPE_LABELS: Record<DayType, string> = {
  weekday: '週一 ～ 週五（平日）',
  saturday: '週六',
  sunday: '週日',
};

const COLOR_OPTIONS: { value: ShiftColorTheme; label: string }[] = [
  { value: 'sky', label: '天空藍' },
  { value: 'amber', label: '琥珀橘' },
  { value: 'indigo', label: '靛紫' },
  { value: 'emerald', label: '翠綠' },
  { value: 'teal', label: '青綠' },
  { value: 'violet', label: '紫羅蘭' },
  { value: 'rose', label: '玫瑰紅' },
  { value: 'slate', label: '灰' },
];

export const StaffingConfigView: React.FC<StaffingConfigViewProps> = ({
  shifts,
  staffing,
  substitutionRules,
  constraints,
  onChangeShifts,
  onChangeStaffing,
  onChangeSubstitutionRules,
  onChangeConstraints,
}) => {
  const [newShift, setNewShift] = useState<ShiftDefinition>({
    code: '',
    name: '',
    shortLabel: '',
    startTime: '08:00',
    endTime: '16:00',
    hours: 8,
    fteWeight: 1,
    category: 'day',
    color: 'teal',
    isWork: true,
  });

  const workShifts = shifts.filter((s) => s.isWork);

  const handleReqChange = (dayType: DayType, code: string, value: string) => {
    const num = parseFloat(value);
    const next = { ...staffing, [dayType]: { ...staffing[dayType] } };
    if (isNaN(num) || num <= 0) {
      delete next[dayType][code];
    } else {
      next[dayType][code] = num;
    }
    onChangeStaffing(next);
  };

  const handleAddShift = (e: React.FormEvent) => {
    e.preventDefault();
    const code = newShift.code.trim().toUpperCase();
    if (!code || !newShift.name.trim()) return;
    if (shifts.some((s) => s.code === code)) {
      alert(`班別代碼 ${code} 已存在`);
      return;
    }
    onChangeShifts([
      ...shifts,
      {
        ...newShift,
        code,
        shortLabel: newShift.shortLabel.trim() || code,
      },
    ]);
    setNewShift({
      code: '',
      name: '',
      shortLabel: '',
      startTime: '08:00',
      endTime: '16:00',
      hours: 8,
      fteWeight: 1,
      category: 'day',
      color: 'teal',
      isWork: true,
    });
  };

  const handleDeleteShift = (code: string) => {
    onChangeShifts(shifts.filter((s) => s.code !== code));
  };

  const handleResetDefaults = () => {
    onChangeShifts(DEFAULT_SHIFTS);
    onChangeStaffing(DEFAULT_STAFFING_REQUIREMENTS);
    onChangeSubstitutionRules(DEFAULT_SUBSTITUTION_RULES);
    onChangeConstraints(DEFAULT_CONSTRAINTS);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-800">班別、人力需求與排班規則設定</h2>
          <p className="text-sm text-slate-500">
            可自由調整各日班別需求人數（支援小數如 1.25）、新增或修改班別與替代規則。
          </p>
        </div>
        <button
          type="button"
          onClick={handleResetDefaults}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          重設長庚預設值
        </button>
      </div>

      {/* 1. Daily Staffing Requirements */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <h3 className="text-base font-semibold text-slate-800 mb-3">
          每日各班別人力需求設定
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(['weekday', 'saturday', 'sunday'] as DayType[]).map((dayType) => (
            <div
              key={dayType}
              className="border border-slate-200 rounded-lg p-4 bg-slate-50/50"
            >
              <div className="font-semibold text-sm text-slate-800 mb-3 pb-2 border-b border-slate-200">
                {DAY_TYPE_LABELS[dayType]}
              </div>
              <div className="space-y-2">
                {workShifts.map((s) => {
                  const val = staffing[dayType][s.code] ?? 0;
                  const theme = COLOR_THEME_STYLES[s.color];
                  return (
                    <div key={s.code} className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-medium border ${theme.badge}`}
                      >
                        {s.name} ({s.code})
                      </span>
                      <input
                        type="number"
                        step="0.25"
                        min="0"
                        value={val === 0 ? '' : val}
                        placeholder="0"
                        onChange={(e) => handleReqChange(dayType, s.code, e.target.value)}
                        className="w-20 px-2 py-1 text-right text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Substitution Rules (88 shifts) */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <h3 className="text-base font-semibold text-slate-800 mb-3">
          替代班別規則（白八八＋夜八八 取代 小夜）
        </h3>
        <div className="space-y-3">
          {substitutionRules.map((rule, idx) => (
            <div
              key={rule.id}
              className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50"
            >
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rule.enabled}
                  onChange={(e) => {
                    const next = [...substitutionRules];
                    next[idx] = { ...rule, enabled: e.target.checked };
                    onChangeSubstitutionRules(next);
                  }}
                  className="w-4 h-4 text-teal-600 rounded"
                />
                <span className="text-sm font-semibold text-slate-800">{rule.name}</span>
              </label>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <span>
                  組合：<strong>{rule.shiftA}</strong> + <strong>{rule.shiftB}</strong>
                </span>
                <label className="flex items-center gap-1">
                  取代 {rule.replacesShift} 人數：
                  <input
                    type="number"
                    step="0.25"
                    min="0.25"
                    value={rule.replacesAmount}
                    onChange={(e) => {
                      const next = [...substitutionRules];
                      next[idx] = {
                        ...rule,
                        replacesAmount: parseFloat(e.target.value) || 1,
                      };
                      onChangeSubstitutionRules(next);
                    }}
                    className="w-16 px-1.5 py-0.5 border border-slate-300 rounded bg-white text-right"
                  />
                </label>
                <label className="flex items-center gap-1">
                  每日上限組數：
                  <input
                    type="number"
                    min="1"
                    value={rule.maxPairsPerDay}
                    onChange={(e) => {
                      const next = [...substitutionRules];
                      next[idx] = {
                        ...rule,
                        maxPairsPerDay: parseInt(e.target.value, 10) || 1,
                      };
                      onChangeSubstitutionRules(next);
                    }}
                    className="w-14 px-1.5 py-0.5 border border-slate-300 rounded bg-white text-right"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Labor Law & Cycle Constraints */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <h3 className="text-base font-semibold text-slate-800 mb-3">
          排班週期與勞基法／公平性規則
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <label className="block">
            <span className="text-slate-700 font-medium">每月排班起始日</span>
            <input
              type="number"
              min="1"
              max="28"
              value={constraints.cycleStartDay}
              onChange={(e) =>
                onChangeConstraints({
                  ...constraints,
                  cycleStartDay: Math.min(28, Math.max(1, parseInt(e.target.value, 10) || 21)),
                })
              }
              className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-lg"
            />
          </label>

          <label className="block">
            <span className="text-slate-700 font-medium">最短換班休息間隔（小時）</span>
            <input
              type="number"
              min="8"
              max="24"
              value={constraints.minRestHours}
              onChange={(e) =>
                onChangeConstraints({
                  ...constraints,
                  minRestHours: parseInt(e.target.value, 10) || 11,
                })
              }
              className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-lg"
            />
          </label>

          <label className="block">
            <span className="text-slate-700 font-medium">最大連續上班天數</span>
            <input
              type="number"
              min="1"
              max="12"
              value={constraints.maxConsecutiveWorkDays}
              onChange={(e) =>
                onChangeConstraints({
                  ...constraints,
                  maxConsecutiveWorkDays: parseInt(e.target.value, 10) || 6,
                })
              }
              className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-lg"
            />
          </label>

          <label className="block">
            <span className="text-slate-700 font-medium">最大連續累積工時（小時）</span>
            <input
              type="number"
              min="8"
              max="96"
              step="4"
              value={constraints.maxConsecutiveWorkHours}
              onChange={(e) =>
                onChangeConstraints({
                  ...constraints,
                  maxConsecutiveWorkHours: parseInt(e.target.value, 10) || 48,
                })
              }
              className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-lg"
            />
          </label>

          <label className="block">
            <span className="text-slate-700 font-medium">建議最大連續夜班天數</span>
            <input
              type="number"
              min="1"
              max="10"
              value={constraints.maxConsecutiveNightShifts}
              onChange={(e) =>
                onChangeConstraints({
                  ...constraints,
                  maxConsecutiveNightShifts: parseInt(e.target.value, 10) || 4,
                })
              }
              className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-lg"
            />
          </label>

          <label className="block">
            <span className="text-slate-700 font-medium">每月應休天數模式</span>
            <select
              value={constraints.offDaysMode}
              onChange={(e) =>
                onChangeConstraints({
                  ...constraints,
                  offDaysMode: e.target.value as 'auto' | 'fixed',
                })
              }
              className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
            >
              <option value="auto">自動依當期週六日＋國定假日</option>
              <option value="fixed">固定天數</option>
            </select>
          </label>

          {constraints.offDaysMode === 'fixed' && (
            <label className="block">
              <span className="text-slate-700 font-medium">固定應休天數</span>
              <input
                type="number"
                min="0"
                max="20"
                value={constraints.fixedOffDays}
                onChange={(e) =>
                  onChangeConstraints({
                    ...constraints,
                    fixedOffDays: parseInt(e.target.value, 10) || 9,
                  })
                }
                className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-lg"
              />
            </label>
          )}

          <label className="block">
            <span className="text-slate-700 font-medium">班別公平性分配權重</span>
            <select
              value={constraints.fairnessPriority}
              onChange={(e) =>
                onChangeConstraints({
                  ...constraints,
                  fairnessPriority: e.target.value as 'high' | 'medium' | 'low',
                })
              }
              className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
            >
              <option value="high">高（盡量平均大夜/小夜/假日班）</option>
              <option value="medium">中</option>
              <option value="low">低</option>
            </select>
          </label>
        </div>
      </div>

      {/* 4. Shift Definitions */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <h3 className="text-base font-semibold text-slate-800">班別清單與時間定義</h3>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-600 text-xs">
                <th className="p-2 text-left">代碼</th>
                <th className="p-2 text-left">名稱</th>
                <th className="p-2 text-left">格內簡稱</th>
                <th className="p-2 text-left">起訖時間</th>
                <th className="p-2 text-right">工時</th>
                <th className="p-2 text-right">人力權重</th>
                <th className="p-2 text-left">類別</th>
                <th className="p-2 text-center">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {shifts.map((s) => {
                const theme = COLOR_THEME_STYLES[s.color];
                return (
                  <tr key={s.code}>
                    <td className="p-2 font-mono font-semibold">{s.code}</td>
                    <td className="p-2">
                      <span className={`px-2 py-0.5 rounded border text-xs font-medium ${theme.badge}`}>
                        {s.name}
                      </span>
                    </td>
                    <td className="p-2">{s.shortLabel}</td>
                    <td className="p-2 text-slate-600">
                      {s.isWork ? `${s.startTime} - ${s.endTime}` : '-'}
                    </td>
                    <td className="p-2 text-right">{s.hours}h</td>
                    <td className="p-2 text-right">{s.fteWeight}</td>
                    <td className="p-2 text-slate-600">{s.category}</td>
                    <td className="p-2 text-center">
                      {!s.isSystem && (
                        <button
                          type="button"
                          onClick={() => handleDeleteShift(s.code)}
                          className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"
                          title="刪除班別"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Add Shift Form */}
        <form
          onSubmit={handleAddShift}
          className="pt-3 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 items-end text-xs"
        >
          <label className="block">
            <span className="text-slate-600">代碼</span>
            <input
              type="text"
              required
              placeholder="如 D2"
              value={newShift.code}
              onChange={(e) => setNewShift({ ...newShift, code: e.target.value })}
              className="mt-1 w-full px-2 py-1.5 border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="text-slate-600">班別名稱</span>
            <input
              type="text"
              required
              placeholder="如 白班支援"
              value={newShift.name}
              onChange={(e) => setNewShift({ ...newShift, name: e.target.value })}
              className="mt-1 w-full px-2 py-1.5 border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="text-slate-600">簡稱</span>
            <input
              type="text"
              placeholder="如 白2"
              value={newShift.shortLabel}
              onChange={(e) => setNewShift({ ...newShift, shortLabel: e.target.value })}
              className="mt-1 w-full px-2 py-1.5 border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="text-slate-600">上班時間</span>
            <input
              type="time"
              value={newShift.startTime}
              onChange={(e) => setNewShift({ ...newShift, startTime: e.target.value })}
              className="mt-1 w-full px-2 py-1.5 border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="text-slate-600">下班時間</span>
            <input
              type="time"
              value={newShift.endTime}
              onChange={(e) => setNewShift({ ...newShift, endTime: e.target.value })}
              className="mt-1 w-full px-2 py-1.5 border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="text-slate-600">工時(h)</span>
            <input
              type="number"
              step="0.5"
              min="0"
              value={newShift.hours}
              onChange={(e) =>
                setNewShift({ ...newShift, hours: parseFloat(e.target.value) || 0 })
              }
              className="mt-1 w-full px-2 py-1.5 border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="text-slate-600">類別 / 顏色</span>
            <div className="mt-1 flex gap-1">
              <select
                value={newShift.category}
                onChange={(e) =>
                  setNewShift({ ...newShift, category: e.target.value as ShiftCategory })
                }
                className="w-1/2 px-1 py-1.5 border border-slate-300 rounded-md bg-white"
              >
                <option value="day">白</option>
                <option value="evening">小夜</option>
                <option value="night">大夜</option>
              </select>
              <select
                value={newShift.color}
                onChange={(e) =>
                  setNewShift({ ...newShift, color: e.target.value as ShiftColorTheme })
                }
                className="w-1/2 px-1 py-1.5 border border-slate-300 rounded-md bg-white"
              >
                {COLOR_OPTIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </label>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-md bg-teal-600 text-white font-semibold hover:bg-teal-700 cursor-pointer h-[34px]"
          >
            <Plus className="w-3.5 h-3.5" />
            新增班別
          </button>
        </form>
      </div>
    </div>
  );
};
