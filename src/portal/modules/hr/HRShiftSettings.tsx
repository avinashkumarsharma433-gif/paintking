import React, { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
} from 'lucide-react';
import { PlantHoliday } from '../../types/hrAttendanceTypes';
import { PaintkingDatePicker } from '../../components/PaintkingDatePicker';
import { formatDateDDMMYYYY } from '../../utils/pdfStandardHeader';

interface HRShiftSettingsProps {
  holidays: PlantHoliday[];
  onSaveHolidays: (holidays: PlantHoliday[]) => void;
}

export const HRShiftSettings: React.FC<HRShiftSettingsProps> = ({
  holidays,
  onSaveHolidays,
}) => {
  const [localHolidays, setLocalHolidays] = useState<PlantHoliday[]>(holidays);

  const [newHolidayName, setNewHolidayName] = useState('');
  const [newHolidayDate, setNewHolidayDate] = useState('');

  useEffect(() => {
    setLocalHolidays(holidays);
  }, [holidays]);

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
      {/* Compact Header */}
      <div className="bg-white p-3 sm:p-4 rounded-[20px] border border-[#ececec] shadow-2xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm sm:text-base font-serif text-[#17191c]">Plant Holiday Calendar</h2>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
            {localHolidays.length} Holidays
          </span>
        </div>
        <span className="text-[11px] text-[#777b86]">
          Single factory schedule • OT calculated directly from IN &amp; OUT punch hours
        </span>
      </div>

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
    </div>
  );
};
