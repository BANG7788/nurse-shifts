import React from 'react';
import { Download } from 'lucide-react';
import type {
  CycleDay,
  Nurse,
  NurseStats,
  SchedulingConstraints,
  ShiftDefinition,
} from '../types/schedule';
import { getTargetOffDays } from '../utils/cycle';

interface StatsViewProps {
  days: CycleDay[];
  nurses: Nurse[];
  shifts: ShiftDefinition[];
  constraints: SchedulingConstraints;
  nurseStats: Record<string, NurseStats>;
  onExportExcel: () => void;
}

export const StatsView: React.FC<StatsViewProps> = ({
  days,
  nurses,
  shifts,
  constraints,
  nurseStats,
  onExportExcel,
}) => {
  const activeNurses = nurses.filter((n) => n.active);
  const workShifts = shifts.filter((s) => s.isWork);

  const maxHours = Math.max(
    1,
    ...activeNurses.map((n) => nurseStats[n.id]?.totalHours || 0)
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-800">排班統計與公平性總覽</h2>
          <p className="text-sm text-slate-500">
            檢視本期每位護理師之工時、休假、預假、大夜／小夜／假日班分配是否均衡。
          </p>
        </div>
        <button
          type="button"
          onClick={onExportExcel}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-slate-800 text-white hover:bg-slate-900 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          匯出 Excel 班表
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-600 text-xs border-b border-slate-200">
                <th className="p-3 text-left">員編</th>
                <th className="p-3 text-left">姓名</th>
                <th className="p-3 text-right">上班天數</th>
                <th className="p-3 text-right">休假／應休</th>
                <th className="p-3 text-right">預假數</th>
                <th className="p-3 text-right">假日上班</th>
                {workShifts.map((s) => (
                  <th key={s.code} className="p-3 text-right">
                    {s.shortLabel}
                  </th>
                ))}
                <th className="p-3 text-left min-w-[160px]">總工時分佈</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {activeNurses.map((nurse) => {
                const stats = nurseStats[nurse.id];
                const targetOff = getTargetOffDays(days, constraints, nurse.targetOffDays);
                const hours = stats?.totalHours ?? 0;
                const pct = Math.round((hours / maxHours) * 100);

                return (
                  <tr key={nurse.id} className="hover:bg-slate-50">
                    <td className="p-3 font-mono text-xs text-slate-500">
                      {nurse.employeeId}
                    </td>
                    <td className="p-3 font-semibold text-slate-800">{nurse.name}</td>
                    <td className="p-3 text-right">{stats?.workDays ?? 0}</td>
                    <td className="p-3 text-right font-medium">
                      {stats?.offDays ?? 0} / {targetOff}
                    </td>
                    <td className="p-3 text-right text-rose-600">
                      {stats?.preRequestOffDays ?? 0}
                    </td>
                    <td className="p-3 text-right">{stats?.weekendWorkDays ?? 0}</td>
                    {workShifts.map((s) => (
                      <td key={s.code} className="p-3 text-right">
                        {stats?.shiftCounts[s.code] ?? 0}
                      </td>
                    ))}
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-teal-600 rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-xs font-semibold text-slate-700 w-10 text-right">
                          {hours}h
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
