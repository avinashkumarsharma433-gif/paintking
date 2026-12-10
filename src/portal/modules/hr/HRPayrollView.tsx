import React, { useState, useMemo } from 'react';
import {
  Calendar,
  Search,
  FileSpreadsheet,
  FileText,
  Eye,
  Sliders,
  X,
} from 'lucide-react';
import { Employee, AttendanceRecord } from '../../types/hrAttendanceTypes';
import {
  calculateEmployeeMonthlyPayroll,
  exportEmployeeMonthlyPayrollCSV,
} from '../../services/payrollCalculationService';
import { generateEmployeeSalarySlipPDF } from '../../services/payrollPdfService';

interface HRPayrollViewProps {
  employees: Employee[];
  attendanceRecords: AttendanceRecord[];
  onUpdateEmployeeRate?: (empId: string, dailyRate: number) => void;
}

export const HRPayrollView: React.FC<HRPayrollViewProps> = ({
  employees,
  attendanceRecords,
  onUpdateEmployeeRate,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [inspectingEmpId, setInspectingEmpId] = useState<string | null>(null);

  const [editingRateEmp, setEditingRateEmp] = useState<Employee | null>(null);
  const [newDailyRate, setNewDailyRate] = useState<number>(750);

  const allSummaries = useMemo(
    () => employees.map(emp => calculateEmployeeMonthlyPayroll(emp, selectedMonth, attendanceRecords)),
    [employees, selectedMonth, attendanceRecords]
  );

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return allSummaries.filter(s => {
      const matchesSearch =
        !q ||
        s.employee.name.toLowerCase().includes(q) ||
        s.employee.id.toLowerCase().includes(q);
      const matchesDept = selectedDept === 'ALL' || s.employee.department === selectedDept;
      return matchesSearch && matchesDept;
    });
  }, [allSummaries, searchQuery, selectedDept]);

  const totalPlantPayout = filteredSummaries.reduce((acc, s) => acc + s.totalGrossPayable, 0);
  const totalPlantOtHours = filteredSummaries.reduce((acc, s) => acc + s.totalOtHours, 0);
  const totalPresentDays = filteredSummaries.reduce((acc, s) => acc + s.presentDays, 0);

  const inspectingSummary = inspectingEmpId
    ? allSummaries.find(s => s.employee.id === inspectingEmpId)
    : null;

  const handleSaveRate = () => {
    if (editingRateEmp && onUpdateEmployeeRate) {
      onUpdateEmployeeRate(editingRateEmp.id, newDailyRate);
    }
    setEditingRateEmp(null);
  };

  return (
    <div className="space-y-3">
      {/* Header & Controls */}
      <div className="bg-white p-3 sm:p-4 rounded-[20px] border border-[#ececec] shadow-2xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm sm:text-base font-serif text-[#17191c]">Payroll &amp; OT Wages</h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
              {filteredSummaries.length} Staff
            </span>
          </div>

          <div className="flex items-center gap-1.5 h-8 bg-[#fafafb] px-3 rounded-full border border-[#ececec]">
            <Calendar size={13} className="text-[#c09748]" />
            <input
              type="month"
              value={selectedMonth}
              onChange={e => setSelectedMonth(e.target.value)}
              className="text-xs bg-transparent text-[#17191c] font-mono font-semibold focus:outline-none cursor-pointer"
            />
          </div>
        </div>

        {/* 3 Compact KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="p-2.5 rounded-[14px] bg-[#faf7ed] border border-[#f4e5be]">
            <span className="text-[10px] font-mono uppercase text-[#8a6521] font-bold block">Gross Payout</span>
            <span className="text-sm sm:text-base font-mono font-bold text-[#17191c]">
              ₹{totalPlantPayout.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="p-2.5 rounded-[14px] bg-amber-50/70 border border-amber-200">
            <span className="text-[10px] font-mono uppercase text-amber-800 font-bold block">OT Hours (1.5x)</span>
            <span className="text-sm sm:text-base font-mono font-bold text-amber-900">
              {totalPlantOtHours} hrs
            </span>
          </div>
          <div className="p-2.5 rounded-[14px] bg-emerald-50/70 border border-emerald-200">
            <span className="text-[10px] font-mono uppercase text-emerald-800 font-bold block">Present Man-Days</span>
            <span className="text-sm sm:text-base font-mono font-bold text-emerald-700">
              {totalPresentDays} days
            </span>
          </div>
        </div>

        {/* Search & Dept Filter */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="sm:col-span-7 relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#979799]" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search employee or ID..."
              className="w-full h-8 pl-8 pr-3 text-xs bg-[#fafafb] border border-[#ececec] rounded-full text-[#17191c] focus:outline-none focus:border-[#c09748] focus:bg-white"
            />
          </div>
          <div className="sm:col-span-5">
            <select
              value={selectedDept}
              onChange={e => setSelectedDept(e.target.value)}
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
        </div>
      </div>

      {/* Desktop 4-Column Table */}
      <div className="hidden sm:block bg-white rounded-[20px] border border-[#ececec] overflow-hidden shadow-2xs">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#f2f2f3] border-b border-[#dcdfe4] text-[11px] font-semibold uppercase tracking-wider text-[#17191c]">
              <th className="py-2.5 px-3.5">Employee &amp; Dept</th>
              <th className="py-2.5 px-3">Rate &amp; Attendance</th>
              <th className="py-2.5 px-3">OT &amp; Gross Salary</th>
              <th className="py-2.5 px-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ececec] text-xs text-[#17191c]">
            {filteredSummaries.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-10 text-center text-[#777b86]">
                  No payroll records found.
                </td>
              </tr>
            ) : (
              filteredSummaries.map(s => (
                <tr key={s.employee.id} className="hover:bg-[#fafafb] transition">
                  <td className="py-2.5 px-3.5">
                    <div className="font-semibold text-[#17191c]">{s.employee.name}</div>
                    <div className="text-[10.5px] font-mono text-[#777b86]">
                      {s.employee.id} • {s.employee.department}
                    </div>
                  </td>

                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold">₹{s.dailyRate}/d</span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRateEmp(s.employee);
                          setNewDailyRate(s.dailyRate);
                        }}
                        className="text-[#8a6521] hover:text-[#17191c] cursor-pointer"
                        title="Edit Daily Rate"
                      >
                        <Sliders size={12} />
                      </button>
                      <span className="px-2 py-0.2 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px] border border-emerald-200">
                        {s.presentDays}d
                      </span>
                      {s.absentDays > 0 && (
                        <span className="text-[10px] font-mono text-rose-700">{s.absentDays}a</span>
                      )}
                    </div>
                  </td>

                  <td className="py-2.5 px-3">
                    <div className="font-mono font-bold text-[#17191c]">
                      ₹{s.totalGrossPayable.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[10px] font-mono text-[#777b86]">
                      Base ₹{s.baseSalaryEarned.toLocaleString('en-IN')}
                      {s.totalOtHours > 0 ? ` + OT ${s.totalOtHours}h (₹${s.otEarnings})` : ''}
                    </div>
                  </td>

                  <td className="py-2.5 px-3.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setInspectingEmpId(s.employee.id)}
                        className="h-7 px-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye size={11} className="text-[#c09748]" />
                        <span>Log</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => generateEmployeeSalarySlipPDF(s)}
                        className="h-7 px-2.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <FileText size={11} />
                        <span>PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => exportEmployeeMonthlyPayrollCSV(s)}
                        className="h-7 w-7 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#777b86] border border-[#dcdfe4] inline-flex items-center justify-center cursor-pointer"
                        title="Export CSV"
                      >
                        <FileSpreadsheet size={12} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards (<640px) */}
      <div className="sm:hidden space-y-2">
        {filteredSummaries.map(s => (
          <div key={s.employee.id} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-bold text-[#17191c]">{s.employee.name}</div>
                <div className="text-[10.5px] font-mono text-[#777b86]">{s.employee.id} • {s.employee.department}</div>
              </div>
              <div className="text-right font-mono">
                <div className="font-bold text-[#17191c]">₹{s.totalGrossPayable.toLocaleString('en-IN')}</div>
                <div className="text-[10px] text-[#777b86]">₹{s.dailyRate}/d</div>
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#777b86]">
              <span>{s.presentDays} Present • {s.totalOtHours}h OT</span>
              <button
                type="button"
                onClick={() => {
                  setEditingRateEmp(s.employee);
                  setNewDailyRate(s.dailyRate);
                }}
                className="text-[#8a6521] font-semibold cursor-pointer"
              >
                Edit Rate
              </button>
            </div>
            <div className="flex items-center gap-1.5 pt-2 border-t border-[#ececec]">
              <button
                type="button"
                onClick={() => setInspectingEmpId(s.employee.id)}
                className="flex-1 h-7 bg-white border border-[#dcdfe4] rounded-full text-[11px] font-semibold text-[#17191c] flex items-center justify-center gap-1 cursor-pointer"
              >
                <Eye size={11} />
                <span>Statement</span>
              </button>
              <button
                type="button"
                onClick={() => generateEmployeeSalarySlipPDF(s)}
                className="h-7 px-3 bg-[#faf3e0] border border-[#f4e5be] rounded-full text-[11px] font-bold text-[#8a6521] flex items-center gap-1 cursor-pointer"
              >
                <FileText size={11} />
                <span>PDF</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* DETAIL INSPECT MODAL */}
      {inspectingSummary && (
        <div className="fixed inset-0 z-50 bg-[#17191c]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-[24px] max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-[#ececec] overflow-hidden">
            <div className="p-4 border-b border-[#ececec] flex items-center justify-between bg-[#fafafb]">
              <div>
                <span className="text-[10.5px] font-mono font-bold uppercase text-[#8a6521]">
                  {inspectingSummary.month} Statement • {inspectingSummary.employee.id}
                </span>
                <h3 className="text-base font-serif text-[#17191c]">{inspectingSummary.employee.name}</h3>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => generateEmployeeSalarySlipPDF(inspectingSummary)}
                  className="h-8 px-3 bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold rounded-full flex items-center gap-1 cursor-pointer"
                >
                  <FileText size={12} />
                  <span>PDF Slip</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectingEmpId(null)}
                  className="h-8 w-8 rounded-full bg-white border border-[#ececec] flex items-center justify-center text-[#777b86] cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#faf7ed] border border-[#f4e5be] p-3 rounded-[16px] text-xs">
                <div>
                  <span className="text-[#8a6521] block text-[10px] font-mono uppercase">Present</span>
                  <strong className="font-mono text-sm">{inspectingSummary.presentDays}d</strong>
                </div>
                <div>
                  <span className="text-[#8a6521] block text-[10px] font-mono uppercase">Absent</span>
                  <strong className="font-mono text-sm text-rose-700">{inspectingSummary.absentDays}d</strong>
                </div>
                <div>
                  <span className="text-[#8a6521] block text-[10px] font-mono uppercase">OT Hours</span>
                  <strong className="font-mono text-sm text-amber-700">{inspectingSummary.totalOtHours}h</strong>
                </div>
                <div>
                  <span className="text-[#8a6521] block text-[10px] font-mono uppercase">Net Payable</span>
                  <strong className="font-mono text-sm text-[#8a6521]">₹{inspectingSummary.totalGrossPayable.toLocaleString('en-IN')}</strong>
                </div>
              </div>

              <div className="border border-[#ececec] rounded-[16px] overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f2f2f3] text-[10px] font-bold uppercase text-[#17191c] border-b border-[#dcdfe4]">
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">IN / OUT</th>
                      <th className="py-2 px-3">OT</th>
                      <th className="py-2 px-3 text-right">Earned</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ececec]">
                    {inspectingSummary.dailyBreakdown.map(row => (
                      <tr key={row.date} className="hover:bg-[#fafafb]">
                        <td className="py-1.5 px-3 font-mono">{row.date} ({row.dayName})</td>
                        <td className="py-1.5 px-3 font-semibold">{row.status}</td>
                        <td className="py-1.5 px-3 font-mono text-[11px]">
                          {row.inTime || '--'} / {row.outTime || '--'}
                        </td>
                        <td className="py-1.5 px-3 font-mono text-amber-700">
                          {row.otHours > 0 ? `+${row.otHours}h` : '--'}
                        </td>
                        <td className="py-1.5 px-3 text-right font-mono font-bold">₹{row.earnedAmount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT DAILY WAGE RATE MODAL */}
      {editingRateEmp && (
        <div className="fixed inset-0 z-50 bg-[#17191c]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[24px] max-w-sm w-full p-4 space-y-3 shadow-2xl border border-[#ececec]">
            <h3 className="text-base font-serif text-[#17191c]">Update Rate: {editingRateEmp.name}</h3>
            <div>
              <label className="text-xs font-semibold text-[#17191c] block mb-1">Daily Rate (₹ / 8h shift)</label>
              <input
                type="number"
                value={newDailyRate}
                onChange={e => setNewDailyRate(Math.max(100, Number(e.target.value)))}
                className="w-full p-2.5 rounded-[14px] border border-[#ececec] text-sm font-mono font-bold focus:outline-none focus:border-[#c09748]"
              />
              <p className="text-[10.5px] font-mono text-[#777b86] mt-1">
                OT Rate (1.5x): ₹{Math.round((newDailyRate / 8) * 1.5)}/hr
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#ececec]">
              <button
                type="button"
                onClick={() => setEditingRateEmp(null)}
                className="h-8 px-3.5 rounded-full bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveRate}
                className="h-8 px-4 bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold rounded-full cursor-pointer"
              >
                Save Rate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
