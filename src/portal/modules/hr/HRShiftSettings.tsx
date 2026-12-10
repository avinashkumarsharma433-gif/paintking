import React, { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  CheckCircle2,
  Moon,
  Sun,
  Save,
} from 'lucide-react';
import { PlantShiftDefinition, PlantHoliday } from '../../types/hrAttendanceTypes';
import { PaintkingDatePicker } from '../../components/PaintkingDatePicker';
import { formatDateDDMMYYYY } from '../../utils/pdfStandardHeader';

interface HRShiftSettingsProps {
  shifts: PlantShiftDefinition[];
  holidays: PlantHoliday[];
  onSaveShifts: (shifts: PlantShiftDefinition[]) => void;
  onSaveHolidays: (holidays: PlantHoliday[]) => void;
}

export const HRShiftSettings: React.FC<HRShiftSettingsProps> = ({
  shifts,
  holidays,
  onSaveShifts,
  onSaveHolidays,
}) => {
  const [activeTab, setActiveTab] = useState<'SHIFTS' | 'HOLIDAYS'>('SHIFTS');
  const [localShifts, setLocalShifts] = useState<PlantShiftDefinition[]>(shifts);
  const [localHolidays, setLocalHolidays] = useState<PlantHoliday[]>(holidays);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const [newHolidayName, setNewHolidayName] = useState('');
  const [newHolidayDate, setNewHolidayDate] = useState('');

  useEffect(() => {
    setLocalShifts(shifts);
  }, [shifts]);

  useEffect(() => {
    setLocalHolidays(holidays);
  }, [holidays]);

  const handleUpdateShift = (id: string, updates: Partial<PlantShiftDefinition>) => {
    setLocalShifts(prev => prev.map(s => (s.id === id ? { ...s, ...updates } : s)));
  };

  const handleSaveAllShifts = () => {
    onSaveShifts(localShifts);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleAddHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHolidayName.trim() || !newHolidayDate) return;
    const newHol: PlantHoliday = {
      id: `HOL-${Date.now()}`,
      name: newHolidayName.trim(),
      date: newHolidayDate,
      isOptional: false,
    };
    const updated = [...localHolidays, newHol].sort((a, b) => a.date.localeCompare(b.date));
    setLocalHolidays(updated);
    onSaveHolidays(updated);
    setNewHolidayName('');
    setNewHolidayDate('');
  };

  const handleDeleteHoliday = (id: string) => {
    const updated = localHolidays.filter(h => h.id !== id);
    setLocalHolidays(updated);
    onSaveHolidays(updated);
  };

  return (
    <div className="space-y-3">
      {/* Compact Header & Toggle */}
      <div className="bg-white p-3 sm:p-4 rounded-[20px] border border-[#ececec] shadow-2xs flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm sm:text-base font-serif text-[#17191c]">Shift Rules &amp; Holidays</h2>

        <div className="flex items-center gap-1 p-0.5 bg-[#fafafb] border border-[#ececec] rounded-full">
          <button
            type="button"
            onClick={() => setActiveTab('SHIFTS')}
            className={`h-7 px-3 rounded-full text-xs font-semibold transition cursor-pointer ${
              activeTab === 'SHIFTS'
                ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold'
                : 'text-[#777b86] hover:text-[#17191c]'
            }`}
          >
            Shifts ({localShifts.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('HOLIDAYS')}
            className={`h-7 px-3 rounded-full text-xs font-semibold transition cursor-pointer ${
              activeTab === 'HOLIDAYS'
                ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold'
                : 'text-[#777b86] hover:text-[#17191c]'
            }`}
          >
            Holidays ({localHolidays.length})
          </button>
        </div>
      </div>

      {savedSuccess && (
        <div className="px-3.5 py-2 rounded-[14px] bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 size={14} />
          <span>Shift rules saved to Supabase.</span>
        </div>
      )}

      {activeTab === 'SHIFTS' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {localShifts.map(shift => (
              <div
                key={shift.id}
                className="p-3.5 bg-white rounded-[20px] border border-[#ececec] shadow-2xs space-y-3"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#f2f2f3]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-8 w-8 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] flex items-center justify-center shrink-0">
                      {shift.isNightShift ? <Moon size={15} /> : <Sun size={15} />}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xs sm:text-sm font-semibold text-[#17191c] truncate">{shift.name}</h3>
                      <span className="text-[10px] font-mono text-[#c09748]">{shift.code}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleUpdateShift(shift.id, { isActive: !shift.isActive })}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer ${
                      shift.isActive
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]'
                    }`}
                  >
                    {shift.isActive ? 'Active' : 'Off'}
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-[#777b86] mb-1">Start</label>
                    <input
                      type="time"
                      value={shift.startTime}
                      onChange={e => handleUpdateShift(shift.id, { startTime: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs bg-[#fafafb] border border-[#ececec] rounded-[12px] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-[#777b86] mb-1">End</label>
                    <input
                      type="time"
                      value={shift.endTime}
                      onChange={e => handleUpdateShift(shift.id, { endTime: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs bg-[#fafafb] border border-[#ececec] rounded-[12px] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-[#777b86] mb-1">Grace (m)</label>
                    <input
                      type="number"
                      min="0"
                      max="60"
                      value={shift.graceMinutes}
                      onChange={e => handleUpdateShift(shift.id, { graceMinutes: parseInt(e.target.value, 10) || 0 })}
                      className="w-full px-2.5 py-1.5 text-xs bg-[#fafafb] border border-[#ececec] rounded-[12px] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-[#777b86] mb-1">Half Day (h)</label>
                    <input
                      type="number"
                      min="1"
                      max="8"
                      step="0.5"
                      value={shift.halfDayThresholdHours}
                      onChange={e => handleUpdateShift(shift.id, { halfDayThresholdHours: parseFloat(e.target.value) || 4 })}
                      className="w-full px-2.5 py-1.5 text-xs bg-[#fafafb] border border-[#ececec] rounded-[12px] font-mono"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSaveAllShifts}
              className="h-8 px-4 bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold rounded-full shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
            >
              <Save size={13} />
              <span>Save Shifts</span>
            </button>
          </div>
        </div>
      )}

      {activeTab === 'HOLIDAYS' && (
        <div className="space-y-3">
          <form
            onSubmit={handleAddHoliday}
            className="p-3 sm:p-4 bg-white rounded-[20px] border border-[#ececec] shadow-2xs flex flex-col sm:flex-row items-end gap-2.5"
          >
            <div className="flex-1 w-full">
              <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Holiday Name *</label>
              <input
                type="text"
                required
                value={newHolidayName}
                onChange={e => setNewHolidayName(e.target.value)}
                placeholder="e.g. Diwali / Republic Day"
                className="w-full h-8 px-3 text-xs bg-[#fafafb] border border-[#ececec] rounded-[12px] text-[#17191c] focus:outline-none focus:border-[#c09748]"
              />
            </div>

            <div className="w-full sm:w-44">
              <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Date *</label>
              <PaintkingDatePicker
                value={newHolidayDate}
                onChange={setNewHolidayDate}
                placeholder="DD-MM-YYYY"
              />
            </div>

            <button
              type="submit"
              className="h-8 px-3.5 bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold rounded-full shadow-2xs transition cursor-pointer inline-flex items-center gap-1 shrink-0 active:scale-95"
            >
              <Plus size={13} />
              <span>Add Holiday</span>
            </button>
          </form>

          {/* Desktop 4-Column Table */}
          <div className="hidden sm:block bg-white rounded-[20px] border border-[#ececec] shadow-2xs overflow-hidden">
            <table className="w-full text-left text-xs text-[#17191c]">
              <thead className="bg-[#f2f2f3] border-b border-[#dcdfe4] text-[10.5px] uppercase font-semibold text-[#17191c] tracking-wider">
                <tr>
                  <th className="py-2.5 px-3.5">Date</th>
                  <th className="py-2.5 px-3">Day</th>
                  <th className="py-2.5 px-3">Occasion</th>
                  <th className="py-2.5 px-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ececec]">
                {localHolidays.map(hol => {
                  const d = new Date(hol.date);
                  const dayName = !isNaN(d.getTime()) ? d.toLocaleDateString('en-IN', { weekday: 'short' }) : '-';
                  return (
                    <tr key={hol.id} className="hover:bg-[#fafafb]">
                      <td className="py-2.5 px-3.5 font-mono font-bold text-[#8a6521]">
                        {formatDateDDMMYYYY(hol.date)}
                      </td>
                      <td className="py-2.5 px-3 text-[#777b86]">{dayName}</td>
                      <td className="py-2.5 px-3 font-medium text-[#17191c]">{hol.name}</td>
                      <td className="py-2.5 px-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteHoliday(hol.id)}
                          className="h-7 w-7 rounded-full text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center cursor-pointer"
                          title="Delete Holiday"
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {localHolidays.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[#777b86]">
                      No holidays scheduled.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Holiday Cards */}
          <div className="sm:hidden space-y-2">
            {localHolidays.map(hol => (
              <div key={hol.id} className="p-3 bg-[#fafafb] rounded-[16px] border border-[#ececec] flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-[#17191c]">{hol.name}</div>
                  <div className="text-[11px] font-mono text-[#8a6521]">{formatDateDDMMYYYY(hol.date)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteHoliday(hol.id)}
                  className="h-7 w-7 rounded-full bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
