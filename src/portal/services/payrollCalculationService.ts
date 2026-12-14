import {
  Employee,
  EmployeePayType,
  EmployeePfMode,
  AttendanceRecord,
  EmployeeMonthlyPayrollSummary,
  DailyAttendanceSummary,
  PayrollPolicy,
  PlantHoliday,
  HrExpenseClaim,
  HrAdvanceRecord,
} from '../types/hrAttendanceTypes';
import { getLocalIsoDate } from '../types/portalTypes';
import {
  calculateShiftDurationMinutes,
  calculateAttendanceMinutes,
} from './musterRollExportService';

export const STANDARD_WORK_HOURS_PER_DAY = 9.0;
export const DEFAULT_DAILY_RATE = 750; // INR per day default

export const DEFAULT_PAYROLL_POLICY: PayrollPolicy = {
  standardDutyHours: 9.0,
  fixedSalaryDivisorDays: 26,
  paidLeaves: false,
  paidHolidays: false,
  paidWeeklyOff: false,
  sundayWorkedMultiplier: 1.0,
  defaultOtMultiplier: 1.0,
  minOtMinutesThreshold: 0,
  pfDefaultRatePct: 12,
  pfDefaultWageCap: 15000,
  esicRatePct: 0.75,
  esicGrossCap: 21000,
};

/** Reads saved factory shift duty duration (hours) set in Attendance Register (`pk_factory_shift_timing`). */
export function resolveDutyHoursFromShiftTiming(fallbackHours = 9.0): number {
  try {
    const saved = localStorage.getItem('pk_factory_shift_timing');
    if (saved) {
      const parsed = JSON.parse(saved) as { startTime?: string; endTime?: string };
      if (parsed?.startTime && parsed?.endTime) {
        const mins = calculateShiftDurationMinutes(parsed.startTime, parsed.endTime);
        if (mins > 0) return Number((mins / 60).toFixed(2));
      }
    }
  } catch {
    // ignore storage errors
  }
  return fallbackHours;
}

export interface CalculatePayrollOptions {
  policy?: Partial<PayrollPolicy>;
  holidays?: PlantHoliday[];
  expenses?: HrExpenseClaim[];
  advances?: HrAdvanceRecord[];
  attendanceBonus?: number;
  penaltyDeduction?: number;
}

/**
 * Calculates authoritative month-end salary, OT hours, statutory deductions (PF/ESIC/PT),
 * active advance recovery, and approved tax/PF-free company reimbursements for an employee.
 *
 * Core PaintKing rules:
 *  - FIXED_MONTHLY: DayRate = MonthlySalary / 26. Working 26 days = 100%; 27 days = 27 * DayRate. OT disabled.
 *  - DAILY: DayRate = dailyRate. OT allowed when isOtEligible !== false beyond dutyHours.
 *  - Leave (ON_LEAVE), unworked Sundays & unworked Plant Holidays = Rs 0 (No-Work-No-Pay unless policy overrides).
 *  - Working (valid IN) on Sunday / Holiday earns full DayRate * sundayWorkedMultiplier (+ OT if eligible).
 *  - Approved Reimbursements add directly to Net Payable outside PF/ESIC wage base.
 */
export function calculateEmployeeMonthlyPayroll(
  employee: Employee,
  monthStr: string, // '2026-12'
  attendanceRecords: AttendanceRecord[],
  options: CalculatePayrollOptions = {}
): EmployeeMonthlyPayrollSummary {
  const policy: PayrollPolicy = {
    ...DEFAULT_PAYROLL_POLICY,
    ...options.policy,
  };

  const [yearStr, monthNumStr] = monthStr.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthNumStr, 10);
  const totalDaysInMonth = new Date(year, month, 0).getDate();

  const payType: EmployeePayType =
    employee.payType === 'FIXED_MONTHLY' ? 'FIXED_MONTHLY' : 'DAILY';
  const divisor = Math.max(1, policy.fixedSalaryDivisorDays || 26);
  const monthlySalaryBase =
    employee.monthlySalary && employee.monthlySalary > 0
      ? employee.monthlySalary
      : Math.round((employee.dailyRate || DEFAULT_DAILY_RATE) * divisor);

  const dailyRate =
    payType === 'FIXED_MONTHLY'
      ? monthlySalaryBase / divisor
      : employee.dailyRate && employee.dailyRate > 0
        ? employee.dailyRate
        : employee.monthlySalary && employee.monthlySalary > 0
          ? employee.monthlySalary / divisor
          : DEFAULT_DAILY_RATE;

  const dutyHoursPerDay = Math.max(1, policy.standardDutyHours || resolveDutyHoursFromShiftTiming(9.0));
  const isOtEligible = payType === 'FIXED_MONTHLY' ? false : employee.isOtEligible !== false;
  const otMultiplier = employee.otMultiplier ?? policy.defaultOtMultiplier ?? 1.0;
  const hourlyOtRate = isOtEligible
    ? employee.otHourlyRate && employee.otHourlyRate > 0
      ? employee.otHourlyRate
      : (dailyRate / dutyHoursPerDay) * otMultiplier
    : 0;

  const holidayDateSet = new Set(
    (options.holidays || []).map(h => h.date).filter(Boolean)
  );

  let presentDays = 0;
  let halfDays = 0;
  let lateDays = 0;
  let absentDays = 0;
  let leaveDays = 0;
  let sundayWorkedDays = 0;
  let holidayWorkedDays = 0;
  let payableDays = 0;
  let totalWorkHours = 0;
  let totalOtHours = 0;
  let baseSalaryEarned = 0;
  let otEarnings = 0;

  const dailyBreakdown: DailyAttendanceSummary[] = [];
  const todayIso = getLocalIsoDate();

  for (let day = 1; day <= totalDaysInMonth; day++) {
    const dayStr = day < 10 ? `0${day}` : `${day}`;
    const dateStr = `${monthStr}-${dayStr}`;
    const dateObj = new Date(year, month - 1, day);
    const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
    const isSunday = dateObj.getDay() === 0;
    const isHoliday = holidayDateSet.has(dateStr);

    const record = (attendanceRecords || []).find(
      r => r && r.employeeId === employee.id && r.date === dateStr
    );

    let status = record?.status;
    const inTime = record?.inTime;
    const outTime = record?.outTime;

    const isMissingOutClosedDay = Boolean(record && inTime && !outTime && dateStr < todayIso);
    if (isMissingOutClosedDay && status !== 'ON_LEAVE') {
      status = 'HALF_DAY';
    }

    const workMinutes = calculateAttendanceMinutes(record);
    const workHours = Math.round((workMinutes / 60) * 100) / 100;
    let otHours = 0;
    let earnedAmount = 0;
    let dayTag: DailyAttendanceSummary['dayTag'] = 'ABSENT';
    let payableWeight = 0;

    if (record && status === 'HALF_DAY') {
      halfDays++;
      payableWeight = 0.5;
      payableDays += 0.5;
      if (isSunday) sundayWorkedDays += 0.5;
      if (isHoliday) holidayWorkedDays += 0.5;
      dayTag = 'HALF_DAY';
      earnedAmount = dailyRate * 0.5;
      baseSalaryEarned += earnedAmount;
      totalWorkHours += workHours || dutyHoursPerDay * 0.5;
    } else if (record && (status === 'PRESENT' || status === 'LATE' || Boolean(inTime)) && status !== 'ON_LEAVE' && status !== 'ABSENT') {
      if (status === 'LATE') lateDays++;
      presentDays++;
      const dayMult = isSunday || isHoliday ? (policy.sundayWorkedMultiplier || 1.0) : 1.0;
      payableWeight = dayMult;
      payableDays += dayMult;
      if (isSunday) sundayWorkedDays += 1;
      if (isHoliday) holidayWorkedDays += 1;
      dayTag = isHoliday ? 'HOLIDAY_WORKED' : isSunday ? 'SUNDAY_WORKED' : 'WORKED';

      const dutyMins = dutyHoursPerDay * 60;
      const rawOtMins = workMinutes > dutyMins ? workMinutes - dutyMins : 0;
      if (isOtEligible && rawOtMins >= (policy.minOtMinutesThreshold || 0) && rawOtMins > 0) {
        otHours = Math.round((rawOtMins / 60) * 100) / 100;
      }

      const dayBasePay = dailyRate * dayMult;
      const dayOtPay = otHours * hourlyOtRate;
      earnedAmount = dayBasePay + dayOtPay;
      baseSalaryEarned += dayBasePay;
      otEarnings += dayOtPay;
      totalWorkHours += workHours || dutyHoursPerDay;
      totalOtHours += otHours;
      status = status || 'PRESENT';
    } else if (record && status === 'ON_LEAVE') {
      leaveDays++;
      const allowPaidLeave = policy.paidLeaves;
      if (allowPaidLeave) {
        payableWeight = 1;
        payableDays += 1;
        earnedAmount = dailyRate;
        baseSalaryEarned += dailyRate;
      } else {
        payableWeight = 0;
        earnedAmount = 0;
      }
      dayTag = 'UNPAID_LEAVE';
    } else if (isHoliday) {
      const allowPaidHoliday = employee.paidHolidays ?? policy.paidHolidays;
      status = 'ON_LEAVE';
      dayTag = 'HOLIDAY';
      if (allowPaidHoliday) {
        payableWeight = 1;
        payableDays += 1;
        earnedAmount = dailyRate;
        baseSalaryEarned += dailyRate;
      }
    } else if (isSunday) {
      const allowPaidWo = employee.paidWeeklyOff ?? policy.paidWeeklyOff;
      status = 'ON_LEAVE';
      dayTag = 'WEEKLY_OFF';
      if (allowPaidWo) {
        payableWeight = 1;
        payableDays += 1;
        earnedAmount = dailyRate;
        baseSalaryEarned += dailyRate;
      }
    } else {
      status = 'ABSENT';
      dayTag = 'ABSENT';
      absentDays++;
      earnedAmount = 0;
    }

    dailyBreakdown.push({
      date: dateStr,
      dayName,
      inTime,
      outTime,
      status: status || 'ABSENT',
      dayTag,
      payableWeight,
      workHours: Math.round(workHours * 10) / 10,
      otHours: Math.round(otHours * 100) / 100,
      earnedAmount: Math.round(earnedAmount),
    });
  }

  const roundedBase = Math.round(baseSalaryEarned);
  const roundedOt = Math.round(otEarnings);
  const attendanceBonus = Math.round(options.attendanceBonus || 0);
  const totalGrossPayable = roundedBase + roundedOt + attendanceBonus;

  // Statutory Deductions (calculated purely on Wage Gross, NEVER on expense reimbursements)
  let pfDeduction = 0;
  let employerPfShare = 0;
  if (employee.pfEnabled) {
    const pfMode: EmployeePfMode = employee.pfMode || 'EPFO_CAP_15K';
    const pfRate = (employee.pfRatePct ?? policy.pfDefaultRatePct ?? 12) / 100;
    const pfCap = employee.pfWageCap ?? policy.pfDefaultWageCap ?? 15000;
    if (pfMode === 'CUSTOM_FIXED' && employee.pfFixedAmount && employee.pfFixedAmount > 0) {
      pfDeduction = Math.round(employee.pfFixedAmount);
      employerPfShare = pfDeduction;
    } else if (pfMode === 'UNCAPPED_12_PCT') {
      pfDeduction = Math.round(roundedBase * pfRate);
      employerPfShare = pfDeduction;
    } else {
      const pfEligibleWage = Math.min(roundedBase, pfCap);
      pfDeduction = Math.round(pfEligibleWage * pfRate);
      employerPfShare = pfDeduction;
    }
  }

  let esicDeduction = 0;
  if (employee.esicEnabled && totalGrossPayable > 0 && totalGrossPayable <= policy.esicGrossCap) {
    esicDeduction = Math.ceil(totalGrossPayable * ((policy.esicRatePct || 0.75) / 100));
  }

  const ptDeduction = totalGrossPayable > 0 ? Math.round(employee.ptAmount || 0) : 0;

  // Active Advance EMI recovery capped at remaining outstanding balance & payable net
  let advanceDeduction = 0;
  const activeAdvances = (options.advances || []).filter(
    adv =>
      adv &&
      adv.employeeId === employee.id &&
      adv.status === 'ACTIVE' &&
      (!adv.payrollMonth || adv.payrollMonth <= monthStr)
  );
  for (const adv of activeAdvances) {
    const remaining = Math.max(0, (adv.amount || 0) - (adv.recoveredAmount || 0));
    if (remaining > 0) {
      advanceDeduction += Math.min(remaining, adv.monthlyDeduction || remaining);
    }
  }
  advanceDeduction = Math.round(advanceDeduction);

  const penaltyDeduction = Math.round(options.penaltyDeduction || 0);
  const totalDeductions = pfDeduction + esicDeduction + ptDeduction + advanceDeduction + penaltyDeduction;

  // Approved reimbursements (e.g. Vasai factory travel) added cleanly outside PF/ESIC
  const reimbursementItems = (options.expenses || [])
    .filter(
      exp =>
        exp &&
        exp.employeeId === employee.id &&
        exp.payrollMonth === monthStr &&
        (exp.status === 'APPROVED' || exp.status === 'PAID_IN_PAYROLL')
    )
    .map(exp => ({
      id: exp.id,
      category: exp.category,
      description: exp.description,
      amount: Math.round(exp.amount || 0),
      expenseDate: exp.expenseDate,
    }));

  const reimbursementsTotal = reimbursementItems.reduce((sum, item) => sum + item.amount, 0);
  const netPayable = Math.max(0, totalGrossPayable - totalDeductions + reimbursementsTotal);

  return {
    employee,
    month: monthStr,
    payType,
    totalDaysInMonth,
    presentDays,
    halfDays,
    lateDays,
    absentDays,
    leaveDays,
    sundayWorkedDays: Math.round(sundayWorkedDays * 10) / 10,
    holidayWorkedDays: Math.round(holidayWorkedDays * 10) / 10,
    payableDays: Math.round(payableDays * 10) / 10,
    dutyHoursPerDay,
    hourlyOtRate: Math.round(hourlyOtRate * 100) / 100,
    totalWorkHours: Math.round(totalWorkHours * 10) / 10,
    totalOtHours: Math.round(totalOtHours * 100) / 100,
    dailyRate: Math.round(dailyRate * 100) / 100,
    monthlySalaryBase,
    baseSalaryEarned: roundedBase,
    otEarnings: roundedOt,
    attendanceBonus,
    totalGrossPayable,
    pfDeduction,
    employerPfShare,
    esicDeduction,
    ptDeduction,
    advanceDeduction,
    penaltyDeduction,
    totalDeductions,
    reimbursementsTotal,
    reimbursementItems,
    netPayable,
    dailyBreakdown,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerCsvDownload(fileName: string, lines: string[]) {
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exports complete monthly breakdown to CSV for a single employee
 */
export function exportEmployeeMonthlyPayrollCSV(summary: EmployeeMonthlyPayrollSummary) {
  const {
    employee,
    month,
    payType,
    dailyBreakdown,
    totalGrossPayable,
    totalOtHours,
    baseSalaryEarned,
    otEarnings,
    payableDays,
    presentDays,
    absentDays,
    pfDeduction,
    esicDeduction,
    ptDeduction,
    advanceDeduction,
    reimbursementsTotal,
    netPayable,
  } = summary;

  const lines: string[] = [
    'PAINTKING - MONTHLY PAYROLL & ATTENDANCE STATEMENT',
    `Employee ID,${escapeCsvCell(employee.id)},Employee Name,${escapeCsvCell(employee.name)}`,
    `Department,${escapeCsvCell(employee.department)},Designation,${escapeCsvCell(employee.designation)}`,
    `Pay Type,${payType === 'FIXED_MONTHLY' ? 'Fixed Monthly (26-Day)' : 'Daily + OT'},Day Rate (INR),Rs ${summary.dailyRate}`,
    `Month,${month},Payable Days,${payableDays},Present,${presentDays},Absent,${absentDays},OT Hours,${totalOtHours}`,
    `Base Salary,Rs ${baseSalaryEarned},OT Earnings,Rs ${otEarnings},Gross Wages,Rs ${totalGrossPayable}`,
    `PF Cut,Rs ${pfDeduction},ESIC,Rs ${esicDeduction},PT,Rs ${ptDeduction},Advance Cut,Rs ${advanceDeduction}`,
    `Approved Expenses (+),Rs ${reimbursementsTotal},NET PAYABLE,Rs ${netPayable}`,
    '',
    'Date,Day,Tag,Status,In-Time,Out-Time,Work Hours,OT Hours,Day Earnings (INR)',
    ...dailyBreakdown.map(d =>
      [
        d.date,
        d.dayName,
        d.dayTag || '',
        d.status,
        d.inTime || '--',
        d.outTime || '--',
        d.workHours,
        d.otHours,
        d.earnedAmount,
      ]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];

  triggerCsvDownload(`PaintKing_Payroll_${employee.id}_${month}.csv`, lines);
}

/**
 * Exports Bank / NEFT Payout CSV across all filtered employees for the month
 */
export function exportBankPayoutCSV(summaries: EmployeeMonthlyPayrollSummary[], month: string) {
  const headers = [
    'Emp ID',
    'Employee Name',
    'Plant',
    'Pay Type',
    'Payable Days',
    'Gross Wages (INR)',
    'PF + ESIC + PT (INR)',
    'Advance Cut (INR)',
    'Expenses Added (INR)',
    'Net Payable (INR)',
    'Bank Name',
    'Account No',
    'IFSC',
    'UPI ID',
    'Narration',
  ];

  const rows = summaries.map(s =>
    [
      s.employee.id,
      s.employee.name,
      s.employee.plant || 'Haridwar',
      s.payType,
      s.payableDays,
      s.totalGrossPayable,
      s.pfDeduction + s.esicDeduction + s.ptDeduction,
      s.advanceDeduction,
      s.reimbursementsTotal,
      s.netPayable,
      s.employee.bankName || '-',
      s.employee.bankAccountNo ? `'${s.employee.bankAccountNo}` : '-',
      s.employee.bankIfsc || '-',
      s.employee.upiId || '-',
      `Salary ${month} ${s.employee.id}`,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  triggerCsvDownload(`PaintKing_Bank_Payout_${month}.csv`, [headers.map(escapeCsvCell).join(','), ...rows]);
}
