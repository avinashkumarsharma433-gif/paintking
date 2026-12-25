import React, { useState } from 'react';
import {
  Search,
  Download,
  Edit3,
  Plus,
  FileSpreadsheet,
  Camera,
  Clock,
  X,
} from 'lucide-react';
import {
  Employee,
  AttendanceRecord,
  AttendanceStatus,
} from '../../types/hrAttendanceTypes';
import {
  exportPlantMusterRollCSV,
  calculateShiftDurationMinutes,
  calculateAttendanceMinutes,
  calculateOtMinutes,
  formatMinutesAsHours,
  formatPunchTimeShort,
} from '../../services/musterRollExportService';
import { getLocalIsoDate } from '../../types/portalTypes';
import { PaintkingDatePicker } from '../../components/PaintkingDatePicker';
import { loadAttendanceEvidenceById } from '../../services/hrSupabaseService';

interface HRAttendanceRegisterProps {
  records: AttendanceRecord[];
  employees: Employee[];
  onManualOverride: (recordId: string, inTime: string, outTime: string, reason: string) => void;
  onAddManualRecord: (newRecord: Omit<AttendanceRecord, 'id'>) => void;
}

export const HRAttendanceRegister: React.FC<HRAttendanceRegisterProps> = ({
  records,
  employees,
  onManualOverride,
  onAddManualRecord,
}) => {
  const todayIso = getLocalIsoDate();
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalIsoDate());
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingEvidence, setLoadingEvidence] = useState(false);

  const handleOpenEvidence = async (rec: AttendanceRecord) => {
    setViewingEvidence(rec);
    if (rec.inEvidence?.snapshotDataUrl || rec.outEvidence?.snapshotDataUrl) return;
    setLoadingEvidence(true);
    try {
      const ev = await loadAttendanceEvidenceById(rec.id);
      if (ev) {
        setViewingEvidence(curr => (curr && curr.id === rec.id ? { ...curr, ...ev } : curr));
      }
    } finally {
      setLoadingEvidence(false);
    }
  };

  const [shiftStart, setShiftStart] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('pk_factory_shift_timing');
      const parsed = saved ? (JSON.parse(saved) as { startTime?: string }) : null;
      return parsed?.startTime || '09:00';
    } catch {
      return '09:00';
    }
  });
  const [shiftEnd, setShiftEnd] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('pk_factory_shift_timing');
      const parsed = saved ? (JSON.parse(saved) as { endTime?: string }) : null;
      return parsed?.endTime || '18:00';
    } catch {
      return '18:00';
    }
  });

  const handleShiftTimingChange = (nextStart: string, nextEnd: string) => {
    setShiftStart(nextStart);
    setShiftEnd(nextEnd);
    try {
      localStorage.setItem(
        'pk_factory_shift_timing',
        JSON.stringify({ startTime: nextStart, endTime: nextEnd })
      );
    } catch {
      // ignore storage quota errors
    }
  };

  const shiftDurationMinutes = calculateShiftDurationMinutes(shiftStart, shiftEnd);
  const shiftTiming = { startTime: shiftStart, endTime: shiftEnd };

  const getRowTimingStats = (rec: AttendanceRecord) => {
    const matchedEmp = employees.find(e => e.id === rec.employeeId);
    const workMins = calculateAttendanceMinutes(rec);
    const otMins = calculateOtMinutes(
      workMins,
      shiftDurationMinutes,
      matchedEmp?.isOtEligible !== false
    );
    return { workMins, otMins };
  };

  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [overrideInTime, setOverrideInTime] = useState('');
  const [overrideOutTime, setOverrideOutTime] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

  const [showManualModal, setShowManualModal] = useState(false);
  const [manualEmpId, setManualEmpId] = useState('');
  const [manualInTime, setManualInTime] = useState('09:00:00');
  const [manualOutTime, setManualOutTime] = useState('18:00:00');
  const [manualStatus, setManualStatus] = useState<AttendanceStatus>('PRESENT');
  const [manualReason, setManualReason] = useState('HR manual entry');

  const [viewingEvidence, setViewingEvidence] = useState<AttendanceRecord | null>(null);

  const filteredRecords = (records || []).filter(r => {
    if (!r || !r.id) return false;
    const matchesDate = r.date === selectedDate;
    const matchesDept = deptFilter === 'ALL' || r.department === deptFilter;
    const matchesStatus = statusFilter === 'ALL' || r.status === statusFilter;
    const matchesSearch =
      (r.employeeName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (r.employeeId || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesDate && matchesDept && matchesStatus && matchesSearch;
  });

  const isMissingOutHalfDay = (r: AttendanceRecord) =>
    Boolean(r && r.inTime && !r.outTime && r.date < todayIso && r.status !== 'ON_LEAVE');
  const getEffectiveStatus = (r: AttendanceRecord): AttendanceStatus =>
    isMissingOutHalfDay(r) ? 'HALF_DAY' : r.status;

  const totalEmployees = (employees || []).filter(e => Boolean(e && e.id)).length;
  const presentCount = (records || []).filter(r => {
    if (!r || r.date !== selectedDate) return false;
    const eff = getEffectiveStatus(r);
    return eff === 'PRESENT' || eff === 'LATE' || eff === 'HALF_DAY';
  }).length;
  const lateCount = (records || []).filter(
    r => Boolean(r && r.date === selectedDate && (r.status === 'LATE' || getEffectiveStatus(r) === 'HALF_DAY'))
  ).length;
  const onLeaveCount = (records || []).filter(r => Boolean(r && r.date === selectedDate && r.status === 'ON_LEAVE')).length;
  const absentCount = Math.max(0, totalEmployees - presentCount - onLeaveCount);

  const handleOpenEdit = (rec: AttendanceRecord) => {
    setEditingRecord(rec);
    setOverrideInTime(rec.inTime || '09:00:00');
    setOverrideOutTime(rec.outTime || '18:00:00');
    setOverrideReason(rec.overrideReason || 'Verified on site by HR');
  };

  const handleSaveOverride = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;
    onManualOverride(editingRecord.id, overrideInTime, overrideOutTime, overrideReason);
    setEditingRecord(null);
  };

  const handleSaveManualEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find(x => x.id === manualEmpId);
    if (!emp) return;
    let totalWorkMinutes = 0;
    if (manualInTime && manualOutTime) {
      const [inH, inM] = manualInTime.split(':').map(Number);
      const [outH, outM] = manualOutTime.split(':').map(Number);
      let diff = outH * 60 + outM - (inH * 60 + inM);
      if (diff < 0) diff += 1440;
      totalWorkMinutes = Math.max(0, diff);
    }
    onAddManualRecord({
      employeeId: emp.id,
      employeeName: emp.name,
      department: emp.department,
      date: selectedDate,
      inTime: manualStatus === 'ON_LEAVE' || manualStatus === 'ABSENT' ? undefined : manualInTime,
      outTime: manualStatus === 'ON_LEAVE' || manualStatus === 'ABSENT' ? undefined : manualOutTime,
      status: manualStatus,
      shiftName: emp.shift,
      totalWorkMinutes,
      plant: emp.plant,
      isManualOverride: true,
      overrideReason: manualReason,
      overrideBy: 'HR Manager',
    });
    setShowManualModal(false);
  };

  const handleExportCSV = () => {
    const headers = [
      'ID',
      'Emp ID',
      'Name',
      'Dept',
      'Date',
      'IN Time',
      'OUT Time',
      'Work Hrs',
      'OT Hrs',
      'Status',
      'Location',
      'Override',
    ];
    const rows = filteredRecords.map(r => {
      const { workMins, otMins } = getRowTimingStats(r);
      return [
        r.id,
        r.employeeId,
        `"${r.employeeName}"`,
        `"${r.department}"`,
        r.date,
        formatPunchTimeShort(r.inTime),
        formatPunchTimeShort(r.outTime),
        workMins > 0 ? formatMinutesAsHours(workMins) : '0.00',
        otMins > 0 ? formatMinutesAsHours(otMins) : '0.00',
        r.status,
        r.inLocation?.isHQVerified ? 'GPS Verified' : 'Manual/Remote',
        r.isManualOverride ? `"${r.overrideReason || 'Yes'}"` : 'NO',
      ];
    });
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `PaintKing_Attendance_${selectedDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-3">
      {/* Compact Header & Controls */}
      <div className="bg-white p-3 sm:p-4 rounded-[20px] border border-[#ececec] shadow-2xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm sm:text-base font-serif text-[#17191c]">Attendance Register</h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
              {filteredRecords.length} Logs
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="w-36">
              <PaintkingDatePicker
                value={selectedDate}
                onChange={setSelectedDate}
                placeholder="DD-MM-YYYY"
              />
            </div>

            {employees.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setManualEmpId(employees[0]?.id || '');
                  setShowManualModal(true);
                }}
                className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1 active:scale-95"
              >
                <Plus size={13} className="text-[#c09748]" />
                <span>Manual Punch</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCSV}
              className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1 active:scale-95"
            >
              <Download size={13} className="text-[#c09748]" />
              <span className="hidden sm:inline">Daily CSV</span>
            </button>

            <button
              type="button"
              onClick={() =>
                exportPlantMusterRollCSV(
                  employees,
                  records,
                  selectedDate.substring(0, 7),
                  searchQuery,
                  shiftTiming,
                  deptFilter
                )
              }
              className="h-8 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer inline-flex items-center gap-1 active:scale-95"
              title={`Download Muster Roll CSV (Shift ${shiftStart} - ${shiftEnd})`}
            >
              <FileSpreadsheet size={13} />
              <span>Muster Roll</span>
            </button>
          </div>
        </div>

        {/* 4 Symmetric KPI Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
            <span className="text-[10px] font-mono uppercase text-[#777b86] font-bold block">Roster</span>
            <span className="text-sm sm:text-base font-mono font-bold text-[#17191c]">{totalEmployees}</span>
          </div>
          <div className="p-2.5 rounded-[14px] bg-emerald-50/70 border border-emerald-200">
            <span className="text-[10px] font-mono uppercase text-emerald-800 font-bold block">Present</span>
            <span className="text-sm sm:text-base font-mono font-bold text-emerald-700">
              {presentCount} ({Math.round((presentCount / (totalEmployees || 1)) * 100)}%)
            </span>
          </div>
          <div className="p-2.5 rounded-[14px] bg-amber-50/70 border border-amber-200">
            <span className="text-[10px] font-mono uppercase text-amber-800 font-bold block">Late / Half</span>
            <span className="text-sm sm:text-base font-mono font-bold text-amber-900">{lateCount}</span>
          </div>
          <div className="p-2.5 rounded-[14px] bg-rose-50/70 border border-rose-200">
            <span className="text-[10px] font-mono uppercase text-rose-800 font-bold block">Leave / Absent</span>
            <span className="text-sm sm:text-base font-mono font-bold text-rose-700">
              {onLeaveCount} / {absentCount}
            </span>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="sm:col-span-5 relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#979799]" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search name or ID..."
              className="w-full h-8 pl-8 pr-3 text-xs bg-[#fafafb] border border-[#ececec] rounded-full text-[#17191c] focus:outline-none focus:border-[#c09748] focus:bg-white"
            />
          </div>
          <div className="sm:col-span-4">
            <select
              value={deptFilter}
              onChange={e => setDeptFilter(e.target.value)}
              className="w-full h-8 px-3 text-xs bg-[#fafafb] border border-[#ececec] rounded-full text-[#17191c]"
            >
              <option value="ALL">All Departments</option>
              <option value="Liquid Coating">Liquid Coating</option>
              <option value="Hydrographics">Hydrographics</option>
              <option value="UV Digital">UV Digital</option>
              <option value="Injection Moulding">Injection Moulding</option>
              <option value="Quality Assurance">Quality Assurance</option>
              <option value="Administration">Administration</option>
              <option value="HR">HR</option>
              <option value="Maintenance">Maintenance</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="w-full h-8 px-3 text-xs bg-[#fafafb] border border-[#ececec] rounded-full text-[#17191c]"
            >
              <option value="ALL">All Status</option>
              <option value="PRESENT">Present</option>
              <option value="LATE">Late</option>
              <option value="HALF_DAY">Half Day</option>
              <option value="ON_LEAVE">On Leave</option>
              <option value="ABSENT">Absent</option>
            </select>
          </div>
        </div>

        {/* Factory Shift Timing Filter for OT & Muster Roll Export */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#f2f2f3]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#17191c]">
              <Clock size={13} className="text-[#c09748]" />
              <span>Shift Timing (OT Calc):</span>
            </span>
            <div className="inline-flex items-center gap-1.5">
              <input
                type="time"
                aria-label="Shift Start Time"
                value={shiftStart}
                onChange={e => handleShiftTimingChange(e.target.value, shiftEnd)}
                className="h-7 px-2.5 text-xs font-mono font-semibold bg-[#fafafb] border border-[#ececec] rounded-full text-[#17191c] focus:outline-none focus:border-[#c09748]"
              />
              <span className="text-[11px] text-[#777b86]">to</span>
              <input
                type="time"
                aria-label="Shift End Time"
                value={shiftEnd}
                onChange={e => handleShiftTimingChange(shiftStart, e.target.value)}
                className="h-7 px-2.5 text-xs font-mono font-semibold bg-[#fafafb] border border-[#ececec] rounded-full text-[#17191c] focus:outline-none focus:border-[#c09748]"
              />
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
              {(shiftDurationMinutes / 60).toFixed(1)}h Duty
            </span>
          </div>
          <span className="text-[10.5px] text-[#777b86]">
            Worked Hrs above {(shiftDurationMinutes / 60).toFixed(1)}h count as OT in CSV &amp; log
          </span>
        </div>
      </div>

      {/* Desktop 4-Column Table */}
      <div className="hidden sm:block bg-white rounded-[20px] border border-[#ececec] overflow-hidden shadow-2xs">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#f2f2f3] border-b border-[#dcdfe4] text-[11px] font-semibold text-[#17191c] uppercase tracking-wider">
              <th className="py-2.5 px-3.5">Employee &amp; Dept</th>
              <th className="py-2.5 px-3">IN / OUT &amp; Hours</th>
              <th className="py-2.5 px-3">Status &amp; Verification</th>
              <th className="py-2.5 px-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ececec] text-xs">
            {filteredRecords.map(rec => {
              const displayStatus = getEffectiveStatus(rec);
              return (
                <tr key={rec.id} className="hover:bg-[#fafafb] transition-colors">
                  <td className="py-2.5 px-3.5">
                    <div className="font-semibold text-[#17191c]">{rec.employeeName}</div>
                    <div className="text-[10.5px] font-mono text-[#777b86]">
                      {rec.employeeId} • {rec.department}
                    </div>
                  </td>

                  <td className="py-2.5 px-3 font-mono text-[11px]">
                    {(() => {
                      const { workMins, otMins } = getRowTimingStats(rec);
                      return (
                        <>
                          <div className="text-[#17191c]">
                            IN: <strong>{rec.inTime || '—'}</strong> • OUT: <strong>{rec.outTime || (rec.date < todayIso ? 'Missing' : 'Active')}</strong>
                          </div>
                          {workMins > 0 && (
                            <div className="text-[10px] text-[#8a6521] flex items-center gap-1.5 flex-wrap">
                              <span>
                                {Math.floor(workMins / 60)}h {workMins % 60}m
                              </span>
                              {otMins > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold">
                                  OT {(otMins / 60).toFixed(2)}h
                                </span>
                              )}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </td>

                  <td className="py-2.5 px-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          displayStatus === 'PRESENT'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : displayStatus === 'LATE' || displayStatus === 'HALF_DAY'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {displayStatus}
                      </span>
                      <span className="text-[10px] text-[#777b86]">
                        {rec.inLocation?.isHQVerified ? 'GPS OK' : rec.isManualOverride ? 'Override' : 'Remote'}
                      </span>
                    </div>
                  </td>

                  <td className="py-2.5 px-3.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          exportPlantMusterRollCSV(
                            employees,
                            records,
                            selectedDate.substring(0, 7),
                            rec.employeeName,
                            shiftTiming
                          )
                        }
                        className="h-7 w-7 rounded-full text-[#8a6521] hover:bg-[#faf3e0] border border-[#f4e5be] inline-flex items-center justify-center cursor-pointer"
                        title="Download Monthly Log (IN/OUT/OT CSV)"
                      >
                        <FileSpreadsheet size={12} />
                      </button>
                      {(rec.inEvidence?.snapshotDataUrl || rec.outEvidence?.snapshotDataUrl || (!rec.isManualOverride && (rec.inTime || rec.outTime))) && (
                        <button
                          type="button"
                          onClick={() => void handleOpenEvidence(rec)}
                          className="h-7 w-7 rounded-full text-[#8a6521] hover:bg-[#faf3e0] border border-[#f4e5be] inline-flex items-center justify-center cursor-pointer"
                          title="View Camera Photo"
                        >
                          <Camera size={12} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(rec)}
                        className="h-7 px-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 size={11} />
                        <span>Edit</span>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}

            {filteredRecords.length === 0 && (
              <tr>
                <td colSpan={4} className="py-10 text-center text-xs text-[#979799]">
                  No attendance records for {selectedDate}.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards (<640px) */}
      <div className="sm:hidden space-y-2">
        {filteredRecords.map(rec => {
          const effStatus = getEffectiveStatus(rec);
          return (
            <div key={rec.id} className="p-3.5 bg-[#fafafb] rounded-[18px] border border-[#ececec] space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-bold text-[#17191c] block truncate">{rec.employeeName}</span>
                  <span className="text-[10px] font-mono text-[#777b86]">
                    {rec.employeeId} • {rec.department}
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                    effStatus === 'PRESENT'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : effStatus === 'LATE' || effStatus === 'HALF_DAY'
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  {effStatus}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-[#777b86]">
                {(() => {
                  const { otMins } = getRowTimingStats(rec);
                  return (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>IN: {rec.inTime || '—'} • OUT: {rec.outTime || '—'}</span>
                      {otMins > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                          OT {(otMins / 60).toFixed(2)}h
                        </span>
                      )}
                    </div>
                  );
                })()}
                <div className="flex items-center gap-1">
                  {(rec.inEvidence?.snapshotDataUrl || rec.outEvidence?.snapshotDataUrl || (!rec.isManualOverride && (rec.inTime || rec.outTime))) && (
                    <button
                      type="button"
                      onClick={() => void handleOpenEvidence(rec)}
                      className="h-7 w-7 rounded-full bg-white border border-[#f4e5be] text-[#8a6521] inline-flex items-center justify-center cursor-pointer"
                    >
                      <Camera size={12} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(rec)}
                    className="h-7 px-2.5 rounded-full bg-white border border-[#dcdfe4] text-[#17191c] font-semibold cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {filteredRecords.length === 0 && (
          <div className="p-8 text-center bg-white rounded-[18px] border border-dashed border-[#ececec] text-xs text-[#777b86]">
            No attendance logs for {selectedDate}.
          </div>
        )}
      </div>

      {/* MANUAL PUNCH MODAL */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-[#17191c]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-[24px] border border-[#ececec] shadow-xl w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-[#ececec] bg-[#fafafb] flex items-center justify-between">
              <h3 className="text-base font-serif text-[#17191c]">Manual Punch ({selectedDate})</h3>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="h-8 w-8 rounded-full bg-white border border-[#ececec] flex items-center justify-center cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
            <form onSubmit={handleSaveManualEntry} className="p-4 space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Employee *</label>
                <select
                  value={manualEmpId}
                  onChange={e => setManualEmpId(e.target.value)}
                  className="w-full px-3 py-2 bg-[#fafafb] border border-[#ececec] rounded-[14px]"
                  required
                >
                  {employees.map(emp => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.id})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Status</label>
                  <select
                    value={manualStatus}
                    onChange={e => setManualStatus(e.target.value as AttendanceStatus)}
                    className="w-full px-2 py-2 bg-[#fafafb] border border-[#ececec] rounded-[14px]"
                  >
                    <option value="PRESENT">PRESENT</option>
                    <option value="LATE">LATE</option>
                    <option value="HALF_DAY">HALF_DAY</option>
                    <option value="ON_LEAVE">ON_LEAVE</option>
                    <option value="ABSENT">ABSENT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17191c] mb-1">IN</label>
                  <input
                    type="time"
                    step="1"
                    value={manualInTime}
                    onChange={e => setManualInTime(e.target.value)}
                    className="w-full px-2 py-2 bg-[#fafafb] border border-[#ececec] rounded-[14px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17191c] mb-1">OUT</label>
                  <input
                    type="time"
                    step="1"
                    value={manualOutTime}
                    onChange={e => setManualOutTime(e.target.value)}
                    className="w-full px-2 py-2 bg-[#fafafb] border border-[#ececec] rounded-[14px]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Reason *</label>
                <input
                  type="text"
                  required
                  value={manualReason}
                  onChange={e => setManualReason(e.target.value)}
                  className="w-full px-3 py-2 bg-[#fafafb] border border-[#ececec] rounded-[14px]"
                />
              </div>
              <div className="pt-2 border-t border-[#ececec] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="h-8 px-3.5 rounded-full bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 px-4 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer"
                >
                  Save Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT / MANUAL OVERRIDE MODAL */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 bg-[#17191c]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[24px] border border-[#ececec] shadow-xl w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-[#ececec] bg-[#fafafb] flex items-center justify-between">
              <h3 className="text-base font-serif text-[#17191c]">Adjust Punch: {editingRecord.employeeName}</h3>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="h-8 w-8 rounded-full bg-white border border-[#ececec] flex items-center justify-center cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
            <form onSubmit={handleSaveOverride} className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Punch In *</label>
                  <input
                    type="time"
                    step="1"
                    required
                    value={overrideInTime}
                    onChange={e => setOverrideInTime(e.target.value)}
                    className="w-full px-3 py-2 bg-[#fafafb] border border-[#ececec] rounded-[14px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Punch Out</label>
                  <input
                    type="time"
                    step="1"
                    value={overrideOutTime}
                    onChange={e => setOverrideOutTime(e.target.value)}
                    className="w-full px-3 py-2 bg-[#fafafb] border border-[#ececec] rounded-[14px]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Override Reason *</label>
                <textarea
                  required
                  rows={2}
                  value={overrideReason}
                  onChange={e => setOverrideReason(e.target.value)}
                  className="w-full px-3 py-2 bg-[#fafafb] border border-[#ececec] rounded-[14px]"
                />
              </div>
              <div className="pt-2 border-t border-[#ececec] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="h-8 px-3.5 rounded-full bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 px-4 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer"
                >
                  Save Override
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CAMERA EVIDENCE INSPECTION MODAL */}
      {viewingEvidence && (
        <div className="fixed inset-0 z-50 bg-[#17191c]/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-[24px] border border-[#ececec] shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-[#ececec] bg-[#fafafb] flex items-center justify-between shrink-0">
              <h3 className="text-sm sm:text-base font-serif text-[#17191c]">
                Camera Proof: {viewingEvidence.employeeName}
              </h3>
              <button
                type="button"
                onClick={() => setViewingEvidence(null)}
                className="h-8 w-8 rounded-full bg-white border border-[#ececec] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X size={14} />
              </button>
            </div>
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto">
              <div className="flex flex-col items-center p-3 rounded-[16px] bg-[#fafafb] border border-[#ececec]">
                <span className="text-[11px] font-bold uppercase text-emerald-700 mb-2">
                  IN ({viewingEvidence.inTime || '—'})
                </span>
                {viewingEvidence.inEvidence?.snapshotDataUrl ? (
                  <img
                    src={viewingEvidence.inEvidence.snapshotDataUrl}
                    alt="Punch In"
                    className="w-40 aspect-square object-cover rounded-xl border border-[#dcdfe4]"
                  />
                ) : (
                  <div className="w-40 aspect-square rounded-xl bg-gray-100 flex items-center justify-center text-[10px] text-gray-400">
                    {loadingEvidence ? 'Loading...' : 'No Photo'}
                  </div>
                )}
              </div>
              <div className="flex flex-col items-center p-3 rounded-[16px] bg-[#fafafb] border border-[#ececec]">
                <span className="text-[11px] font-bold uppercase text-amber-700 mb-2">
                  OUT ({viewingEvidence.outTime || 'Active'})
                </span>
                {viewingEvidence.outEvidence?.snapshotDataUrl ? (
                  <img
                    src={viewingEvidence.outEvidence.snapshotDataUrl}
                    alt="Punch Out"
                    className="w-40 aspect-square object-cover rounded-xl border border-[#dcdfe4]"
                  />
                ) : (
                  <div className="w-40 aspect-square rounded-xl bg-gray-100 flex items-center justify-center text-[10px] text-gray-400">
                    No Photo
                  </div>
                )}
              </div>
            </div>
            <div className="p-3 bg-[#fafafb] border-t border-[#ececec] flex justify-end">
              <button
                type="button"
                onClick={() => setViewingEvidence(null)}
                className="h-8 px-4 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
