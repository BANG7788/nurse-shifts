import React, { useState } from 'react';
import { RotateCcw, Trash2, UserPlus } from 'lucide-react';
import { DEFAULT_NURSES } from '../data/defaults';
import type { Nurse, ShiftDefinition } from '../types/schedule';

interface StaffRosterViewProps {
  nurses: Nurse[];
  shifts: ShiftDefinition[];
  onChangeNurses: (nurses: Nurse[]) => void;
}

export const StaffRosterView: React.FC<StaffRosterViewProps> = ({
  nurses,
  shifts,
  onChangeNurses,
}) => {
  const [employeeId, setEmployeeId] = useState('');
  const [name, setName] = useState('');
  const [level, setLevel] = useState('N2');

  const workShifts = shifts.filter((s) => s.isWork);

  const handleAddNurse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const id = `n-${Date.now()}`;
    onChangeNurses([
      ...nurses,
      {
        id,
        employeeId: employeeId.trim() || `CG${String(nurses.length + 1).padStart(3, '0')}`,
        name: name.trim(),
        level: level.trim() || 'N2',
        excludedShifts: [],
        targetOffDays: null,
        active: true,
      },
    ]);
    setEmployeeId('');
    setName('');
  };

  const toggleExcludedShift = (nurseId: string, shiftCode: string) => {
    onChangeNurses(
      nurses.map((n) => {
        if (n.id !== nurseId) return n;
        const has = n.excludedShifts.includes(shiftCode);
        return {
          ...n,
          excludedShifts: has
            ? n.excludedShifts.filter((c) => c !== shiftCode)
            : [...n.excludedShifts, shiftCode],
        };
      })
    );
  };

  const updateNurseField = <K extends keyof Nurse>(
    nurseId: string,
    key: K,
    value: Nurse[K]
  ) => {
    onChangeNurses(
      nurses.map((n) => (n.id === nurseId ? { ...n, [key]: value } : n))
    );
  };

  const removeNurse = (nurseId: string) => {
    onChangeNurses(nurses.filter((n) => n.id !== nurseId));
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-800">護理師名單與個人排班條件</h2>
          <p className="text-sm text-slate-500">
            可新增或停用人員、設定免排班別（例如孕婦免大夜/夜88）以及個人指定應休天數。
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChangeNurses(DEFAULT_NURSES)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          重設範例名單
        </button>
      </div>

      {/* Add Nurse Form */}
      <form
        onSubmit={handleAddNurse}
        className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-end gap-3 text-sm"
      >
        <label className="block">
          <span className="text-xs font-medium text-slate-600">員編</span>
          <input
            type="text"
            placeholder="CG013"
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            className="mt-1 w-28 px-2.5 py-1.5 border border-slate-300 rounded-lg"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">姓名 *</span>
          <input
            type="text"
            required
            placeholder="護理師姓名"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-36 px-2.5 py-1.5 border border-slate-300 rounded-lg"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">職級 / 備註</span>
          <input
            type="text"
            placeholder="N2"
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="mt-1 w-28 px-2.5 py-1.5 border border-slate-300 rounded-lg"
          />
        </label>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold hover:bg-teal-700 cursor-pointer h-[36px]"
        >
          <UserPlus className="w-4 h-4" />
          新增護理師
        </button>
      </form>

      {/* Roster Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-600 text-xs border-b border-slate-200">
                <th className="p-3 text-center">啟用</th>
                <th className="p-3 text-left">員編</th>
                <th className="p-3 text-left">姓名</th>
                <th className="p-3 text-left">職級</th>
                <th className="p-3 text-left">免排班別（勾選代表不排）</th>
                <th className="p-3 text-center">指定應休天數</th>
                <th className="p-3 text-center">刪除</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {nurses.map((nurse) => (
                <tr key={nurse.id} className={!nurse.active ? 'opacity-50 bg-slate-50' : ''}>
                  <td className="p-3 text-center">
                    <input
                      type="checkbox"
                      checked={nurse.active}
                      onChange={(e) =>
                        updateNurseField(nurse.id, 'active', e.target.checked)
                      }
                      className="w-4 h-4 text-teal-600 rounded"
                    />
                  </td>
                  <td className="p-3 font-mono text-xs text-slate-600">
                    <input
                      type="text"
                      value={nurse.employeeId}
                      onChange={(e) =>
                        updateNurseField(nurse.id, 'employeeId', e.target.value)
                      }
                      className="w-20 px-1.5 py-1 border border-slate-200 rounded bg-transparent focus:bg-white focus:border-teal-500"
                    />
                  </td>
                  <td className="p-3 font-semibold text-slate-800">
                    <input
                      type="text"
                      value={nurse.name}
                      onChange={(e) =>
                        updateNurseField(nurse.id, 'name', e.target.value)
                      }
                      className="w-24 px-1.5 py-1 border border-slate-200 rounded bg-transparent focus:bg-white focus:border-teal-500"
                    />
                  </td>
                  <td className="p-3 text-slate-600">
                    <input
                      type="text"
                      value={nurse.level}
                      onChange={(e) =>
                        updateNurseField(nurse.id, 'level', e.target.value)
                      }
                      className="w-24 px-1.5 py-1 border border-slate-200 rounded bg-transparent focus:bg-white focus:border-teal-500"
                    />
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1.5">
                      {workShifts.map((s) => {
                        const excluded = nurse.excludedShifts.includes(s.code);
                        return (
                          <button
                            key={s.code}
                            type="button"
                            onClick={() => toggleExcludedShift(nurse.id, s.code)}
                            className={`px-2 py-0.5 rounded text-xs font-medium border transition cursor-pointer ${
                              excluded
                                ? 'bg-rose-100 text-rose-800 border-rose-300 line-through'
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {s.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                  <td className="p-3 text-center">
                    <input
                      type="number"
                      min="0"
                      max="25"
                      placeholder="預設"
                      value={nurse.targetOffDays ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateNurseField(
                          nurse.id,
                          'targetOffDays',
                          val === '' ? null : parseInt(val, 10) || 0
                        );
                      }}
                      className="w-16 px-2 py-1 text-center border border-slate-300 rounded-md text-xs"
                    />
                  </td>
                  <td className="p-3 text-center">
                    <button
                      type="button"
                      onClick={() => removeNurse(nurse.id)}
                      className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"
                      title="移除"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
