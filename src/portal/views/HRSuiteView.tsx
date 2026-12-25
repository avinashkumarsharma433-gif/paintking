import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  ScanFace,
  Users,
  CalendarCheck,
  Calendar,
  FileText,
  Activity,
  DollarSign,
  Cloud,
  RefreshCw,
} from 'lucide-react';
import { usePortalStore } from '../context/PortalStoreContext';
import { canAccessModuleSubTab, isStaffWorkflowMode, isTerminalOnlyKioskUser } from '../utils/portalAuth';
import { HREmployeeDirectory } from '../modules/hr/HREmployeeDirectory';
import { HREnrollFaceModal } from '../modules/hr/HREnrollFaceModal';
import { HRAttendanceTerminal } from '../modules/hr/HRAttendanceTerminal';
import { HRAttendanceRegister } from '../modules/hr/HRAttendanceRegister';
import { RecognitionLab } from '../modules/hr/RecognitionLab';
import { HRPayrollView } from '../modules/hr/HRPayrollView';
import { HRShiftSettings } from '../modules/hr/HRShiftSettings';
import { HRLeaveView } from './HRLeaveView';
import {
  Employee,
  AttendanceRecord,
  LocationStamp,
  PunchEvidenceMetadata,
  PlantHoliday,
  PayrollPolicy,
  HrExpenseClaim,
  HrAdvanceRecord,
  HrPayrollRun,
  HrStaffProfileSummary,
  TemporaryAttendanceLink,
} from '../types/hrAttendanceTypes';
import { DEFAULT_PAYROLL_POLICY } from '../services/payrollCalculationService';
import { biometricVault, recordBiometricAudit } from '../services/secureBiometricStorage';
import { compressStaffAvatar, uploadDataUrlToCloudinary } from '../utils/imageCompression';
import {
  loadHrEmployeesFromSupabase,
  saveHrEmployeeToSupabase,
  deleteHrEmployeeFromSupabase,
  loadHrAttendanceFromSupabase,
  saveHrAttendanceToSupabase,
  loadHrSettingFromSupabase,
  saveHrSettingToSupabase,
  loadHrExpensesFromSupabase,
  saveHrExpenseToSupabase,
  deleteHrExpenseFromSupabase,
  loadHrAdvancesFromSupabase,
  saveHrAdvanceToSupabase,
  deleteHrAdvanceFromSupabase,
  loadHrPayrollRunsFromSupabase,
  saveHrPayrollRunToSupabase,
  loadTemporaryAttendanceLinksFromSupabase,
  saveTemporaryAttendanceLinksToSupabase,
  fetchPortalStaffRosterForHr,
  subscribeHrRealtime,
  uploadEmployeeAvatarToSupabase,
  HrSyncMode,
} from '../services/hrSupabaseService';
import { getLocalIsoDate } from '../types/portalTypes';

type HrTabKey = 'REGISTER' | 'DIRECTORY' | 'LEAVE' | 'PAYROLL' | 'SHIFTS' | 'TERMINAL' | 'LAB';

const DEFAULT_HOLIDAYS: PlantHoliday[] = [
  { id: 'HOL-1', name: 'Republic Day', date: '2026-01-26', isOptional: false },
  { id: 'HOL-2', name: 'Holi / Rangwali', date: '2026-03-04', isOptional: false },
  { id: 'HOL-3', name: 'Independence Day', date: '2026-08-15', isOptional: false },
  { id: 'HOL-4', name: 'Mahatma Gandhi Jayanti', date: '2026-10-02', isOptional: false },
  { id: 'HOL-5', name: 'Diwali / Deepawali (Plant Holiday)', date: '2026-11-08', isOptional: false },
  { id: 'HOL-6', name: 'Govardhan Puja & Tooling Recalibration', date: '2026-11-09', isOptional: false },
];

const plantMatches = (empPlant: string | undefined, activePlant: string): boolean => {
  if (!activePlant || activePlant === 'ALL') return true;
  if (!empPlant || empPlant === 'ALL') return true;
  const e = empPlant.trim().toLowerCase();
  const a = activePlant.trim().toLowerCase();
  return e === a || e.includes(a) || a.includes(e);
};

export const HRSuiteView: React.FC = () => {
  const { activeSubTab, setActiveSubTab, currentUser, activePlant, requestSuperAdminDelete } = usePortalStore();
  const isKioskOnlySession = isTerminalOnlyKioskUser(currentUser);
  const canManageHrAdmin = ['SUPER_ADMIN', 'DIRECTOR', 'PLANT_HEAD', 'HR'].includes(currentUser.role);
  const canManagePayrollMoney = ['SUPER_ADMIN', 'HR'].includes(currentUser.role);

  const isHrTabAllowed = useCallback(
    (tab: string) => canAccessModuleSubTab(currentUser, 'hr_leave', tab),
    [currentUser]
  );

  const resolveDefaultTab = useCallback((): HrTabKey => {
    try {
      const sp = new URLSearchParams(window.location.search);
      if ((sp.get('kiosk') === '1' || sp.get('autostart') === '1') && isHrTabAllowed('TERMINAL')) {
        return 'TERMINAL';
      }
    } catch {
      // ignore
    }
    const candidates: HrTabKey[] = canManageHrAdmin
      ? ['REGISTER', 'DIRECTORY', 'LEAVE', 'PAYROLL', 'SHIFTS', 'TERMINAL', 'LAB']
      : ['TERMINAL', 'LEAVE', 'REGISTER'];
    if (activeSubTab) {
      const normalized = (activeSubTab === 'ROSTER' ? 'REGISTER' : activeSubTab === 'LEAVE_APP' ? 'LEAVE' : activeSubTab) as HrTabKey;
      if (isHrTabAllowed(normalized)) return normalized;
    }
    return candidates.find(t => isHrTabAllowed(t)) || 'LEAVE';
  }, [activeSubTab, canManageHrAdmin, isHrTabAllowed]);

  const [activeTab, setActiveTab] = useState<HrTabKey>(resolveDefaultTab);
  const [syncMode, setSyncMode] = useState<HrSyncMode>('LOCAL');
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [needsSqlHint, setNeedsSqlHint] = useState<boolean>(false);
  const [saveSyncError, setSaveSyncError] = useState<string | null>(null);
  const [portalStaff, setPortalStaff] = useState<HrStaffProfileSummary[]>([]);

  const [plantHolidays, setPlantHolidays] = useState<PlantHoliday[]>(() => {
    try {
      const saved = localStorage.getItem('pk_plant_holidays');
      return saved ? JSON.parse(saved) : DEFAULT_HOLIDAYS;
    } catch {
      return DEFAULT_HOLIDAYS;
    }
  });

  const [payrollPolicy, setPayrollPolicy] = useState<PayrollPolicy>(() => {
    try {
      const saved = localStorage.getItem('pk_payroll_policy');
      return saved ? { ...DEFAULT_PAYROLL_POLICY, ...JSON.parse(saved) } : DEFAULT_PAYROLL_POLICY;
    } catch {
      return DEFAULT_PAYROLL_POLICY;
    }
  });

  const [expenses, setExpenses] = useState<HrExpenseClaim[]>([]);
  const [advances, setAdvances] = useState<HrAdvanceRecord[]>([]);
  const [payrollRuns, setPayrollRuns] = useState<HrPayrollRun[]>([]);
  const [temporaryLinks, setTemporaryLinks] = useState<TemporaryAttendanceLink[]>([]);

  const [employees, setEmployees] = useState<Employee[]>(() => {
    try {
      const saved = localStorage.getItem('pk_hr_employees');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((e): e is Employee => Boolean(e && e.id && e.name));
        }
      }
    } catch {
      // ignore
    }
    return [];
  });
  const employeesRef = useRef<Employee[]>(employees);
  employeesRef.current = employees;

  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>(() => {
    try {
      const saved = localStorage.getItem('pk_hr_attendance_records');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((r): r is AttendanceRecord => Boolean(r && r.id && r.employeeId));
        }
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [enrollingEmployee, setEnrollingEmployee] = useState<Employee | null>(null);

  const needsDescriptors = activeTab === 'TERMINAL' || activeTab === 'LAB' || Boolean(enrollingEmployee);

  const hydrateFromSupabase = useCallback(async () => {
    setIsSyncing(true);
    try {
      const [empRes, attRes, holidays, policyRes, expList, advList, runList, linkList, staff] = await Promise.all([
        loadHrEmployeesFromSupabase({ includeDescriptors: needsDescriptors }),
        loadHrAttendanceFromSupabase(),
        loadHrSettingFromSupabase<PlantHoliday[]>('pk_plant_holidays', 'pk_plant_holidays', DEFAULT_HOLIDAYS),
        loadHrSettingFromSupabase<PayrollPolicy>('pk_payroll_policy', 'pk_payroll_policy', DEFAULT_PAYROLL_POLICY),
        loadHrExpensesFromSupabase(),
        loadHrAdvancesFromSupabase(),
        loadHrPayrollRunsFromSupabase(),
        loadTemporaryAttendanceLinksFromSupabase(),
        canManageHrAdmin ? fetchPortalStaffRosterForHr(activePlant) : Promise.resolve([]),
      ]);
      employeesRef.current = empRes.employees;
      setEmployees(empRes.employees);
      setAttendanceRecords(attRes.records);
      setPlantHolidays(holidays);
      setPayrollPolicy({ ...DEFAULT_PAYROLL_POLICY, ...(policyRes || {}) });
      setExpenses(expList);
      setAdvances(advList);
      setPayrollRuns(runList);
      setTemporaryLinks(linkList);
      if (canManageHrAdmin) setPortalStaff(staff);
      setSyncMode(empRes.mode);
      setNeedsSqlHint(empRes.needsSqlMigration || attRes.needsSqlMigration);
    } finally {
      setIsSyncing(false);
    }
  }, [activePlant, canManageHrAdmin, needsDescriptors]);

  useEffect(() => {
    void hydrateFromSupabase();
  }, [hydrateFromSupabase]);

  useEffect(() => {
    const unsubscribe = subscribeHrRealtime({
      onEmployeeChange: () => {
        void loadHrEmployeesFromSupabase({ includeDescriptors: needsDescriptors, forceRefresh: true }).then(res => {
          employeesRef.current = res.employees;
          setEmployees(res.employees);
          setSyncMode(res.mode);
          setNeedsSqlHint(res.needsSqlMigration);
        });
      },
      onAttendanceChange: () => {
        void loadHrAttendanceFromSupabase({ forceRefresh: true }).then(res => {
          setAttendanceRecords(res.records);
        });
      },
      onSettingsChange: (key, data) => {
        if (key === 'pk_plant_holidays' && Array.isArray(data)) {
          setPlantHolidays(data as PlantHoliday[]);
          localStorage.setItem('pk_plant_holidays', JSON.stringify(data));
        } else if (key === 'pk_payroll_policy' && data && typeof data === 'object') {
          const next = { ...DEFAULT_PAYROLL_POLICY, ...(data as Partial<PayrollPolicy>) };
          setPayrollPolicy(next);
          localStorage.setItem('pk_payroll_policy', JSON.stringify(next));
        } else if (key === 'pk_hr_attendance_links' && Array.isArray(data)) {
          setTemporaryLinks(data as TemporaryAttendanceLink[]);
          localStorage.setItem('pk_hr_attendance_links', JSON.stringify(data));
        }
      },
      onExpensesChange: () => {
        void loadHrExpensesFromSupabase().then(setExpenses);
      },
      onAdvancesChange: () => {
        void loadHrAdvancesFromSupabase().then(setAdvances);
      },
      onPayrollRunsChange: () => {
        void loadHrPayrollRunsFromSupabase().then(setPayrollRuns);
      },
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!activeSubTab) return;
    const normalized = (
      activeSubTab === 'ROSTER' ? 'REGISTER' : activeSubTab === 'LEAVE_APP' ? 'LEAVE' : activeSubTab
    ) as HrTabKey;
    if (isHrTabAllowed(normalized)) {
      setActiveTab(normalized);
    } else {
      setActiveTab(resolveDefaultTab());
    }
  }, [activeSubTab, isHrTabAllowed, resolveDefaultTab]);

  const handleTabSwitch = (tab: HrTabKey) => {
    if (!isHrTabAllowed(tab)) return;
    setActiveTab(tab);
    setActiveSubTab(tab);
  };

  // Plant-filtered employees & attendance for views (Terminal keeps all plant-eligible or active unit employees)
  const scopedEmployees = useMemo(
    () =>
      employees.filter(e =>
        plantMatches(
          e.plant || (e.locationId?.includes('mumbai') ? 'Mumbai' : e.locationId?.includes('vapi') ? 'Vapi' : e.locationId?.includes('vasai') ? 'Vasai' : 'Haridwar'),
          activePlant
        )
      ),
    [employees, activePlant]
  );

  const scopedEmployeeIds = useMemo(
    () => new Set(scopedEmployees.map(e => e.id)),
    [scopedEmployees]
  );

  const scopedAttendance = useMemo(
    () =>
      attendanceRecords.filter(
        r =>
          scopedEmployeeIds.has(r.employeeId) ||
          (r.plant ? plantMatches(r.plant, activePlant) : activePlant === 'ALL')
      ),
    [attendanceRecords, scopedEmployeeIds, activePlant]
  );

  const persistEmployeeChange = async (empToSave: Employee, nextList: Employee[]) => {
    employeesRef.current = nextList;
    setEmployees(nextList);
    setSaveSyncError(null);
    const res = await saveHrEmployeeToSupabase(empToSave, nextList);
    setSyncMode(res.mode);
    if (res.error) {
      setSaveSyncError(`Could not save "${empToSave.name}" to Supabase: ${res.error}`);
    }
  };

  const handleAddEmployee = (empData: Omit<Employee, 'id' | 'faceEnrolled' | 'faceDescriptors' | 'status'>) => {
    const currentList = employeesRef.current;
    let maxNum = 100;
    for (const e of currentList) {
      const match = (e.id || '').match(/PK-EMP-(\d+)/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
    }
    const nextId = `PK-EMP-${String(maxNum + 1).padStart(4, '0')}`;
    const targetPlant = empData.plant || (activePlant === 'ALL' ? 'Haridwar' : activePlant);
    const newEmp: Employee = {
      ...empData,
      plant: targetPlant,
      id: nextId,
      faceEnrolled: false,
      status: 'ACTIVE',
    };
    const nextList = [newEmp, ...currentList];
    void persistEmployeeChange(newEmp, nextList);
  };

  const handleUpdateEmployee = (updatedEmp: Employee) => {
    const nextList = employeesRef.current.map(e => (e.id === updatedEmp.id ? updatedEmp : e));
    void persistEmployeeChange(updatedEmp, nextList);
  };

  const handleDeleteEmployee = async (empId: string) => {
    await biometricVault.deleteBiometrics(empId);
    const remainingEmps = employeesRef.current.filter(e => e.id !== empId);
    const remainingAtt = attendanceRecords.filter(r => r.employeeId !== empId);
    employeesRef.current = remainingEmps;
    setEmployees(remainingEmps);
    setAttendanceRecords(remainingAtt);
    const res = await deleteHrEmployeeFromSupabase(empId, remainingEmps, remainingAtt);
    setSyncMode(res.mode);
  };

  const handleSaveFaceDescriptors = async (empId: string, descriptors: number[][], avatarUrl?: string) => {
    const initialEmp = employeesRef.current.find(e => e.id === empId);
    let resolvedAvatarUrl = avatarUrl;
    if (avatarUrl && avatarUrl.startsWith('data:image')) {
      try {
        resolvedAvatarUrl = await compressStaffAvatar(avatarUrl, 500, 0.85);
        resolvedAvatarUrl = await uploadEmployeeAvatarToSupabase(resolvedAvatarUrl, empId);
      } catch {
        // Retain 500x500 compressed local DataURL only if Supabase Storage upload fails offline
      }
    }

    await biometricVault.saveEncryptedBiometrics(empId, descriptors, resolvedAvatarUrl);
    recordBiometricAudit(
      'ENROLL',
      empId,
      initialEmp?.name || 'Staff',
      currentUser.name || 'HR Admin',
      `Enrolled biometric templates. Examples: ${descriptors.length}`
    );

    const latestList = employeesRef.current;
    const targetEmp = latestList.find(e => e.id === empId) || initialEmp;
    if (!targetEmp) return;
    const updatedEmp: Employee = {
      ...targetEmp,
      faceEnrolled: true,
      faceDescriptors: descriptors,
      embeddingDimensions: descriptors[0]?.length === 512 ? 512 : 128,
      avatarUrl: resolvedAvatarUrl || targetEmp.avatarUrl,
    };
    const nextList = latestList.some(e => e.id === empId)
      ? latestList.map(e => (e.id === empId ? updatedEmp : e))
      : [updatedEmp, ...latestList];
    await persistEmployeeChange(updatedEmp, nextList);
  };

  const handleDeleteFaceBiometrics = async (empId: string) => {
    await biometricVault.deleteBiometrics(empId);
    const targetEmp = employeesRef.current.find(e => e.id === empId);
    recordBiometricAudit(
      'DELETE',
      empId,
      targetEmp?.name || 'Staff',
      currentUser.name || 'HR Admin',
      'Permanent biometric deletion on departure / consent revocation'
    );
    if (!targetEmp) return;
    const updatedEmp: Employee = {
      ...targetEmp,
      faceEnrolled: false,
      faceDescriptors: undefined,
      avatarUrl: undefined,
    };
    const nextList = employeesRef.current.map(e => (e.id === empId ? updatedEmp : e));
    await persistEmployeeChange(updatedEmp, nextList);
  };

  const persistPunchWithCloudinarySnapshot = async (
    baseRec: AttendanceRecord,
    evidence: PunchEvidenceMetadata | undefined,
    proofType: 'punch_in' | 'punch_out',
    fallbackSnapshot: AttendanceRecord[]
  ) => {
    let finalRec = baseRec;
    let finalSnapshot = fallbackSnapshot;

    if (evidence?.snapshotDataUrl?.startsWith('data:image')) {
      try {
        const cloudinaryUrl = await uploadDataUrlToCloudinary(evidence.snapshotDataUrl, {
          plant: baseRec.plant || 'Mumbai',
          category: 'hr_attendance',
          referenceNo: baseRec.employeeId,
          proofType,
          customer: baseRec.employeeName,
          date: baseRec.date,
          maxDimension: 500,
          quality: 0.82,
          tags: [proofType, baseRec.employeeId],
        });
        const patchedEvidence: PunchEvidenceMetadata = {
          ...evidence,
          snapshotDataUrl: cloudinaryUrl,
        };
        finalRec =
          proofType === 'punch_out'
            ? { ...baseRec, outEvidence: patchedEvidence }
            : { ...baseRec, inEvidence: patchedEvidence };
        finalSnapshot = fallbackSnapshot.map(r => (r.id === finalRec.id ? finalRec : r));
        setAttendanceRecords(prev => prev.map(r => (r.id === finalRec.id ? finalRec : r)));
      } catch {
        // Keep local snapshot DataURL only if Cloudinary upload fails offline
      }
    }

    await saveHrAttendanceToSupabase(finalRec, finalSnapshot);
  };

  const handleRecordPunch = (
    employee: Employee,
    type: 'IN' | 'OUT',
    locationStamp: LocationStamp,
    evidence?: PunchEvidenceMetadata
  ) => {
    if (!employee || !employee.id) return;

    const today = getLocalIsoDate();
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterdayIso = getLocalIsoDate(yesterdayDate);
    const timeStr = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });

    const safePrev = attendanceRecords.filter((r): r is AttendanceRecord => Boolean(r && r.id));
    const existingToday = safePrev.find(r => r.employeeId === employee.id && r.date === today);
    const openNightPrev =
      type === 'OUT' && !existingToday
        ? safePrev.find(r => {
            if (!r || r.employeeId !== employee.id || r.date !== yesterdayIso || !r.inTime || r.outTime) {
              return false;
            }
            const [y, m, d] = r.date.split('-').map(Number);
            const [ih, im, is] = r.inTime.split(':').map(Number);
            const inMs = new Date(y, (m || 1) - 1, d || 1, ih || 0, im || 0, is || 0).getTime();
            return (Date.now() - inMs) / (1000 * 60 * 60) <= 20;
          })
        : undefined;
    const existing = existingToday || openNightPrev;

    if (type === 'OUT' && existing && existing.inTime) {
      const [inH, inM] = (existing.inTime || '09:00').split(':').map(Number);
      const [outH, outM] = timeStr.split(':').map(Number);
      let diffMins = outH * 60 + outM - (inH * 60 + inM);
      if (diffMins < 0) diffMins += 1440;
      const totalMinutes = Math.max(0, diffMins);

      const updatedRec: AttendanceRecord = {
        ...existing,
        outTime: timeStr,
        outLocation: locationStamp,
        outEvidence: evidence,
        totalWorkMinutes: totalMinutes,
        status: totalMinutes < 240 ? 'HALF_DAY' : existing.status === 'HALF_DAY' ? 'PRESENT' : existing.status,
      };
      const nextList = safePrev.map(r => (r.id === existing.id ? updatedRec : r));
      setAttendanceRecords(nextList);
      void persistPunchWithCloudinarySnapshot(updatedRec, evidence, 'punch_out', nextList);
    } else if (!existing || !existing.inTime) {
      const isLate = timeStr > '09:15:00';
      const resolvedPlant = employee.plant || (activePlant === 'ALL' ? 'Haridwar' : activePlant);
      const newRecord: AttendanceRecord = {
        id: `REC-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        employeeId: employee.id,
        employeeName: employee.name || 'Staff',
        department: employee.department || 'Operations',
        date: today,
        inTime: timeStr,
        inLocation: locationStamp,
        inEvidence: evidence,
        status: isLate ? 'LATE' : 'PRESENT',
        shiftName: employee.shift || 'General (09:00 - 18:00)',
        plant: resolvedPlant,
      };
      const nextList = [newRecord, ...safePrev];
      setAttendanceRecords(nextList);
      void persistPunchWithCloudinarySnapshot(newRecord, evidence, 'punch_in', nextList);
    }
  };

  const handleManualOverride = (
    recordId: string,
    inTime: string,
    outTime: string,
    reason: string
  ) => {
    const targetRec = attendanceRecords.find(r => r.id === recordId);
    if (!targetRec) return;

    recordBiometricAudit(
      'MANUAL_OVERRIDE',
      targetRec.employeeId,
      targetRec.employeeName,
      currentUser.name || 'HR Manager',
      `Adjusted punch times: IN ${inTime || '--'} / OUT ${outTime || '--'}. Reason: ${reason}`
    );

    const todayLocal = getLocalIsoDate();
    let nextTotalMinutes = 0;
    let nextStatus: AttendanceRecord['status'] = targetRec.status;
    if (inTime && outTime) {
      const [inH, inM] = inTime.split(':').map(Number);
      const [outH, outM] = outTime.split(':').map(Number);
      let diff = outH * 60 + outM - (inH * 60 + inM);
      if (diff < 0) diff += 1440;
      nextTotalMinutes = Math.max(0, diff);
      nextStatus = nextTotalMinutes < 240 ? 'HALF_DAY' : inTime > '09:15:00' ? 'LATE' : 'PRESENT';
    } else if (inTime && !outTime) {
      nextTotalMinutes = 0;
      nextStatus = targetRec.date < todayLocal ? 'HALF_DAY' : inTime > '09:15:00' ? 'LATE' : 'PRESENT';
    }

    const updatedRec: AttendanceRecord = {
      ...targetRec,
      inTime,
      outTime,
      totalWorkMinutes: nextTotalMinutes,
      status: nextStatus,
      isManualOverride: true,
      overrideReason: reason,
      overrideBy: currentUser.name || 'HR Manager',
    };
    const nextList = attendanceRecords.map(r => (r.id === recordId ? updatedRec : r));
    setAttendanceRecords(nextList);
    void saveHrAttendanceToSupabase(updatedRec, nextList);
  };

  const handleAddManualRecord = (newRec: Omit<AttendanceRecord, 'id'>) => {
    const record: AttendanceRecord = {
      ...newRec,
      id: `REC-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      plant: newRec.plant || (activePlant === 'ALL' ? 'Haridwar' : activePlant),
    };
    const nextList = [record, ...attendanceRecords];
    setAttendanceRecords(nextList);
    void saveHrAttendanceToSupabase(record, nextList);
  };

  const tabItems: { key: HrTabKey; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }[] = [
    { key: 'REGISTER', label: 'Attendance', icon: CalendarCheck },
    { key: 'DIRECTORY', label: 'Employees', icon: Users },
    { key: 'LEAVE', label: 'Leaves', icon: FileText },
    { key: 'PAYROLL', label: 'Payroll', icon: DollarSign },
    { key: 'SHIFTS', label: 'Holidays', icon: Calendar },
    { key: 'TERMINAL', label: 'Face Kiosk', icon: ScanFace },
    { key: 'LAB', label: 'Face Lab', icon: Activity },
  ];

  const visibleTabs = tabItems.filter(t => isHrTabAllowed(t.key));

  if (isKioskOnlySession) {
    return (
      <HRAttendanceTerminal
        employees={scopedEmployees}
        attendanceRecords={scopedAttendance}
        onRecordPunch={handleRecordPunch}
        activePlant={activePlant}
        createdBy={currentUser.name || 'Face Kiosk'}
        kioskOnlyLocked
        canManageKiosk={false}
      />
    );
  }

  return (
    <div className="space-y-3 pb-12">
      {/* Compact HR Context Strip (Matches PK-OS ERP scale) */}
      <div className="bg-white rounded-[20px] px-3.5 py-2.5 border border-[#ececec] shadow-2xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
            HR &amp; Admin
          </span>
          <span className="text-xs font-semibold text-[#17191c] truncate">
            {currentUser.name}
          </span>
          <span className="text-[11px] font-mono text-[#777b86] hidden sm:inline">
            • {activePlant === 'ALL' ? 'All Units' : activePlant}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`h-7 px-2.5 rounded-full text-[10.5px] font-mono font-semibold border inline-flex items-center gap-1 ${
              syncMode === 'RELATIONAL'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : syncMode === 'CLOUD_STATE'
                  ? 'bg-[#faf7ed] text-[#8a6521] border-[#f4e5be]'
                  : 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]'
            }`}
            title={
              needsSqlHint
                ? 'Run latest supabase_schema.sql in Supabase SQL Editor to enable full relational HR tables'
                : 'Synced live with Supabase'
            }
          >
            <Cloud className="w-3 h-3" />
            <span>
              {syncMode === 'RELATIONAL'
                ? 'Live Supabase'
                : syncMode === 'CLOUD_STATE'
                  ? 'Cloud Synced'
                  : 'Offline Cache'}
            </span>
          </span>

          <button
            type="button"
            onClick={() => void hydrateFromSupabase()}
            disabled={isSyncing}
            className="h-7 w-7 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] flex items-center justify-center cursor-pointer transition active:scale-95 disabled:opacity-50"
            title="Refresh Live HR Data from Supabase"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-[#c09748]' : ''}`} />
          </button>
        </div>
      </div>

      {/* Single-Row Scrollable HR Navigation Tabs */}
      {saveSyncError && (
        <div className="px-4 py-2.5 rounded-[16px] bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-center justify-between gap-3">
          <span>{saveSyncError}</span>
          <button
            type="button"
            onClick={() => setSaveSyncError(null)}
            className="px-2.5 py-0.5 rounded-full bg-white text-rose-800 border border-rose-200 text-[11px] font-semibold cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {!isStaffWorkflowMode(currentUser) && (
      <div className="overflow-x-auto pb-0.5">
        <div className="inline-flex sm:flex items-center gap-1.5 min-w-max border-b border-[#ececec] pb-2 w-full">
          {visibleTabs.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleTabSwitch(tab.key)}
                className={`h-8 px-3 rounded-full text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] font-bold shadow-2xs'
                    : 'bg-white text-[#777b86] hover:text-[#17191c] border border-[#ececec]'
                }`}
              >
                <Icon size={14} className={isActive ? 'text-[#c09748]' : 'text-[#979799]'} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>
      )}

      {/* Active Tab View */}
      {activeTab === 'TERMINAL' && (
        <HRAttendanceTerminal
          employees={scopedEmployees}
          attendanceRecords={scopedAttendance}
          onRecordPunch={handleRecordPunch}
          activePlant={activePlant}
          createdBy={currentUser.name || 'HR Admin'}
          canManageKiosk={canManageHrAdmin}
          temporaryLinks={canManageHrAdmin ? temporaryLinks : []}
          onSaveTemporaryLinks={
            canManageHrAdmin
              ? (nextLinks) => {
                  setTemporaryLinks(nextLinks);
                  void saveTemporaryAttendanceLinksToSupabase(nextLinks, activePlant, currentUser.name || 'HR Admin');
                }
              : undefined
          }
        />
      )}

      {activeTab === 'REGISTER' && (
        <HRAttendanceRegister
          records={scopedAttendance}
          employees={scopedEmployees}
          onManualOverride={handleManualOverride}
          onAddManualRecord={handleAddManualRecord}
        />
      )}

      {activeTab === 'DIRECTORY' && (
        <HREmployeeDirectory
          employees={scopedEmployees}
          attendanceRecords={scopedAttendance}
          portalStaff={portalStaff}
          activePlant={activePlant}
          onAddEmployee={handleAddEmployee}
          onUpdateEmployee={handleUpdateEmployee}
          onDeleteEmployee={
            currentUser.role === 'SUPER_ADMIN'
              ? (empId) => {
                  const emp = employees.find((e) => e.id === empId);
                  requestSuperAdminDelete({
                    entityLabel: 'Employee Record',
                    refNo: empId,
                    title: `Delete Employee ${emp?.name || empId}`,
                    cascadeItems: [
                      'Employee Master Profile & Avatar',
                      'Enrolled Face Biometrics (512-D)',
                      'Daily Attendance & Overtime Logs',
                    ],
                    onConfirm: () => {
                      void handleDeleteEmployee(empId);
                      return { success: true };
                    },
                  });
                }
              : undefined
          }
          onOpenFaceEnroll={emp => setEnrollingEmployee(emp)}
          onDeleteFaceBiometrics={handleDeleteFaceBiometrics}
        />
      )}

      {activeTab === 'LEAVE' && <HRLeaveView employees={scopedEmployees} />}

      {activeTab === 'LAB' && <RecognitionLab employees={scopedEmployees} />}

      {activeTab === 'PAYROLL' && (
        <HRPayrollView
          employees={scopedEmployees}
          attendanceRecords={scopedAttendance}
          holidays={plantHolidays}
          policy={payrollPolicy}
          expenses={expenses.filter(exp => scopedEmployeeIds.has(exp.employeeId) || plantMatches(exp.plant, activePlant))}
          advances={advances.filter(adv => scopedEmployeeIds.has(adv.employeeId) || plantMatches(adv.plant, activePlant))}
          payrollRuns={payrollRuns}
          activePlant={activePlant}
          canManagePayrollMoney={canManagePayrollMoney}
          actorName={currentUser.name || 'HR Admin'}
          onUpdateEmployeeRate={(empId, newRate) => {
            const target = employees.find(e => e.id === empId);
            if (!target) return;
            if (target.payType === 'FIXED_MONTHLY') {
              handleUpdateEmployee({ ...target, monthlySalary: newRate, dailyRate: Math.round((newRate / 26) * 100) / 100 });
            } else {
              handleUpdateEmployee({ ...target, dailyRate: newRate });
            }
          }}
          onSavePolicy={nextPolicy => {
            setPayrollPolicy(nextPolicy);
            void saveHrSettingToSupabase(
              'pk_payroll_policy',
              'PAYROLL_POLICY',
              'pk_payroll_policy',
              nextPolicy,
              'ALL',
              currentUser.name || 'HR Admin'
            );
          }}
          onSaveExpense={exp => {
            const exists = expenses.some(x => x.id === exp.id);
            const nextList = exists ? expenses.map(x => (x.id === exp.id ? exp : x)) : [exp, ...expenses];
            setExpenses(nextList);
            void saveHrExpenseToSupabase(exp, nextList);
          }}
          onDeleteExpense={expId => {
            const nextList = expenses.filter(x => x.id !== expId);
            setExpenses(nextList);
            void deleteHrExpenseFromSupabase(expId, nextList);
          }}
          onSaveAdvance={adv => {
            const exists = advances.some(x => x.id === adv.id);
            const nextList = exists ? advances.map(x => (x.id === adv.id ? adv : x)) : [adv, ...advances];
            setAdvances(nextList);
            void saveHrAdvanceToSupabase(adv, nextList);
          }}
          onDeleteAdvance={advId => {
            const nextList = advances.filter(x => x.id !== advId);
            setAdvances(nextList);
            void deleteHrAdvanceFromSupabase(advId, nextList);
          }}
          onSavePayrollRun={async (run, settledExpenseIds, advanceRecoveries) => {
            const exists = payrollRuns.some(r => r.id === run.id);
            const nextRuns = exists ? payrollRuns.map(r => (r.id === run.id ? run : r)) : [run, ...payrollRuns];
            setPayrollRuns(nextRuns);
            await saveHrPayrollRunToSupabase(run, nextRuns);

            if (settledExpenseIds.length > 0) {
              const idSet = new Set(settledExpenseIds);
              const nextExpenses = expenses.map(exp =>
                idSet.has(exp.id) ? { ...exp, status: 'PAID_IN_PAYROLL' as const, payrollRunId: run.id } : exp
              );
              setExpenses(nextExpenses);
              for (const exp of nextExpenses.filter(x => idSet.has(x.id))) {
                await saveHrExpenseToSupabase(exp, nextExpenses);
              }
            }

            if (advanceRecoveries.length > 0) {
              const recMap = new Map(advanceRecoveries.map(r => [r.advanceId, r.recoveredDelta]));
              const nextAdvances = advances.map(adv => {
                const delta = recMap.get(adv.id);
                if (!delta) return adv;
                const nextRecovered = Math.min(adv.amount, (adv.recoveredAmount || 0) + delta);
                const nextStatus = nextRecovered >= adv.amount ? ('CLOSED' as const) : ('ACTIVE' as const);
                return { ...adv, recoveredAmount: nextRecovered, status: nextStatus };
              });
              setAdvances(nextAdvances);
              for (const adv of nextAdvances.filter(a => recMap.has(a.id))) {
                await saveHrAdvanceToSupabase(adv, nextAdvances);
              }
            }
          }}
        />
      )}

      {activeTab === 'SHIFTS' && (
        <HRShiftSettings
          holidays={plantHolidays}
          onSaveHolidays={updatedHolidays => {
            setPlantHolidays(updatedHolidays);
            void saveHrSettingToSupabase(
              'pk_plant_holidays',
              'HOLIDAYS',
              'pk_plant_holidays',
              updatedHolidays,
              activePlant,
              currentUser.name || 'HR Admin'
            );
          }}
        />
      )}

      {/* Face Enrollment Modal */}
      {enrollingEmployee && (
        <HREnrollFaceModal
          employee={enrollingEmployee}
          allEmployees={employees}
          isOpen={!!enrollingEmployee}
          onClose={() => setEnrollingEmployee(null)}
          onSaveFaceDescriptors={handleSaveFaceDescriptors}
        />
      )}
    </div>
  );
};
