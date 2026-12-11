import { Employee, AttendanceRecord } from '../types/hrAttendanceTypes';
import { getLocalIsoDate } from '../types/portalTypes';

export interface ShiftTimingConfig {
  startTime: string; // HH:MM (e.g. "09:00")
  endTime: string;   // HH:MM (e.g. "18:00")
}

function parseTimeToMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const parts = timeStr.trim().split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

/** Calculates standard shift length in minutes from startTime to endTime (supports overnight end <= start). */
export function calculateShiftDurationMinutes(startTime: string, endTime: string): number {
  const startMins = parseTimeToMinutes(startTime);
  const endMins = parseTimeToMinutes(endTime);
  if (startMins === null || endMins === null) return 540; // fallback 9.0h
  let diff = endMins - startMins;
  if (diff <= 0) diff += 1440;
  return diff;
}

/** Computes worked minutes from stored totalWorkMinutes or IN/OUT timestamps. */
export function calculateAttendanceMinutes(rec?: AttendanceRecord): number {
  if (!rec) return 0;
  if (rec.totalWorkMinutes && rec.totalWorkMinutes > 0) return rec.totalWorkMinutes;
  const inMins = parseTimeToMinutes(rec.inTime);
  const outMins = parseTimeToMinutes(rec.outTime);
  if (inMins === null || outMins === null) return 0;
  let diff = outMins - inMins;
  if (diff < 0) diff += 1440;
  return Math.max(0, diff);
}

/** Computes OT minutes = max(0, workedMinutes - shiftDurationMinutes) when OT eligible. */
export function calculateOtMinutes(
  workedMinutes: number,
  shiftDurationMinutes: number,
  isOtEligible = true
): number {
  if (!isOtEligible || workedMinutes <= shiftDurationMinutes) return 0;
  return workedMinutes - shiftDurationMinutes;
}

export function formatPunchTimeShort(timeStr?: string): string {
  if (!timeStr) return '--';
  const parts = timeStr.trim().split(':');
  if (parts.length >= 2) {
    return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
  }
  return timeStr;
}

export function formatMinutesAsHours(minutes: number): string {
  return (minutes / 60).toFixed(2);
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generate monthly Muster Roll (Form 28 / Factory Attendance Sheet) in CSV format
 * with 4 rows per employee (Status, IN Time, OUT Time, OT Hrs) across 01..31 dates,
 * calculating daily and monthly OT from the configured factory shift timing.
 */
export function exportPlantMusterRollCSV(
  employees: Employee[],
  records: AttendanceRecord[],
  month: string, // e.g. "2026-12"
  employeeFilter?: string,
  shiftTiming: ShiftTimingConfig = { startTime: '09:00', endTime: '18:00' },
  deptFilter?: string
) {
  const [yearStr, monthStr] = month.split('-');
  const year = parseInt(yearStr, 10);
  const monthIdx = parseInt(monthStr, 10) - 1;
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

  const shiftDurationMinutes = calculateShiftDurationMinutes(
    shiftTiming.startTime,
    shiftTiming.endTime
  );

  // Apply search and optional department filters
  const targetEmployees = (employees || []).filter(e => {
    if (!e || !e.id) return false;
    const matchesSearch =
      !employeeFilter ||
      !employeeFilter.trim() ||
      e.name.toLowerCase().includes(employeeFilter.toLowerCase()) ||
      e.id.toLowerCase().includes(employeeFilter.toLowerCase());
    const matchesDept = !deptFilter || deptFilter === 'ALL' || e.department === deptFilter;
    return matchesSearch && matchesDept;
  });

  if (targetEmployees.length === 0) {
    alert('No matching employee found to export for the given search criteria.');
    return;
  }

  const dayCols = Array.from({ length: daysInMonth }, (_, i) => String(i + 1).padStart(2, '0'));
  const titleRow = [
    escapeCsvCell('PAINTKING MONTHLY MUSTER ROLL'),
    escapeCsvCell(`Month: ${month}`),
    escapeCsvCell(`Shift Timing: ${shiftTiming.startTime} - ${shiftTiming.endTime}`),
    escapeCsvCell(`Standard Duty: ${(shiftDurationMinutes / 60).toFixed(1)} hrs/day`),
  ].join(',');

  const header = [
    'Emp ID',
    'Name',
    'Department',
    'Designation',
    'Row Type',
    ...dayCols,
    'Total Present',
    'Half Days',
    'Total Absent',
    'Total Work Hrs',
    'Total OT Hrs',
  ];

  const todayIso = getLocalIsoDate();
  const rows: string[] = [];

  for (const emp of targetEmployees) {
    let presentCount = 0;
    let halfDayCount = 0;
    let absentCount = 0;
    let totalWorkMinutes = 0;
    let totalOtMinutes = 0;
    const isOtEligible = emp.isOtEligible !== false;

    const statusCells: string[] = [];
    const inCells: string[] = [];
    const outCells: string[] = [];
    const otCells: string[] = [];

    for (const day of dayCols) {
      const dateStr = `${month}-${day}`;
      const rec = (records || []).find(r => r.employeeId === emp.id && r.date === dateStr);

      if (!rec) {
        const curDate = new Date(`${dateStr}T12:00:00`);
        if (curDate.getDay() === 0) {
          statusCells.push('WO');
        } else {
          absentCount++;
          statusCells.push('A');
        }
        inCells.push('--');
        outCells.push('--');
        otCells.push('--');
        continue;
      }

      if (rec.status === 'ON_LEAVE') {
        statusCells.push('L');
        inCells.push('--');
        outCells.push('--');
        otCells.push('--');
        continue;
      }

      if (!rec.inTime) {
        const curDate = new Date(`${dateStr}T12:00:00`);
        if (curDate.getDay() === 0) {
          statusCells.push('WO');
        } else {
          absentCount++;
          statusCells.push('A');
        }
        inCells.push('--');
        outCells.push('--');
        otCells.push('--');
        continue;
      }

      const workedMinutes = calculateAttendanceMinutes(rec);
      const isMissingOutClosed = Boolean(rec.inTime && !rec.outTime && dateStr < todayIso);

      inCells.push(formatPunchTimeShort(rec.inTime));
      outCells.push(rec.outTime ? formatPunchTimeShort(rec.outTime) : isMissingOutClosed ? 'Missing' : '--');

      if (rec.status === 'HALF_DAY' || isMissingOutClosed) {
        halfDayCount++;
        const creditedMinutes = workedMinutes || Math.round(shiftDurationMinutes / 2);
        totalWorkMinutes += creditedMinutes;
        statusCells.push('HD');
        otCells.push('0.00');
        continue;
      }

      presentCount++;
      const effectiveWorkMinutes = workedMinutes || shiftDurationMinutes;
      const otMinutes = workedMinutes > 0
        ? calculateOtMinutes(workedMinutes, shiftDurationMinutes, isOtEligible)
        : 0;

      totalWorkMinutes += effectiveWorkMinutes;
      totalOtMinutes += otMinutes;

      statusCells.push(rec.status === 'LATE' ? 'P (Late)' : 'P');
      otCells.push(formatMinutesAsHours(otMinutes));
    }

    const baseIdentity = [
      escapeCsvCell(emp.id),
      escapeCsvCell(emp.name),
      escapeCsvCell(emp.department),
      escapeCsvCell(emp.designation),
    ];

    rows.push(
      [
        ...baseIdentity,
        'Status',
        ...statusCells.map(escapeCsvCell),
        presentCount,
        halfDayCount,
        absentCount,
        formatMinutesAsHours(totalWorkMinutes),
        formatMinutesAsHours(totalOtMinutes),
      ].join(',')
    );

    rows.push(
      [...baseIdentity, 'IN Time', ...inCells.map(escapeCsvCell), '', '', '', '', ''].join(',')
    );

    rows.push(
      [...baseIdentity, 'OUT Time', ...outCells.map(escapeCsvCell), '', '', '', '', ''].join(',')
    );

    rows.push(
      [
        ...baseIdentity,
        'OT (Hrs)',
        ...otCells.map(escapeCsvCell),
        '',
        '',
        '',
        '',
        formatMinutesAsHours(totalOtMinutes),
      ].join(',')
    );
  }

  const csvContent = '\uFEFF' + [titleRow, header.map(escapeCsvCell).join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);

  const fileSuffix =
    targetEmployees.length === 1
      ? `_${targetEmployees[0].name.replace(/\s+/g, '_')}_${targetEmployees[0].id}`
      : '';

  link.setAttribute('download', `PaintKing_Plant_Muster_Roll_${month}${fileSuffix}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
