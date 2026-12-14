import React, { useState, useMemo } from 'react';
import {
  Calendar,
  Search,
  FileSpreadsheet,
  FileText,
  Eye,
  Sliders,
  X,
  Plus,
  CheckCircle2,
  XCircle,
  Trash2,
  Lock,
  Receipt,
  Wallet,
  Settings,
  Download,
} from 'lucide-react';
import {
  Employee,
  AttendanceRecord,
  PlantHoliday,
  PayrollPolicy,
  HrExpenseClaim,
  HrAdvanceRecord,
  HrPayrollRun,
  ExpenseCategory,
} from '../../types/hrAttendanceTypes';
import {
  DEFAULT_PAYROLL_POLICY,
  calculateEmployeeMonthlyPayroll,
  exportEmployeeMonthlyPayrollCSV,
  exportBankPayoutCSV,
} from '../../services/payrollCalculationService';
import {
  generateEmployeeSalarySlipPDF,
  generateBulkSalarySlipsPDF,
  generateCombinedPayrollRegisterPDF,
} from '../../services/payrollPdfService';
import { PaintkingDatePicker } from '../../components/PaintkingDatePicker';
import { getLocalIsoDate } from '../../types/portalTypes';
import { formatDateDDMMYYYY, numberToWordsINR } from '../../utils/pdfStandardHeader';

interface HRPayrollViewProps {
  employees: Employee[];
  attendanceRecords: AttendanceRecord[];
  holidays?: PlantHoliday[];
  policy?: PayrollPolicy;
  expenses?: HrExpenseClaim[];
  advances?: HrAdvanceRecord[];
  payrollRuns?: HrPayrollRun[];
  activePlant?: string;
  canManagePayrollMoney?: boolean;
  actorName?: string;
  onUpdateEmployeeRate?: (empId: string, newRate: number) => void;
  onSavePolicy?: (policy: PayrollPolicy) => void;
  onSaveExpense?: (expense: HrExpenseClaim) => void;
  onDeleteExpense?: (expenseId: string) => void;
  onSaveAdvance?: (advance: HrAdvanceRecord) => void;
  onDeleteAdvance?: (advanceId: string) => void;
  onSavePayrollRun?: (
    run: HrPayrollRun,
    settledExpenseIds: string[],
    advanceRecoveries: { advanceId: string; recoveredDelta: number }[]
  ) => Promise<void> | void;
}

type PayrollSubTab = 'SHEET' | 'EXPENSES' | 'ADVANCES';

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Travel',
  'Fuel',
  'Toll & Parking',
  'Site Material',
  'Food/Lodging',
  'Other',
];

export const HRPayrollView: React.FC<HRPayrollViewProps> = ({
  employees,
  attendanceRecords,
  holidays = [],
  policy = DEFAULT_PAYROLL_POLICY,
  expenses = [],
  advances = [],
  payrollRuns = [],
  activePlant = 'ALL',
  canManagePayrollMoney = false,
  actorName = 'HR Admin',
  onUpdateEmployeeRate,
  onSavePolicy,
  onSaveExpense,
  onDeleteExpense,
  onSaveAdvance,
  onDeleteAdvance,
  onSavePayrollRun,
}) => {
  const [subTab, setSubTab] = useState<PayrollSubTab>('SHEET');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [inspectingEmpId, setInspectingEmpId] = useState<string | null>(null);

  const [editingRateEmp, setEditingRateEmp] = useState<Employee | null>(null);
  const [newDailyRate, setNewDailyRate] = useState<number>(750);

  // Policy Modal State
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const [policyDraft, setPolicyDraft] = useState<PayrollPolicy>(policy);

  // Finalize Month Lock State
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [paymentRefInput, setPaymentRefInput] = useState('');
  const [showFinalizeModal, setShowFinalizeModal] = useState(false);

  // Add Expense Modal State (HR & SUPER_ADMIN only)
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expEmpId, setExpEmpId] = useState('');
  const [expDate, setExpDate] = useState(() => getLocalIsoDate());
  const [expMonth, setExpMonth] = useState(selectedMonth);
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Travel');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState<number>(0);

  // Add Advance Modal State (HR & SUPER_ADMIN only)
  const [showAdvanceModal, setShowAdvanceModal] = useState(false);
  const [advEmpId, setAdvEmpId] = useState('');
  const [advDate, setAdvDate] = useState(() => getLocalIsoDate());
  const [advMonth, setAdvMonth] = useState(selectedMonth);
  const [advAmount, setAdvAmount] = useState<number>(2000);
  const [advMonthlyDeduction, setAdvMonthlyDeduction] = useState<number>(2000);
  const [advReason, setAdvReason] = useState('');

  const allSummaries = useMemo(
    () =>
      employees.map(emp =>
        calculateEmployeeMonthlyPayroll(emp, selectedMonth, attendanceRecords, {
          policy,
          holidays,
          expenses,
          advances,
        })
      ),
    [employees, selectedMonth, attendanceRecords, policy, holidays, expenses, advances]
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

  const monthExpenses = useMemo(
    () => expenses.filter(e => e.payrollMonth === selectedMonth),
    [expenses, selectedMonth]
  );

  const activeRunId = `PR-${selectedMonth}-${activePlant || 'ALL'}`;
  const currentPayrollRun = payrollRuns.find(r => r.id === activeRunId || (r.month === selectedMonth && r.plant === (activePlant || 'ALL')));

  const totalNetPayout = filteredSummaries.reduce((acc, s) => acc + s.netPayable, 0);
  const totalWagesGross = filteredSummaries.reduce((acc, s) => acc + s.totalGrossPayable, 0);
  const totalDeductionsAll = filteredSummaries.reduce((acc, s) => acc + s.totalDeductions, 0);
  const totalReimbursementsAll = filteredSummaries.reduce((acc, s) => acc + s.reimbursementsTotal, 0);
  const totalPlantOtHours = filteredSummaries.reduce((acc, s) => acc + s.totalOtHours, 0);

  const inspectingSummary = inspectingEmpId
    ? allSummaries.find(s => s.employee.id === inspectingEmpId)
    : null;

  const handleSaveRate = () => {
    if (editingRateEmp && onUpdateEmployeeRate) {
      onUpdateEmployeeRate(editingRateEmp.id, newDailyRate);
    }
    setEditingRateEmp(null);
  };

  const handleAddExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePayrollMoney || !onSaveExpense) return;
    const emp = employees.find(x => x.id === expEmpId) || employees[0];
    if (!emp || expAmount <= 0 || !expDesc.trim()) return;

    const record: HrExpenseClaim = {
      id: `EXP-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      employeeId: emp.id,
      employeeName: emp.name,
      plant: emp.plant || activePlant || 'Haridwar',
      expenseDate: expDate,
      payrollMonth: expMonth || selectedMonth,
      category: expCategory,
      description: expDesc.trim(),
      amount: Math.round(expAmount),
      status: 'APPROVED',
      createdBy: actorName,
      approvedBy: actorName,
      approvedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    onSaveExpense(record);
    setShowExpenseModal(false);
    setExpDesc('');
    setExpAmount(0);
  };

  const handleAddAdvanceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePayrollMoney || !onSaveAdvance) return;
    const emp = employees.find(x => x.id === advEmpId) || employees[0];
    if (!emp || advAmount <= 0) return;

    const record: HrAdvanceRecord = {
      id: `ADV-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      employeeId: emp.id,
      employeeName: emp.name,
      plant: emp.plant || activePlant || 'Haridwar',
      advanceDate: advDate,
      payrollMonth: advMonth || selectedMonth,
      amount: Math.round(advAmount),
      monthlyDeduction: Math.min(Math.round(advAmount), Math.max(100, Math.round(advMonthlyDeduction || advAmount))),
      recoveredAmount: 0,
      reason: advReason.trim() || 'Salary Advance',
      status: 'ACTIVE',
      approvedBy: actorName,
      createdAt: new Date().toISOString(),
    };
    onSaveAdvance(record);
    setShowAdvanceModal(false);
    setAdvReason('');
  };

  const handleFinalizePayroll = async () => {
    if (!canManagePayrollMoney || !onSavePayrollRun || allSummaries.length === 0) return;
    setIsFinalizing(true);
    try {
      const alreadyFinalized = Boolean(currentPayrollRun && currentPayrollRun.status !== 'DRAFT');
      const run: HrPayrollRun = {
        id: activeRunId,
        month: selectedMonth,
        plant: activePlant || 'ALL',
        status: paymentRefInput.trim() ? 'PAID' : 'FINALIZED',
        policySnapshot: policy,
        lineItems: allSummaries.map(s => ({
          employeeId: s.employee.id,
          employeeName: s.employee.name,
          department: s.employee.department,
          designation: s.employee.designation,
          payType: s.payType,
          payableDays: s.payableDays,
          presentDays: s.presentDays,
          halfDays: s.halfDays,
          absentDays: s.absentDays,
          sundayWorkedDays: s.sundayWorkedDays,
          holidayWorkedDays: s.holidayWorkedDays,
          totalOtHours: s.totalOtHours,
          dailyRate: s.dailyRate,
          baseSalaryEarned: s.baseSalaryEarned,
          otEarnings: s.otEarnings,
          totalGrossPayable: s.totalGrossPayable,
          pfDeduction: s.pfDeduction,
          employerPfShare: s.employerPfShare,
          esicDeduction: s.esicDeduction,
          ptDeduction: s.ptDeduction,
          advanceDeduction: s.advanceDeduction,
          totalDeductions: s.totalDeductions,
          reimbursementsTotal: s.reimbursementsTotal,
          netPayable: s.netPayable,
          bankAccountNo: s.employee.bankAccountNo,
          bankIfsc: s.employee.bankIfsc,
          bankName: s.employee.bankName,
          upiId: s.employee.upiId,
        })),
        totalGrossPayout: allSummaries.reduce((a, s) => a + s.totalGrossPayable, 0),
        totalDeductions: allSummaries.reduce((a, s) => a + s.totalDeductions, 0),
        totalReimbursements: allSummaries.reduce((a, s) => a + s.reimbursementsTotal, 0),
        totalNetPayout: allSummaries.reduce((a, s) => a + s.netPayable, 0),
        finalizedBy: actorName,
        finalizedAt: new Date().toISOString(),
        paymentReference: paymentRefInput.trim() || undefined,
      };

      const settledExpenseIds = expenses
        .filter(e => e.payrollMonth === selectedMonth && e.status === 'APPROVED')
        .map(e => e.id);

      // Avoid double-deducting advance EMIs if month was already finalized previously
      const advanceRecoveries: { advanceId: string; recoveredDelta: number }[] = [];
      if (!alreadyFinalized) {
        for (const adv of advances) {
          if (adv.status !== 'ACTIVE') continue;
          if (adv.payrollMonth && adv.payrollMonth > selectedMonth) continue;
          const remaining = Math.max(0, adv.amount - adv.recoveredAmount);
          const delta = Math.min(remaining, adv.monthlyDeduction || remaining);
          if (delta > 0) advanceRecoveries.push({ advanceId: adv.id, recoveredDelta: delta });
        }
      }

      await onSavePayrollRun(run, settledExpenseIds, advanceRecoveries);
      setShowFinalizeModal(false);
    } finally {
      setIsFinalizing(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Header & Sub-Tabs */}
      <div className="bg-white p-3 sm:p-4 rounded-[20px] border border-[#ececec] shadow-2xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm sm:text-base font-serif text-[#17191c]">Payroll, OT &amp; Reimbursements</h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
              {filteredSummaries.length} Staff • {policy.standardDutyHours}h Duty
            </span>
            {currentPayrollRun && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                <Lock size={10} />
                <span>{currentPayrollRun.status}</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1.5 h-8 bg-[#fafafb] px-3 rounded-full border border-[#ececec]">
              <Calendar size={13} className="text-[#c09748]" />
              <input
                type="month"
                value={selectedMonth}
                onChange={e => setSelectedMonth(e.target.value)}
                className="text-xs bg-transparent text-[#17191c] font-mono font-semibold focus:outline-none cursor-pointer"
              />
            </div>

            {canManagePayrollMoney && (
              <button
                type="button"
                onClick={() => {
                  setPolicyDraft(policy);
                  setShowPolicyModal(true);
                }}
                className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1 active:scale-95"
              >
                <Settings size={13} className="text-[#c09748]" />
                <span>Policy</span>
              </button>
            )}
          </div>
        </div>

        {/* 3 Clean Pill Sub-Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#f2f2f3]">
          <div className="flex items-center gap-1 p-0.5 bg-[#fafafb] border border-[#ececec] rounded-full">
            <button
              type="button"
              onClick={() => setSubTab('SHEET')}
              className={`h-7 px-3 rounded-full text-xs font-semibold transition cursor-pointer ${
                subTab === 'SHEET'
                  ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold'
                  : 'text-[#777b86] hover:text-[#17191c]'
              }`}
            >
              Salary Sheet
            </button>
            <button
              type="button"
              onClick={() => setSubTab('EXPENSES')}
              className={`h-7 px-3 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1 ${
                subTab === 'EXPENSES'
                  ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold'
                  : 'text-[#777b86] hover:text-[#17191c]'
              }`}
            >
              <Receipt size={12} />
              <span>Expenses ({monthExpenses.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('ADVANCES')}
              className={`h-7 px-3 rounded-full text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1 ${
                subTab === 'ADVANCES'
                  ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold'
                  : 'text-[#777b86] hover:text-[#17191c]'
              }`}
            >
              <Wallet size={12} />
              <span>Advances ({advances.filter(a => a.status === 'ACTIVE').length})</span>
            </button>
          </div>

          {subTab === 'SHEET' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => generateBulkSalarySlipsPDF(filteredSummaries, selectedMonth)}
                className="h-7 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 active:scale-95"
                title="Download Individual Salary Slips for all employees in 1 PDF"
              >
                <FileText size={12} />
                <span>All Slips PDF</span>
              </button>
              <button
                type="button"
                onClick={() => generateCombinedPayrollRegisterPDF(filteredSummaries, selectedMonth)}
                className="h-7 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1 active:scale-95"
              >
                <Download size={12} className="text-[#c09748]" />
                <span>Register PDF</span>
              </button>
              <button
                type="button"
                onClick={() => exportBankPayoutCSV(filteredSummaries, selectedMonth)}
                className="h-7 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1 active:scale-95"
              >
                <FileSpreadsheet size={12} className="text-[#c09748]" />
                <span>Bank CSV</span>
              </button>
              {canManagePayrollMoney && (
                <button
                  type="button"
                  onClick={() => {
                    setPaymentRefInput(currentPayrollRun?.paymentReference || '');
                    setShowFinalizeModal(true);
                  }}
                  className="h-7 px-3 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 active:scale-95"
                >
                  <Lock size={11} />
                  <span>{currentPayrollRun ? 'Update Run' : 'Finalize Month'}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* 4 Symmetric KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="p-2.5 rounded-[14px] bg-[#faf7ed] border border-[#f4e5be]">
            <span className="text-[10px] font-mono uppercase text-[#8a6521] font-bold block">Net In-Hand Payout</span>
            <span className="text-sm sm:text-base font-mono font-bold text-[#17191c]">
              ₹{totalNetPayout.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="p-2.5 rounded-[14px] bg-emerald-50/70 border border-emerald-200">
            <span className="text-[10px] font-mono uppercase text-emerald-800 font-bold block">
              Base + OT ({totalPlantOtHours}h)
            </span>
            <span className="text-sm sm:text-base font-mono font-bold text-emerald-700">
              ₹{totalWagesGross.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="p-2.5 rounded-[14px] bg-rose-50/70 border border-rose-200">
            <span className="text-[10px] font-mono uppercase text-rose-800 font-bold block">PF / ESIC / Adv Cut</span>
            <span className="text-sm sm:text-base font-mono font-bold text-rose-700">
              -₹{totalDeductionsAll.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="p-2.5 rounded-[14px] bg-amber-50/70 border border-amber-200">
            <span className="text-[10px] font-mono uppercase text-amber-800 font-bold block">Approved Expenses (+)</span>
            <span className="text-sm sm:text-base font-mono font-bold text-amber-900">
              +₹{totalReimbursementsAll.toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        {subTab === 'SHEET' && (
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
        )}
      </div>

      {/* SUB-TAB 1: SALARY SHEET */}
      {subTab === 'SHEET' && (
        <>
          <div className="hidden sm:block bg-white rounded-[20px] border border-[#ececec] overflow-hidden shadow-2xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f2f2f3] border-b border-[#dcdfe4] text-[11px] font-semibold uppercase tracking-wider text-[#17191c]">
                  <th className="py-2.5 px-3.5">Employee &amp; Structure</th>
                  <th className="py-2.5 px-3">Payable Days &amp; OT</th>
                  <th className="py-2.5 px-3">Net Salary Breakdown</th>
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
                          {s.employee.id} • {s.payType === 'FIXED_MONTHLY' ? 'Fixed/26d' : 'Daily+OT'}
                        </div>
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-bold">
                            ₹{Math.round(s.dailyRate)}/d
                          </span>
                          {canManagePayrollMoney && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRateEmp(s.employee);
                                setNewDailyRate(
                                  s.payType === 'FIXED_MONTHLY' ? s.monthlySalaryBase : s.dailyRate
                                );
                              }}
                              className="text-[#8a6521] hover:text-[#17191c] cursor-pointer"
                              title="Edit Rate"
                            >
                              <Sliders size={12} />
                            </button>
                          )}
                          <span className="px-2 py-0.2 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px] border border-emerald-200">
                            {s.payableDays}d
                          </span>
                          {s.sundayWorkedDays + s.holidayWorkedDays > 0 && (
                            <span className="text-[10px] font-mono text-[#8a6521]">
                              +{s.sundayWorkedDays + s.holidayWorkedDays} Sun/Hol
                            </span>
                          )}
                          {s.totalOtHours > 0 && (
                            <span className="text-[10px] font-mono text-amber-800">
                              +{s.totalOtHours}h OT
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="font-mono font-bold text-[#17191c]">
                          ₹{s.netPayable.toLocaleString('en-IN')}
                        </div>
                        <div className="text-[10px] font-mono text-[#777b86]">
                          Gross ₹{s.totalGrossPayable.toLocaleString('en-IN')}
                          {s.totalDeductions > 0 ? ` - Cut ₹${s.totalDeductions.toLocaleString('en-IN')}` : ''}
                          {s.reimbursementsTotal > 0 ? ` + Exp ₹${s.reimbursementsTotal.toLocaleString('en-IN')}` : ''}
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
                            <span>Slip PDF</span>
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

          {/* Mobile Cards */}
          <div className="sm:hidden space-y-2">
            {filteredSummaries.map(s => (
              <div key={s.employee.id} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-[#17191c]">{s.employee.name}</div>
                    <div className="text-[10.5px] font-mono text-[#777b86]">
                      {s.employee.id} • {s.payType === 'FIXED_MONTHLY' ? 'Fixed/26d' : 'Daily+OT'}
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="font-bold text-[#17191c]">₹{s.netPayable.toLocaleString('en-IN')}</div>
                    <div className="text-[10px] text-[#777b86]">Gross ₹{s.totalGrossPayable.toLocaleString('en-IN')}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#777b86]">
                  <span>
                    {s.payableDays}d • {s.totalOtHours}h OT
                    {s.reimbursementsTotal > 0 ? ` • +₹${s.reimbursementsTotal} Exp` : ''}
                  </span>
                  {s.totalDeductions > 0 && (
                    <span className="font-mono text-rose-700">-₹{s.totalDeductions}</span>
                  )}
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
                    <span>Slip PDF</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* SUB-TAB 2: EXPENSES & REIMBURSEMENTS (HR & SUPER_ADMIN ONLY WRITE) */}
      {subTab === 'EXPENSES' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3 rounded-[18px] border border-[#ececec]">
            <span className="text-xs text-[#777b86]">
              {canManagePayrollMoney
                ? 'Approved expenses auto-add to Net Salary without PF deductions.'
                : 'Read-only view (Expense entry & approval restricted to HR / Super Admin).'}
            </span>
            {canManagePayrollMoney && employees.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setExpEmpId(employees[0]?.id || '');
                  setExpMonth(selectedMonth);
                  setShowExpenseModal(true);
                }}
                className="h-8 px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Plus size={13} />
                <span>Add Expense Claim</span>
              </button>
            )}
          </div>

          <div className="hidden sm:block bg-white rounded-[20px] border border-[#ececec] overflow-hidden shadow-2xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f2f2f3] border-b border-[#dcdfe4] text-[11px] font-semibold uppercase tracking-wider text-[#17191c]">
                  <th className="py-2.5 px-3.5">Employee &amp; Date</th>
                  <th className="py-2.5 px-3">Category &amp; Particulars</th>
                  <th className="py-2.5 px-3">Amount &amp; Status</th>
                  <th className="py-2.5 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ececec]">
                {monthExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[#777b86]">
                      No expense claims recorded for {selectedMonth}.
                    </td>
                  </tr>
                ) : (
                  monthExpenses.map(exp => (
                    <tr key={exp.id} className="hover:bg-[#fafafb]">
                      <td className="py-2.5 px-3.5">
                        <div className="font-semibold text-[#17191c]">{exp.employeeName}</div>
                        <div className="text-[10.5px] font-mono text-[#777b86]">
                          {formatDateDDMMYYYY(exp.expenseDate)} • {exp.employeeId}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.2 rounded-full bg-[#faf3e0] text-[#8a6521] text-[10px] font-bold border border-[#f4e5be]">
                          {exp.category}
                        </span>
                        <div className="text-[#17191c] mt-0.5">{exp.description}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        <div className="font-bold text-[#17191c]">₹{exp.amount.toLocaleString('en-IN')}</div>
                        <span className="text-[10px] font-bold text-emerald-700">{exp.status}</span>
                      </td>
                      <td className="py-2.5 px-3.5 text-right">
                        {canManagePayrollMoney ? (
                          <div className="inline-flex items-center gap-1">
                            {exp.status !== 'APPROVED' && exp.status !== 'PAID_IN_PAYROLL' && onSaveExpense && (
                              <button
                                type="button"
                                onClick={() => onSaveExpense({ ...exp, status: 'APPROVED', approvedBy: actorName, approvedAt: new Date().toISOString() })}
                                className="h-7 w-7 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center justify-center cursor-pointer"
                                title="Approve"
                              >
                                <CheckCircle2 size={13} />
                              </button>
                            )}
                            {exp.status === 'PENDING' && onSaveExpense && (
                              <button
                                type="button"
                                onClick={() => onSaveExpense({ ...exp, status: 'REJECTED' })}
                                className="h-7 w-7 rounded-full bg-amber-50 text-amber-800 border border-amber-200 inline-flex items-center justify-center cursor-pointer"
                                title="Reject"
                              >
                                <XCircle size={13} />
                              </button>
                            )}
                            {onDeleteExpense && exp.status !== 'PAID_IN_PAYROLL' && (
                              <button
                                type="button"
                                onClick={() => onDeleteExpense(exp.id)}
                                className="h-7 w-7 rounded-full bg-rose-50 text-rose-700 border border-rose-200 inline-flex items-center justify-center cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] text-[#979799]">View Only</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="sm:hidden space-y-2">
            {monthExpenses.map(exp => (
              <div key={exp.id} className="p-3 bg-[#fafafb] rounded-[16px] border border-[#ececec] space-y-1.5 text-xs">
                <div className="flex justify-between font-bold text-[#17191c]">
                  <span>{exp.employeeName}</span>
                  <span className="font-mono">₹{exp.amount.toLocaleString('en-IN')}</span>
                </div>
                <div className="text-[11px] text-[#777b86]">
                  {exp.category}: {exp.description} ({formatDateDDMMYYYY(exp.expenseDate)})
                </div>
                <div className="flex justify-between items-center pt-1">
                  <span className="text-[10px] font-mono font-bold text-emerald-700">{exp.status}</span>
                  {canManagePayrollMoney && onDeleteExpense && exp.status !== 'PAID_IN_PAYROLL' && (
                    <button
                      type="button"
                      onClick={() => onDeleteExpense(exp.id)}
                      className="h-6 px-2.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-semibold cursor-pointer"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: ADVANCES & RECOVERIES (HR & SUPER_ADMIN ONLY WRITE) */}
      {subTab === 'ADVANCES' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3 rounded-[18px] border border-[#ececec]">
            <span className="text-xs text-[#777b86]">
              {canManagePayrollMoney
                ? 'Active monthly EMIs automatically deduct from Net Salary.'
                : 'Read-only view (Advances restricted to HR / Super Admin).'}
            </span>
            {canManagePayrollMoney && employees.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setAdvEmpId(employees[0]?.id || '');
                  setAdvMonth(selectedMonth);
                  setShowAdvanceModal(true);
                }}
                className="h-8 px-3.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Plus size={13} />
                <span>Add Advance</span>
              </button>
            )}
          </div>

          <div className="hidden sm:block bg-white rounded-[20px] border border-[#ececec] overflow-hidden shadow-2xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f2f2f3] border-b border-[#dcdfe4] text-[11px] font-semibold uppercase tracking-wider text-[#17191c]">
                  <th className="py-2.5 px-3.5">Employee &amp; Date</th>
                  <th className="py-2.5 px-3">Reason &amp; EMI</th>
                  <th className="py-2.5 px-3">Balance &amp; Status</th>
                  <th className="py-2.5 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ececec]">
                {advances.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[#777b86]">
                      No salary advances tracked.
                    </td>
                  </tr>
                ) : (
                  advances.map(adv => {
                    const remaining = Math.max(0, adv.amount - adv.recoveredAmount);
                    return (
                      <tr key={adv.id} className="hover:bg-[#fafafb]">
                        <td className="py-2.5 px-3.5">
                          <div className="font-semibold text-[#17191c]">{adv.employeeName}</div>
                          <div className="text-[10.5px] font-mono text-[#777b86]">
                            {formatDateDDMMYYYY(adv.advanceDate)} • {adv.employeeId}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="text-[#17191c]">{adv.reason}</div>
                          <div className="text-[10.5px] font-mono text-[#8a6521]">
                            EMI: ₹{adv.monthlyDeduction.toLocaleString('en-IN')}/mo
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          <div className="font-bold text-[#17191c]">
                            Bal ₹{remaining.toLocaleString('en-IN')} / ₹{adv.amount.toLocaleString('en-IN')}
                          </div>
                          <span className={`text-[10px] font-bold ${adv.status === 'ACTIVE' ? 'text-amber-700' : 'text-emerald-700'}`}>
                            {adv.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5 text-right">
                          {canManagePayrollMoney ? (
                            <div className="inline-flex items-center gap-1">
                              {adv.status === 'ACTIVE' && onSaveAdvance && (
                                <button
                                  type="button"
                                  onClick={() => onSaveAdvance({ ...adv, status: 'CLOSED' })}
                                  className="h-7 px-2.5 rounded-full bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] text-[10.5px] font-semibold cursor-pointer"
                                >
                                  Close
                                </button>
                              )}
                              {onDeleteAdvance && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteAdvance(adv.id)}
                                  className="h-7 w-7 rounded-full bg-rose-50 text-rose-700 border border-rose-200 inline-flex items-center justify-center cursor-pointer"
                                  title="Delete"
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-[10px] text-[#979799]">View Only</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="sm:hidden space-y-2">
            {advances.map(adv => {
              const remaining = Math.max(0, adv.amount - adv.recoveredAmount);
              return (
                <div key={adv.id} className="p-3 bg-[#fafafb] rounded-[16px] border border-[#ececec] space-y-1 text-xs">
                  <div className="flex justify-between font-bold text-[#17191c]">
                    <span>{adv.employeeName}</span>
                    <span className="font-mono">Bal ₹{remaining}</span>
                  </div>
                  <div className="text-[11px] text-[#777b86]">
                    {adv.reason} • EMI ₹{adv.monthlyDeduction}/m ({adv.status})
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* DETAIL INSPECT MODAL */}
      {inspectingSummary && (
        <div className="fixed inset-0 z-50 bg-[#17191c]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-[24px] max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-[#ececec] overflow-hidden">
            <div className="p-4 border-b border-[#ececec] flex items-center justify-between bg-[#fafafb]">
              <div>
                <span className="text-[10.5px] font-mono font-bold uppercase text-[#8a6521]">
                  {inspectingSummary.month} Statement • {inspectingSummary.employee.id} • {inspectingSummary.payType === 'FIXED_MONTHLY' ? 'Fixed/26d' : 'Daily+OT'}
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
                  <span>Salary Slip PDF</span>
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
                  <span className="text-[#8a6521] block text-[10px] font-mono uppercase">Payable / OT</span>
                  <strong className="font-mono text-sm">
                    {inspectingSummary.payableDays}d / {inspectingSummary.totalOtHours}h
                  </strong>
                </div>
                <div>
                  <span className="text-[#8a6521] block text-[10px] font-mono uppercase">Gross Wages</span>
                  <strong className="font-mono text-sm">₹{inspectingSummary.totalGrossPayable.toLocaleString('en-IN')}</strong>
                </div>
                <div>
                  <span className="text-[#8a6521] block text-[10px] font-mono uppercase">Deductions / Exp</span>
                  <strong className="font-mono text-sm">
                    -₹{inspectingSummary.totalDeductions} / +₹{inspectingSummary.reimbursementsTotal}
                  </strong>
                </div>
                <div>
                  <span className="text-[#8a6521] block text-[10px] font-mono uppercase">Net Payable</span>
                  <strong className="font-mono text-sm text-[#8a6521]">₹{inspectingSummary.netPayable.toLocaleString('en-IN')}</strong>
                </div>
              </div>

              <div className="text-[11px] font-mono text-[#777b86] px-1">
                In Words: <strong className="text-[#17191c]">{numberToWordsINR(inspectingSummary.netPayable)}</strong>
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
                        <td className="py-1.5 px-3 font-semibold">{row.dayTag || row.status}</td>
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

      {/* EDIT WAGE RATE MODAL */}
      {editingRateEmp && (
        <div className="fixed inset-0 z-50 bg-[#17191c]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[24px] max-w-sm w-full p-4 space-y-3 shadow-2xl border border-[#ececec]">
            <h3 className="text-base font-serif text-[#17191c]">Update Rate: {editingRateEmp.name}</h3>
            <div>
              <label className="text-xs font-semibold text-[#17191c] block mb-1">
                {editingRateEmp.payType === 'FIXED_MONTHLY'
                  ? `Monthly Fixed Salary (₹ / ${policy.fixedSalaryDivisorDays} days)`
                  : `Daily Rate (₹ / ${policy.standardDutyHours}h day)`}
              </label>
              <input
                type="number"
                value={newDailyRate}
                onChange={e => setNewDailyRate(Math.max(100, Number(e.target.value)))}
                className="w-full p-2.5 rounded-[14px] border border-[#ececec] text-sm font-mono font-bold focus:outline-none focus:border-[#c09748]"
              />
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
                className="h-8 px-4 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer"
              >
                Save Rate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAYROLL POLICY MODAL */}
      {showPolicyModal && canManagePayrollMoney && (
        <div className="fixed inset-0 z-50 bg-[#17191c]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[24px] max-w-md w-full p-4 space-y-3 shadow-2xl border border-[#ececec] text-xs">
            <div className="flex items-center justify-between border-b border-[#ececec] pb-2">
              <h3 className="text-base font-serif text-[#17191c]">Company Payroll Rules</h3>
              <button
                type="button"
                onClick={() => setShowPolicyModal(false)}
                className="h-7 w-7 rounded-full bg-[#f2f2f3] flex items-center justify-center cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold mb-1">Duty Hours / Day</label>
                <input
                  type="number"
                  step="0.5"
                  value={policyDraft.standardDutyHours}
                  onChange={e => setPolicyDraft({ ...policyDraft, standardDutyHours: Number(e.target.value) || 9 })}
                  className="w-full p-2 rounded-[12px] border border-[#ececec] font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Fixed Divisor Days</label>
                <input
                  type="number"
                  value={policyDraft.fixedSalaryDivisorDays}
                  onChange={e => setPolicyDraft({ ...policyDraft, fixedSalaryDivisorDays: Number(e.target.value) || 26 })}
                  className="w-full p-2 rounded-[12px] border border-[#ececec] font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Sunday Worked Mult.</label>
                <select
                  value={policyDraft.sundayWorkedMultiplier}
                  onChange={e => setPolicyDraft({ ...policyDraft, sundayWorkedMultiplier: Number(e.target.value) })}
                  className="w-full p-2 rounded-[12px] border border-[#ececec]"
                >
                  <option value={1.0}>1.0x (1 Extra Day)</option>
                  <option value={1.5}>1.5x</option>
                  <option value={2.0}>2.0x (Double Day)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">PF Wage Cap (₹)</label>
                <input
                  type="number"
                  value={policyDraft.pfDefaultWageCap}
                  onChange={e => setPolicyDraft({ ...policyDraft, pfDefaultWageCap: Number(e.target.value) || 15000 })}
                  className="w-full p-2 rounded-[12px] border border-[#ececec] font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center justify-between p-2 rounded-[12px] bg-[#fafafb] border border-[#ececec] cursor-pointer">
                <span>Paid Leave (Unchecked = No-Work-No-Pay ₹0)</span>
                <input
                  type="checkbox"
                  checked={policyDraft.paidLeaves}
                  onChange={e => setPolicyDraft({ ...policyDraft, paidLeaves: e.target.checked })}
                  className="accent-[#c09748]"
                />
              </label>
              <label className="flex items-center justify-between p-2 rounded-[12px] bg-[#fafafb] border border-[#ececec] cursor-pointer">
                <span>Paid Unworked Holidays</span>
                <input
                  type="checkbox"
                  checked={policyDraft.paidHolidays}
                  onChange={e => setPolicyDraft({ ...policyDraft, paidHolidays: e.target.checked })}
                  className="accent-[#c09748]"
                />
              </label>
              <label className="flex items-center justify-between p-2 rounded-[12px] bg-[#fafafb] border border-[#ececec] cursor-pointer">
                <span>Paid Unworked Sundays (WO)</span>
                <input
                  type="checkbox"
                  checked={policyDraft.paidWeeklyOff}
                  onChange={e => setPolicyDraft({ ...policyDraft, paidWeeklyOff: e.target.checked })}
                  className="accent-[#c09748]"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#ececec]">
              <button
                type="button"
                onClick={() => setShowPolicyModal(false)}
                className="h-8 px-3.5 rounded-full bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onSavePolicy?.(policyDraft);
                  setShowPolicyModal(false);
                }}
                className="h-8 px-4 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] font-bold cursor-pointer"
              >
                Save Policy
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD EXPENSE MODAL (HR & SUPER_ADMIN) */}
      {showExpenseModal && canManagePayrollMoney && (
        <div className="fixed inset-0 z-50 bg-[#17191c]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleAddExpenseSubmit}
            className="bg-white rounded-[24px] max-w-md w-full p-4 space-y-3 shadow-2xl border border-[#ececec] text-xs"
          >
            <h3 className="text-base font-serif text-[#17191c]">Add Employee Expense Reimbursement</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Employee *</label>
                <select
                  value={expEmpId}
                  onChange={e => setExpEmpId(e.target.value)}
                  className="w-full p-2 rounded-[12px] border border-[#ececec]"
                >
                  {employees.map(emp => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.id})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Expense Date *</label>
                <PaintkingDatePicker value={expDate} onChange={setExpDate} placeholder="DD-MM-YYYY" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Salary Month *</label>
                <input
                  type="month"
                  value={expMonth}
                  onChange={e => setExpMonth(e.target.value)}
                  className="w-full p-2 rounded-[12px] border border-[#ececec] font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Category *</label>
                <select
                  value={expCategory}
                  onChange={e => setExpCategory(e.target.value as ExpenseCategory)}
                  className="w-full p-2 rounded-[12px] border border-[#ececec]"
                >
                  {EXPENSE_CATEGORIES.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={expAmount || ''}
                  onChange={e => setExpAmount(Number(e.target.value))}
                  placeholder="e.g. 1250"
                  className="w-full p-2 rounded-[12px] border border-[#ececec] font-mono font-bold"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Description / Visit Note *</label>
                <input
                  type="text"
                  required
                  value={expDesc}
                  onChange={e => setExpDesc(e.target.value)}
                  placeholder="e.g. Vasai factory travel & toll"
                  className="w-full p-2 rounded-[12px] border border-[#ececec]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#ececec]">
              <button
                type="button"
                onClick={() => setShowExpenseModal(false)}
                className="h-8 px-3.5 rounded-full bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-8 px-4 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] font-bold cursor-pointer"
              >
                Save Approved Claim
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADD ADVANCE MODAL (HR & SUPER_ADMIN) */}
      {showAdvanceModal && canManagePayrollMoney && (
        <div className="fixed inset-0 z-50 bg-[#17191c]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleAddAdvanceSubmit}
            className="bg-white rounded-[24px] max-w-md w-full p-4 space-y-3 shadow-2xl border border-[#ececec] text-xs"
          >
            <h3 className="text-base font-serif text-[#17191c]">Record Salary Advance</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Employee *</label>
                <select
                  value={advEmpId}
                  onChange={e => setAdvEmpId(e.target.value)}
                  className="w-full p-2 rounded-[12px] border border-[#ececec]"
                >
                  {employees.map(emp => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.id})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Advance Date *</label>
                <PaintkingDatePicker value={advDate} onChange={setAdvDate} placeholder="DD-MM-YYYY" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Start Recovery Month</label>
                <input
                  type="month"
                  value={advMonth}
                  onChange={e => setAdvMonth(e.target.value)}
                  className="w-full p-2 rounded-[12px] border border-[#ececec] font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Total Advance (₹) *</label>
                <input
                  type="number"
                  min="100"
                  required
                  value={advAmount}
                  onChange={e => setAdvAmount(Number(e.target.value))}
                  className="w-full p-2 rounded-[12px] border border-[#ececec] font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Monthly Cut (₹) *</label>
                <input
                  type="number"
                  min="100"
                  required
                  value={advMonthlyDeduction}
                  onChange={e => setAdvMonthlyDeduction(Number(e.target.value))}
                  className="w-full p-2 rounded-[12px] border border-[#ececec] font-mono font-bold"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Reason *</label>
                <input
                  type="text"
                  required
                  value={advReason}
                  onChange={e => setAdvReason(e.target.value)}
                  placeholder="e.g. Medical / Personal Advance"
                  className="w-full p-2 rounded-[12px] border border-[#ececec]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#ececec]">
              <button
                type="button"
                onClick={() => setShowAdvanceModal(false)}
                className="h-8 px-3.5 rounded-full bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-8 px-4 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] font-bold cursor-pointer"
              >
                Save Advance
              </button>
            </div>
          </form>
        </div>
      )}

      {/* FINALIZE & LOCK MONTH PAYROLL MODAL */}
      {showFinalizeModal && canManagePayrollMoney && (
        <div className="fixed inset-0 z-50 bg-[#17191c]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[24px] max-w-md w-full p-4 space-y-3 shadow-2xl border border-[#ececec] text-xs">
            <h3 className="text-base font-serif text-[#17191c]">
              Finalize Month Payroll ({selectedMonth})
            </h3>
            <p className="text-[#777b86]">
              Locks all {allSummaries.length} staff salaries (Net ₹{totalNetPayout.toLocaleString('en-IN')}), marks approved {selectedMonth} expenses as paid in payroll, and updates active advance EMI balances.
            </p>
            <div>
              <label className="block font-semibold mb-1">UTR / Bank Batch Ref (Optional — marks PAID)</label>
              <input
                type="text"
                value={paymentRefInput}
                onChange={e => setPaymentRefInput(e.target.value)}
                placeholder="e.g. NEFT-HDFC-202612"
                className="w-full p-2.5 rounded-[12px] border border-[#ececec] font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#ececec]">
              <button
                type="button"
                onClick={() => setShowFinalizeModal(false)}
                className="h-8 px-3.5 rounded-full bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isFinalizing}
                onClick={() => void handleFinalizePayroll()}
                className="h-8 px-4 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold cursor-pointer disabled:opacity-60"
              >
                {isFinalizing ? 'Saving...' : 'Confirm Finalize'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
