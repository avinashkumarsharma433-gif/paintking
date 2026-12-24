import React, { useState, useMemo, useEffect } from 'react';
import {
  Plus,
  Download,
  Eye,
  Trash2,
  X,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { usePortalStore } from '../context/PortalStoreContext';
import { HRLeaveRecord, getLocalIsoDate } from '../types/portalTypes';
import { Employee } from '../types/hrAttendanceTypes';
import { PaintkingDatePicker } from '../components/PaintkingDatePicker';
import { downloadStandardHRLeavePdf, formatDateDDMMYYYY } from '../utils/pdfStandardHeader';
import { clearFormDraft, readFormDraft, writeFormDraft } from '../utils/formDraftMemory';

interface HRLeaveViewProps {
  employees?: Employee[];
}

export const HRLeaveView: React.FC<HRLeaveViewProps> = ({ employees = [] }) => {
  const { hrLeaves, addHRLeave, approveHRLeave, currentUser, openSuperAdminDeleteConfirm } = usePortalStore();

  const safeLeaves: HRLeaveRecord[] = useMemo(
    () => (Array.isArray(hrLeaves) ? hrLeaves.filter((l): l is HRLeaveRecord => Boolean(l && l.id)) : []),
    [hrLeaves]
  );

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'SANCTIONED' | 'REJECTED'>('ALL');
  const [viewingLeaveId, setViewingLeaveId] = useState<string | null>(null);
  const [showApplyModal, setShowApplyModal] = useState(false);

  // Apply Form State
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [empName, setEmpName] = useState(currentUser.name);
  const [empCode, setEmpCode] = useState('PK-EMP-0101');
  const [fatherName, setFatherName] = useState('');
  const [dept, setDept] = useState('Liquid Coating');
  const [designation, setDesignation] = useState(currentUser.roleTitle || 'Staff');
  const [currAddr, setCurrAddr] = useState('');
  const [permAddr, setPermAddr] = useState('');
  const [fromDate, setFromDate] = useState(() => getLocalIsoDate());
  const [toDate, setToDate] = useState(() => getLocalIsoDate());
  const [totalDays, setTotalDays] = useState(1);
  const [reason, setReason] = useState('');

  const viewingLeave = safeLeaves.find(l => l.id === viewingLeaveId) || null;
  const canDeptApprove = ['SUPER_ADMIN', 'DIRECTOR', 'PLANT_HEAD', 'DEPT_INCHARGE', 'PRODUCTION', 'HR', 'MANAGER_QA'].includes(currentUser.role);
  const canHrVerify = ['SUPER_ADMIN', 'DIRECTOR', 'PLANT_HEAD', 'HR'].includes(currentUser.role);
  const canMdSanction = ['SUPER_ADMIN', 'DIRECTOR', 'PLANT_HEAD'].includes(currentUser.role);

  const filteredLeaves = useMemo(() => {
    return safeLeaves.filter(lv => {
      if (statusFilter === 'SANCTIONED') return lv.finalStatus === 'Sanctioned';
      if (statusFilter === 'REJECTED') return lv.finalStatus === 'Rejected';
      if (statusFilter === 'PENDING') return lv.finalStatus !== 'Sanctioned' && lv.finalStatus !== 'Rejected';
      return true;
    });
  }, [safeLeaves, statusFilter]);

  const recalcDays = (start: string, end: string) => {
    if (!start || !end) return;
    const s = new Date(start).getTime();
    const e = new Date(end).getTime();
    if (!isNaN(s) && !isNaN(e) && e >= s) {
      setTotalDays(Math.max(1, Math.round((e - s) / 86400000) + 1));
    }
  };

  const handleOpenApply = () => {
    const matchedEmp = employees.find(
      e =>
        e.portalUserId === currentUser.id ||
        (e.email && e.email.toLowerCase() === currentUser.email.toLowerCase()) ||
        e.name.toLowerCase() === currentUser.name.toLowerCase()
    );
    if (matchedEmp) {
      setSelectedEmpId(matchedEmp.id);
      setEmpName(matchedEmp.name);
      setEmpCode(matchedEmp.id);
      setDept(matchedEmp.department);
      setDesignation(matchedEmp.designation);
    } else {
      setSelectedEmpId('');
      setEmpName(currentUser.name);
      setEmpCode('PK-EMP-0101');
      setDept('Liquid Coating');
      setDesignation(currentUser.roleTitle || 'Staff');
    }
    setFatherName('');
    setCurrAddr('');
    setPermAddr('');
    const today = getLocalIsoDate();
    setFromDate(today);
    setToDate(today);
    setTotalDays(1);
    setReason('');

    const saved = readFormDraft<{
      selectedEmpId?: string;
      empName?: string;
      empCode?: string;
      fatherName?: string;
      dept?: string;
      designation?: string;
      currAddr?: string;
      permAddr?: string;
      fromDate?: string;
      toDate?: string;
      totalDays?: number;
      reason?: string;
    }>('hr_leave::apply');
    if (saved) {
      if (typeof saved.selectedEmpId === 'string') setSelectedEmpId(saved.selectedEmpId);
      if (typeof saved.empName === 'string') setEmpName(saved.empName);
      if (typeof saved.empCode === 'string') setEmpCode(saved.empCode);
      if (typeof saved.fatherName === 'string') setFatherName(saved.fatherName);
      if (typeof saved.dept === 'string') setDept(saved.dept);
      if (typeof saved.designation === 'string') setDesignation(saved.designation);
      if (typeof saved.currAddr === 'string') setCurrAddr(saved.currAddr);
      if (typeof saved.permAddr === 'string') setPermAddr(saved.permAddr);
      if (typeof saved.fromDate === 'string') setFromDate(saved.fromDate);
      if (typeof saved.toDate === 'string') setToDate(saved.toDate);
      if (typeof saved.totalDays === 'number') setTotalDays(saved.totalDays);
      if (typeof saved.reason === 'string') setReason(saved.reason);
    }
    setShowApplyModal(true);
  };

  useEffect(() => {
    if (!showApplyModal) return;
    writeFormDraft('hr_leave::apply', {
      selectedEmpId,
      empName,
      empCode,
      fatherName,
      dept,
      designation,
      currAddr,
      permAddr,
      fromDate,
      toDate,
      totalDays,
      reason,
    });
  }, [
    showApplyModal,
    selectedEmpId,
    empName,
    empCode,
    fatherName,
    dept,
    designation,
    currAddr,
    permAddr,
    fromDate,
    toDate,
    totalDays,
    reason,
  ]);

  const handlePickEmployee = (empIdVal: string) => {
    setSelectedEmpId(empIdVal);
    const emp = employees.find(e => e.id === empIdVal);
    if (emp) {
      setEmpName(emp.name);
      setEmpCode(emp.id);
      setDept(emp.department);
      setDesignation(emp.designation);
    }
  };

  const handleSubmitLeave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!empName.trim() || !fromDate || !toDate) return;
    const newLv: HRLeaveRecord = {
      id: `LV-2026-${Math.floor(100 + Math.random() * 900)}`,
      docNo: 'PK-HR-LV-01',
      employeeId: empCode.trim() || 'PK-EMP-0101',
      employeeName: empName.trim(),
      fatherName: fatherName.trim() || '-',
      department: dept.trim() || 'Operations',
      designation: designation.trim() || 'Staff',
      currentAddress: currAddr.trim() || '-',
      permanentAddress: permAddr.trim() || '-',
      reasonForLeave: reason.trim(),
      leaveFromDate: fromDate,
      leaveToDate: toDate,
      totalDays: Math.max(1, Number(totalDays) || 1),
      employeeSignatureDate: getLocalIsoDate(),
      deptInchargeStatus: 'Pending',
      hrStatus: 'Pending',
      mdStatus: 'Pending',
      finalStatus: 'Submitted',
    };
    addHRLeave(newLv);
    clearFormDraft('hr_leave::apply');
    setShowApplyModal(false);
    setViewingLeaveId(newLv.id);
  };

  const getStatusBadgeClass = (st: string) => {
    if (st === 'Sanctioned' || st === 'Recommended' || st === 'Verified') {
      return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    }
    if (st === 'Rejected') {
      return 'bg-rose-50 text-rose-700 border border-rose-200';
    }
    return 'bg-[#faf7ed] text-[#8a6521] border border-[#f4e5be]';
  };

  return (
    <div className="space-y-3">
      {/* Compact Header & Filter Strip */}
      <div className="bg-white p-3 sm:p-4 rounded-[20px] border border-[#ececec] shadow-2xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm sm:text-base font-serif text-[#17191c]">Leave Sanctions</h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
              PK-HR-LV-01 • {safeLeaves.length}
            </span>
          </div>

          <button
            type="button"
            onClick={handleOpenApply}
            className="h-8 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer inline-flex items-center gap-1 active:scale-95"
          >
            <Plus size={14} />
            <span>Apply Leave</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'PENDING', 'SANCTIONED', 'REJECTED'] as const).map(f => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={`h-7 px-3 rounded-full text-[11px] font-semibold border cursor-pointer transition ${
                statusFilter === f
                  ? 'bg-[#faf3e0] text-[#8a6521] border-[#f4e5be] font-bold'
                  : 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4] hover:text-[#17191c]'
              }`}
            >
              {f === 'ALL' ? `All (${safeLeaves.length})` : f === 'PENDING' ? 'In Progress' : f === 'SANCTIONED' ? 'Sanctioned' : 'Rejected'}
            </button>
          ))}
        </div>
      </div>

      {/* Desktop 4-Column Ledger Table */}
      <div className="hidden md:block bg-white rounded-[20px] border border-[#ececec] overflow-hidden shadow-2xs">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#f2f2f3] border-b border-[#dcdfe4] text-[11px] font-semibold text-[#17191c] uppercase tracking-wider">
              <th className="py-2.5 px-3.5">Leave ID &amp; Date</th>
              <th className="py-2.5 px-3">Employee &amp; Dept</th>
              <th className="py-2.5 px-3">Schedule &amp; Status</th>
              <th className="py-2.5 px-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ececec] text-xs">
            {filteredLeaves.map(lv => (
              <tr key={lv.id} className="hover:bg-[#fafafb] transition-colors">
                <td className="py-2.5 px-3.5">
                  <div className="font-mono font-bold text-[#8a6521]">{lv.id}</div>
                  <div className="text-[10.5px] font-mono text-[#777b86]">
                    {formatDateDDMMYYYY(lv.employeeSignatureDate)}
                  </div>
                </td>

                <td className="py-2.5 px-3">
                  <div className="font-semibold text-[#17191c]">{lv.employeeName}</div>
                  <div className="text-[10.5px] text-[#777b86]">
                    {lv.employeeId} • {lv.department}
                  </div>
                </td>

                <td className="py-2.5 px-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] text-[#17191c]">
                      {formatDateDDMMYYYY(lv.leaveFromDate)} → {formatDateDDMMYYYY(lv.leaveToDate)} ({lv.totalDays}d)
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${getStatusBadgeClass(lv.finalStatus)}`}>
                      {lv.finalStatus}
                    </span>
                  </div>
                </td>

                <td className="py-2.5 px-3.5 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setViewingLeaveId(lv.id)}
                      className="h-7 px-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye size={12} />
                      <span>Details</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadStandardHRLeavePdf(lv)}
                      className="h-7 w-7 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] inline-flex items-center justify-center cursor-pointer"
                      title="Download Leave PDF"
                    >
                      <Download size={12} />
                    </button>
                    {currentUser.role === 'SUPER_ADMIN' && (
                      <button
                        type="button"
                        onClick={() =>
                          openSuperAdminDeleteConfirm({
                            entityType: 'HR_LEAVE',
                            key: lv.id,
                            entityLabel: 'HR Leave Slip',
                            title: `Delete Leave ${lv.id}`,
                            cascadeItems: ['HR Leave Record Only'],
                          })
                        }
                        className="h-7 w-7 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 inline-flex items-center justify-center cursor-pointer"
                        title="Delete Leave Slip"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}

            {filteredLeaves.length === 0 && (
              <tr>
                <td colSpan={4} className="py-10 text-center text-xs text-[#777b86]">
                  No leave applications found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards (<768px) */}
      <div className="md:hidden space-y-2">
        {filteredLeaves.map(lv => (
          <div key={lv.id} className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-[#17191c] truncate">{lv.employeeName}</div>
                <div className="text-[10.5px] font-mono text-[#777b86]">
                  {lv.id} • {lv.department}
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${getStatusBadgeClass(lv.finalStatus)}`}>
                {lv.finalStatus}
              </span>
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-[#777b86]">
              <span>{formatDateDDMMYYYY(lv.leaveFromDate)} → {formatDateDDMMYYYY(lv.leaveToDate)}</span>
              <span className="font-bold text-[#8a6521]">{lv.totalDays} Days</span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#ececec]">
              <button
                type="button"
                onClick={() => setViewingLeaveId(lv.id)}
                className="h-7 px-3 rounded-full bg-white border border-[#dcdfe4] text-[11px] font-semibold text-[#17191c] inline-flex items-center gap-1 cursor-pointer"
              >
                <Eye size={12} />
                <span>Details</span>
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => downloadStandardHRLeavePdf(lv)}
                  className="h-7 px-2.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download size={12} />
                  <span>PDF</span>
                </button>
                {currentUser.role === 'SUPER_ADMIN' && (
                  <button
                    type="button"
                    onClick={() =>
                      openSuperAdminDeleteConfirm({
                        entityType: 'HR_LEAVE',
                        key: lv.id,
                        entityLabel: 'HR Leave Slip',
                        title: `Delete Leave ${lv.id}`,
                        cascadeItems: ['HR Leave Record Only'],
                      })
                    }
                    className="h-7 w-7 rounded-full bg-rose-50 border border-rose-200 text-rose-600 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}

        {filteredLeaves.length === 0 && (
          <div className="p-8 text-center bg-white rounded-[18px] border border-dashed border-[#ececec] text-xs text-[#777b86]">
            No leave applications found.
          </div>
        )}
      </div>

      {/* LEAVE DETAILS & 3-TIER SANCTION MODAL */}
      {viewingLeave && (
        <div
          className="fixed inset-0 z-50 bg-[#17191c]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div
            className="bg-white rounded-[24px] max-w-2xl w-full overflow-hidden border border-[#ececec] shadow-2xl my-auto"
          >
            <div className="p-4 border-b border-[#ececec] bg-[#fafafb] flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-sm text-[#8a6521]">{viewingLeave.id}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${getStatusBadgeClass(viewingLeave.finalStatus)}`}>
                    {viewingLeave.finalStatus}
                  </span>
                </div>
                <div className="text-xs text-[#777b86]">
                  {viewingLeave.employeeName} ({viewingLeave.employeeId}) • {viewingLeave.department}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => downloadStandardHRLeavePdf(viewingLeave)}
                  className="h-8 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download size={13} />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewingLeaveId(null)}
                  className="h-8 w-8 rounded-full bg-white border border-[#ececec] flex items-center justify-center text-[#777b86] cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            <div className="p-4 space-y-3 text-xs max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
                  <span className="text-[10px] font-mono uppercase text-[#777b86] block">Leave Period</span>
                  <strong className="font-mono text-[#17191c]">
                    {formatDateDDMMYYYY(viewingLeave.leaveFromDate)} → {formatDateDDMMYYYY(viewingLeave.leaveToDate)}
                  </strong>
                </div>
                <div className="p-2.5 rounded-[14px] bg-[#faf7ed] border border-[#f4e5be]">
                  <span className="text-[10px] font-mono uppercase text-[#8a6521] block">Duration</span>
                  <strong className="font-mono text-[#8a6521]">{viewingLeave.totalDays} Days</strong>
                </div>
                <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] col-span-2 sm:col-span-1">
                  <span className="text-[10px] font-mono uppercase text-[#777b86] block">Designation</span>
                  <strong className="text-[#17191c]">{viewingLeave.designation}</strong>
                </div>
              </div>

              <div className="p-3 rounded-[14px] bg-[#fafafb] border border-[#ececec] space-y-1">
                <span className="text-[10px] font-mono uppercase text-[#777b86] block">Reason</span>
                <div className="text-[#17191c]">{viewingLeave.reasonForLeave}</div>
                <div className="text-[11px] text-[#777b86] pt-1">
                  Father: {viewingLeave.fatherName} • Current: {viewingLeave.currentAddress} • Permanent: {viewingLeave.permanentAddress}
                </div>
              </div>

              {/* 3-Tier Digital Sanction Chain */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                {/* Tier 1 */}
                <div className="p-3 rounded-[16px] bg-[#fafafb] border border-[#ececec] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold uppercase text-[#777b86]">1. Dept Incharge</span>
                    <span className={`px-2 py-0.2 rounded-full text-[10px] font-semibold ${getStatusBadgeClass(viewingLeave.deptInchargeStatus)}`}>
                      {viewingLeave.deptInchargeStatus}
                    </span>
                  </div>
                  <div className="font-semibold text-[#17191c]">{viewingLeave.deptInchargeName || 'Pending'}</div>
                  {viewingLeave.deptInchargeStatus === 'Pending' && canDeptApprove && (
                    <div className="flex gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => approveHRLeave(viewingLeave.id, 'Dept Incharge', 'Approved', 'Recommended. Shift covered.', currentUser.name)}
                        className="flex-1 h-7 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 size={12} />
                        <span>Recommend</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => approveHRLeave(viewingLeave.id, 'Dept Incharge', 'Rejected', 'High shift load.', currentUser.name)}
                        className="h-7 px-2.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold inline-flex items-center justify-center cursor-pointer"
                      >
                        <XCircle size={12} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Tier 2 */}
                <div className="p-3 rounded-[16px] bg-[#fafafb] border border-[#ececec] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold uppercase text-[#777b86]">2. HR Verify</span>
                    <span className={`px-2 py-0.2 rounded-full text-[10px] font-semibold ${getStatusBadgeClass(viewingLeave.hrStatus)}`}>
                      {viewingLeave.hrStatus}
                    </span>
                  </div>
                  <div className="font-semibold text-[#17191c]">{viewingLeave.hrName || 'Pending'}</div>
                  {viewingLeave.hrStatus === 'Pending' && canHrVerify && (
                    <div className="flex gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => approveHRLeave(viewingLeave.id, 'HR', 'Approved', 'Leave balance verified.', currentUser.name)}
                        className="flex-1 h-7 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold cursor-pointer"
                      >
                        Verify HR
                      </button>
                      <button
                        type="button"
                        onClick={() => approveHRLeave(viewingLeave.id, 'HR', 'Rejected', 'Policy hold.', currentUser.name)}
                        className="h-7 px-2.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold inline-flex items-center justify-center cursor-pointer"
                      >
                        <XCircle size={12} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Tier 3 */}
                <div className="p-3 rounded-[16px] bg-[#faf7ed] border border-[#f4e5be] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold uppercase text-[#8a6521]">3. MD Sanction</span>
                    <span className={`px-2 py-0.2 rounded-full text-[10px] font-semibold ${getStatusBadgeClass(viewingLeave.mdStatus)}`}>
                      {viewingLeave.mdStatus}
                    </span>
                  </div>
                  <div className="font-semibold text-[#17191c]">{viewingLeave.mdName || 'Pending'}</div>
                  {viewingLeave.mdStatus === 'Pending' && canMdSanction && (
                    <div className="flex gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => approveHRLeave(viewingLeave.id, 'MD', 'Approved', 'Sanctioned.', currentUser.name)}
                        className="flex-1 h-7 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#c09748] text-[11px] font-bold cursor-pointer"
                      >
                        Sanction
                      </button>
                      <button
                        type="button"
                        onClick={() => approveHRLeave(viewingLeave.id, 'MD', 'Rejected', 'Declined.', currentUser.name)}
                        className="h-7 px-2.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold inline-flex items-center justify-center cursor-pointer"
                      >
                        <XCircle size={12} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* APPLY LEAVE MODAL */}
      {showApplyModal && (
        <div className="fixed inset-0 bg-[#17191c]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-[24px] max-w-lg w-full overflow-hidden border border-[#ececec] shadow-2xl my-auto">
            <div className="p-4 border-b border-[#ececec] bg-[#fafafb] flex items-center justify-between">
              <h3 className="text-base font-serif text-[#17191c]">Apply Leave (PK-HR-LV-01)</h3>
              <button
                type="button"
                onClick={() => setShowApplyModal(false)}
                className="w-8 h-8 rounded-full bg-white border border-[#ececec] text-[#777b86] flex items-center justify-center cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            <form onSubmit={handleSubmitLeave} className="p-4 space-y-3 text-xs">
              {employees.length > 0 && (
                <div>
                  <label className="font-semibold text-[#17191c] block mb-1">Select Employee (Auto-fill)</label>
                  <select
                    value={selectedEmpId}
                    onChange={e => handlePickEmployee(e.target.value)}
                    className="w-full px-3 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec]"
                  >
                    <option value="">-- Enter Manually --</option>
                    {employees.map(emp => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.id} • {emp.department})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="font-semibold text-[#17191c] block mb-1">Employee Name *</label>
                  <input
                    value={empName}
                    onChange={e => setEmpName(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#17191c] block mb-1">Worker / Emp ID *</label>
                  <input
                    value={empCode}
                    onChange={e => setEmpCode(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="font-semibold text-[#17191c] block mb-1">Father's Name *</label>
                  <input
                    value={fatherName}
                    onChange={e => setFatherName(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#17191c] block mb-1">Department *</label>
                  <input
                    value={dept}
                    onChange={e => setDept(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#17191c] block mb-1">Designation *</label>
                  <input
                    value={designation}
                    onChange={e => setDesignation(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="font-semibold text-[#17191c] block mb-1">Current Address *</label>
                  <input
                    value={currAddr}
                    onChange={e => setCurrAddr(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#17191c] block mb-1">Permanent Address *</label>
                  <input
                    value={permAddr}
                    onChange={e => setPermAddr(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="font-semibold text-[#17191c] block mb-1">From Date *</label>
                  <PaintkingDatePicker
                    value={fromDate}
                    onChange={d => {
                      setFromDate(d);
                      recalcDays(d, toDate);
                    }}
                    placeholder="DD-MM-YYYY"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#17191c] block mb-1">To Date *</label>
                  <PaintkingDatePicker
                    value={toDate}
                    onChange={d => {
                      setToDate(d);
                      recalcDays(fromDate, d);
                    }}
                    placeholder="DD-MM-YYYY"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#17191c] block mb-1">Days *</label>
                  <input
                    type="number"
                    min={1}
                    value={totalDays}
                    onChange={e => setTotalDays(Math.max(1, Number(e.target.value)))}
                    required
                    className="w-full px-3 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec] font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-[#17191c] block mb-1">Reason *</label>
                <textarea
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  rows={2}
                  required
                  className="w-full px-3 py-2 rounded-[14px] bg-[#fafafb] border border-[#ececec]"
                />
              </div>

              <div className="pt-2 border-t border-[#ececec] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowApplyModal(false)}
                  className="h-8 px-3.5 rounded-full bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 px-4 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer"
                >
                  Submit Application
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
