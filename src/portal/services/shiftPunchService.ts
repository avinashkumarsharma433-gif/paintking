/**
 * PK-OS Industrial Shift & Punch Resolution Engine
 * Handles night shifts crossing midnight, minimum gap between IN/OUT,
 * prevention of double INs, max shift length limits, and fixed terminal modes.
 */

import { AttendanceRecord, Employee, LocationStamp, PunchEvidenceMetadata, TerminalConfig } from '../types/hrAttendanceTypes';
import { getLocalIsoDate } from '../types/portalTypes';

export interface ShiftResolutionResult {
  allowed: boolean;
  action: 'IN' | 'OUT' | 'REJECT';
  targetRecordId?: string;
  reason?: string;
  shiftDate: string; // The canonical operational date for this shift
  isLate?: boolean;
}

/**
 * Determine if shift is Night Shift (crosses midnight, e.g. 22:00 - 06:30)
 */
export function isNightShift(shiftName: string): boolean {
  return shiftName.toLowerCase().includes('night') || shiftName.includes('22:00');
}

/**
 * Given current timestamp and employee shift, resolve the canonical operational shift date.
 * For night shifts between 00:00 and 08:00 in the morning, the shift belongs to yesterday's date.
 */
export function getOperationalShiftDate(now: Date, shiftName: string): string {
  const hours = now.getHours();
  const dateCopy = new Date(now);

  if (isNightShift(shiftName) && hours < 8) {
    // Midnight to 8 AM belongs to yesterday's night shift
    dateCopy.setDate(dateCopy.getDate() - 1);
  }

  return getLocalIsoDate(dateCopy);
}

/** Parses YYYY-MM-DD + HH:MM(:SS) as local calendar time (never UTC midnight). */
function parseLocalPunchDate(isoDate: string, timeStr: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  const [inH, inM, inS] = timeStr.split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, inH || 0, inM || 0, inS || 0, 0);
}

/**
 * Resolve whether a punch is an IN or OUT or REJECT.
 */
export const MIN_PUNCH_WAIT_MINUTES = 15;

export function resolveShiftPunch(
  employee: Employee,
  existingRecords: AttendanceRecord[],
  config: Partial<TerminalConfig> = {},
  now: Date = new Date()
): ShiftResolutionResult {
  const nowMs = now.getTime();
  const shiftName = employee.shift || 'General (09:00 - 18:00)';
  const operationalDate = getOperationalShiftDate(now, shiftName);
  const minGapMinutes = Math.max(MIN_PUNCH_WAIT_MINUTES, config.minPunchGapMinutes ?? MIN_PUNCH_WAIT_MINUTES);
  const maxShiftHours = Math.max(20, config.maxShiftDurationHours ?? 20);
  const terminalMode = config.terminalMode || 'AUTO';

  // Find active or open attendance record for this operational shift date or recent open shift
  const safeRecords = Array.isArray(existingRecords)
    ? existingRecords.filter((r) => r && r.employeeId === employee.id)
    : [];

  // 1. Look for today's operational record
  let currentRecord = safeRecords.find((r) => r.date === operationalDate);

  // 2. If no record for operationalDate, look for any open record within maxShiftHours (e.g. night shift started yesterday)
  if (!currentRecord) {
    currentRecord = safeRecords.find((r) => {
      if (!r.inTime || r.outTime) return false;
      const inDate = parseLocalPunchDate(r.date, r.inTime);
      const elapsedHours = (nowMs - inDate.getTime()) / (1000 * 60 * 60);
      return elapsedHours <= maxShiftHours;
    });
  }

  // FIXED TERMINAL MODE: FIXED_IN
  if (terminalMode === 'FIXED_IN') {
    if (currentRecord && currentRecord.inTime) {
      return {
        allowed: false,
        action: 'REJECT',
        reason: `Double IN prevented: Punch IN already registered at ${currentRecord.inTime}`,
        shiftDate: operationalDate,
      };
    }
    return {
      allowed: true,
      action: 'IN',
      shiftDate: operationalDate,
      isLate: checkIfLate(now, shiftName),
    };
  }

  // FIXED TERMINAL MODE: FIXED_OUT
  if (terminalMode === 'FIXED_OUT') {
    if (!currentRecord || !currentRecord.inTime) {
      return {
        allowed: false,
        action: 'REJECT',
        reason: `Missing IN punch: Cannot punch OUT without prior IN registration`,
        shiftDate: operationalDate,
      };
    }
    if (currentRecord.outTime) {
      return {
        allowed: false,
        action: 'REJECT',
        reason: `Already punched OUT at ${currentRecord.outTime}`,
        shiftDate: currentRecord.date,
      };
    }
    return {
      allowed: true,
      action: 'OUT',
      targetRecordId: currentRecord.id,
      shiftDate: currentRecord.date,
    };
  }

  // AUTO RESOLUTION (Default)
  if (!currentRecord || !currentRecord.inTime) {
    // Brand new IN punch
    return {
      allowed: true,
      action: 'IN',
      shiftDate: operationalDate,
      isLate: checkIfLate(now, shiftName),
    };
  }

  // Record has IN, enforce strict minimum 15-min gap from last IN or last OUT punch
  if (currentRecord.inTime) {
    const inDate = parseLocalPunchDate(currentRecord.date, currentRecord.inTime);
    const elapsedMinutes = (nowMs - inDate.getTime()) / (1000 * 60);

    // Prevent immediate double trigger right after Punch IN
    if (!currentRecord.outTime && elapsedMinutes >= 0 && elapsedMinutes < minGapMinutes) {
      const waitRemaining = Math.ceil(minGapMinutes - elapsedMinutes);
      return {
        allowed: false,
        action: 'REJECT',
        reason: `Punched IN at ${currentRecord.inTime}. Wait ${waitRemaining}m before Punch OUT.`,
        shiftDate: currentRecord.date,
      };
    }

    // Once Punch OUT is already marked on this shift, require minimum 15-min wait before any repeat same-day punch
    if (currentRecord.outTime) {
      const outDate = parseLocalPunchDate(currentRecord.date, currentRecord.outTime);
      if (outDate.getTime() < inDate.getTime()) {
        outDate.setDate(outDate.getDate() + 1);
      }
      const minsSinceOut = (nowMs - outDate.getTime()) / (1000 * 60);
      if (minsSinceOut >= 0 && minsSinceOut < minGapMinutes) {
        const waitRemaining = Math.ceil(minGapMinutes - minsSinceOut);
        return {
          allowed: false,
          action: 'REJECT',
          reason: `Already punched OUT at ${currentRecord.outTime}. Wait ${waitRemaining}m before next punch.`,
          shiftDate: currentRecord.date,
        };
      }
    }

    if (elapsedMinutes > maxShiftHours * 60) {
      // Over max shift length (20h) - start a fresh IN rather than updating stale punch
      return {
        allowed: true,
        action: 'IN',
        shiftDate: operationalDate,
        reason: `Previous shift exceeded maximum duration (${maxShiftHours}h); starting fresh shift.`,
      };
    }

    // Rolling OUT Punch: Updates outTime with the latest appearance
    return {
      allowed: true,
      action: 'OUT',
      targetRecordId: currentRecord.id,
      shiftDate: currentRecord.date,
    };
  }

  return {
    allowed: true,
    action: 'IN',
    shiftDate: operationalDate,
    isLate: checkIfLate(now, shiftName),
  };
}

function checkIfLate(now: Date, shiftName: string): boolean {
  const timeStr = now.toLocaleTimeString('en-GB', { hour12: false });
  if (shiftName.includes('Morning')) {
    return timeStr > '06:15:00';
  } else if (shiftName.includes('Evening')) {
    return timeStr > '14:15:00';
  } else if (shiftName.includes('Night')) {
    return timeStr > '22:15:00';
  } else {
    // General
    return timeStr > '09:15:00';
  }
}
