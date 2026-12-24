import React, { useState, useMemo, useEffect } from 'react';
import {
  UserPlus,
  Search,
  CheckCircle2,
  AlertCircle,
  Camera,
  Trash2,
  Edit2,
  CreditCard,
  Eye,
  X,
  Plus,
  Download,
  Share2,
  Check,
} from 'lucide-react';
import {
  AttendanceRecord,
  Employee,
  EmployeePayType,
  EmployeePfMode,
  HrStaffProfileSummary,
} from '../../types/hrAttendanceTypes';
import { generateEmployeeIdCardPDF } from '../../services/employeeIdCardPdfService';
import { resolveLocationIdForPlant } from '../../services/geofenceService';
import { PaintkingDatePicker } from '../../components/PaintkingDatePicker';
import { formatDateDDMMYYYY } from '../../utils/pdfStandardHeader';
import { clearFormDraft, readFormDraft, writeFormDraft } from '../../utils/formDraftMemory';

interface HREmployeeDirectoryProps {
  employees: Employee[];
  attendanceRecords?: AttendanceRecord[];
  portalStaff?: HrStaffProfileSummary[];
  activePlant?: string;
  onAddEmployee: (emp: Omit<Employee, 'id' | 'faceEnrolled' | 'faceDescriptors' | 'status'>) => void;
  onUpdateEmployee?: (emp: Employee) => void;
  onDeleteEmployee?: (empId: string) => void;
  onOpenFaceEnroll: (emp: Employee) => void;
  onDeleteFaceBiometrics?: (empId: string) => void;
}

const DEPARTMENTS: Employee['department'][] = [
  'Liquid Coating',
  'Hydrographics',
  'UV Digital',
  'Injection Moulding',
  'Quality Assurance',
  'Administration',
  'HR',
  'Maintenance',
];

const PLANTS = ['Haridwar', 'Mumbai', 'Vapi', 'Vasai'];

function inferDepartmentFromRole(role: string): Employee['department'] {
  if (role === 'HR') return 'HR';
  if (role.includes('QA') || role.includes('QC') || role.includes('INSPECTOR')) return 'Quality Assurance';
  if (role === 'DIRECTOR' || role === 'PLANT_HEAD' || role === 'BILLING' || role === 'SECURITY' || role === 'STORES') {
    return 'Administration';
  }
  return 'Liquid Coating';
}

export const HREmployeeDirectory: React.FC<HREmployeeDirectoryProps> = ({
  employees,
  attendanceRecords = [],
  portalStaff = [],
  activePlant = 'ALL',
  onAddEmployee,
  onUpdateEmployee,
  onDeleteEmployee,
  onOpenFaceEnroll,
  onDeleteFaceBiometrics,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [enrollFilter, setEnrollFilter] = useState<'ALL' | 'ENROLLED' | 'PENDING'>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [copiedEnrollLink, setCopiedEnrollLink] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [viewingEmployee, setViewingEmployee] = useState<Employee | null>(null);

  const [name, setName] = useState('');
  const [designation, setDesignation] = useState('');
  const [department, setDepartment] = useState<Employee['department']>('Liquid Coating');
  const [plant, setPlant] = useState<string>(activePlant === 'ALL' ? 'Haridwar' : activePlant);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [dailyRate, setDailyRate] = useState<number>(750);
  const [payType, setPayType] = useState<EmployeePayType>('DAILY');
  const [monthlySalary, setMonthlySalary] = useState<number>(19500);
  const [otMultiplier, setOtMultiplier] = useState<number>(1.0);
  const [isOtEligible, setIsOtEligible] = useState<boolean>(true);
  const [pfEnabled, setPfEnabled] = useState<boolean>(false);
  const [pfMode, setPfMode] = useState<EmployeePfMode>('EPFO_CAP_15K');
  const [pfFixedAmount, setPfFixedAmount] = useState<number>(1800);
  const [uanNumber, setUanNumber] = useState<string>('');
  const [esicEnabled, setEsicEnabled] = useState<boolean>(false);
  const [esicNumber, setEsicNumber] = useState<string>('');
  const [ptAmount, setPtAmount] = useState<number>(0);
  const [bankName, setBankName] = useState<string>('');
  const [bankAccountNo, setBankAccountNo] = useState<string>('');
  const [bankIfsc, setBankIfsc] = useState<string>('');
  const [upiId, setUpiId] = useState<string>('');
  const [status, setStatus] = useState<Employee['status']>('ACTIVE');
  const [portalUserId, setPortalUserId] = useState<string>('');
  const [joinDate, setJoinDate] = useState(() => new Date().toISOString().split('T')[0]);

  const applyEmpDraft = (draftKey: string) => {
    const saved = readFormDraft<{
      name?: string;
      designation?: string;
      department?: Employee['department'];
      plant?: string;
      phone?: string;
      email?: string;
      dailyRate?: number;
      payType?: EmployeePayType;
      monthlySalary?: number;
      otMultiplier?: number;
      isOtEligible?: boolean;
      pfEnabled?: boolean;
      pfMode?: EmployeePfMode;
      pfFixedAmount?: number;
      uanNumber?: string;
      esicEnabled?: boolean;
      esicNumber?: string;
      ptAmount?: number;
      bankName?: string;
      bankAccountNo?: string;
      bankIfsc?: string;
      upiId?: string;
      status?: Employee['status'];
      portalUserId?: string;
      joinDate?: string;
    }>(draftKey);
    if (!saved) return;
    if (typeof saved.name === 'string') setName(saved.name);
    if (typeof saved.designation === 'string') setDesignation(saved.designation);
    if (saved.department) setDepartment(saved.department);
    if (typeof saved.plant === 'string') setPlant(saved.plant);
    if (typeof saved.phone === 'string') setPhone(saved.phone);
    if (typeof saved.email === 'string') setEmail(saved.email);
    if (typeof saved.dailyRate === 'number') setDailyRate(saved.dailyRate);
    if (saved.payType) setPayType(saved.payType);
    if (typeof saved.monthlySalary === 'number') setMonthlySalary(saved.monthlySalary);
    if (typeof saved.otMultiplier === 'number') setOtMultiplier(saved.otMultiplier);
    if (typeof saved.isOtEligible === 'boolean') setIsOtEligible(saved.isOtEligible);
    if (typeof saved.pfEnabled === 'boolean') setPfEnabled(saved.pfEnabled);
    if (saved.pfMode) setPfMode(saved.pfMode);
    if (typeof saved.pfFixedAmount === 'number') setPfFixedAmount(saved.pfFixedAmount);
    if (typeof saved.uanNumber === 'string') setUanNumber(saved.uanNumber);
    if (typeof saved.esicEnabled === 'boolean') setEsicEnabled(saved.esicEnabled);
    if (typeof saved.esicNumber === 'string') setEsicNumber(saved.esicNumber);
    if (typeof saved.ptAmount === 'number') setPtAmount(saved.ptAmount);
    if (typeof saved.bankName === 'string') setBankName(saved.bankName);
    if (typeof saved.bankAccountNo === 'string') setBankAccountNo(saved.bankAccountNo);
    if (typeof saved.bankIfsc === 'string') setBankIfsc(saved.bankIfsc);
    if (typeof saved.upiId === 'string') setUpiId(saved.upiId);
    if (saved.status) setStatus(saved.status);
    if (typeof saved.portalUserId === 'string') setPortalUserId(saved.portalUserId);
    if (typeof saved.joinDate === 'string') setJoinDate(saved.joinDate);
  };

  useEffect(() => {
    if (!isModalOpen) return;
    writeFormDraft(`hr_employee::${editingEmployee?.id || 'new'}`, {
      name,
      designation,
      department,
      plant,
      phone,
      email,
      dailyRate,
      payType,
      monthlySalary,
      otMultiplier,
      isOtEligible,
      pfEnabled,
      pfMode,
      pfFixedAmount,
      uanNumber,
      esicEnabled,
      esicNumber,
      ptAmount,
      bankName,
      bankAccountNo,
      bankIfsc,
      upiId,
      status,
      portalUserId,
      joinDate,
    });
  }, [
    isModalOpen,
    editingEmployee,
    name,
    designation,
    department,
    plant,
    phone,
    email,
    dailyRate,
    payType,
    monthlySalary,
    otMultiplier,
    isOtEligible,
    pfEnabled,
    pfMode,
    pfFixedAmount,
    uanNumber,
    esicEnabled,
    esicNumber,
    ptAmount,
    bankName,
    bankAccountNo,
    bankIfsc,
    upiId,
    status,
    portalUserId,
    joinDate,
  ]);

  const openAddModal = () => {
    setEditingEmployee(null);
    setName('');
    setDesignation('');
    setDepartment('Liquid Coating');
    setPlant(activePlant === 'ALL' ? 'Haridwar' : activePlant);
    setPhone('');
    setEmail('');
    setDailyRate(750);
    setPayType('DAILY');
    setMonthlySalary(19500);
    setOtMultiplier(1.0);
    setIsOtEligible(true);
    setPfEnabled(false);
    setPfMode('EPFO_CAP_15K');
    setPfFixedAmount(1800);
    setUanNumber('');
    setEsicEnabled(false);
    setEsicNumber('');
    setPtAmount(0);
    setBankName('');
    setBankAccountNo('');
    setBankIfsc('');
    setUpiId('');
    setStatus('ACTIVE');
    setPortalUserId('');
    setJoinDate(new Date().toISOString().split('T')[0]);
    applyEmpDraft('hr_employee::new');
    setIsModalOpen(true);
  };

  const openEditModal = (emp: Employee) => {
    setEditingEmployee(emp);
    setName(emp.name);
    setDesignation(emp.designation);
    setDepartment(emp.department);
    setPlant(emp.plant || (activePlant === 'ALL' ? 'Haridwar' : activePlant));
    setPhone(emp.phone);
    setEmail(emp.email);
    const resolvedPayType: EmployeePayType = emp.payType === 'FIXED_MONTHLY' ? 'FIXED_MONTHLY' : 'DAILY';
    const resolvedDaily = emp.dailyRate || 750;
    setDailyRate(resolvedDaily);
    setPayType(resolvedPayType);
    setMonthlySalary(emp.monthlySalary || Math.round(resolvedDaily * 26));
    setOtMultiplier(emp.otMultiplier ?? 1.0);
    setIsOtEligible(resolvedPayType === 'FIXED_MONTHLY' ? false : emp.isOtEligible !== false);
    setPfEnabled(Boolean(emp.pfEnabled));
    setPfMode(emp.pfMode || 'EPFO_CAP_15K');
    setPfFixedAmount(emp.pfFixedAmount ?? 1800);
    setUanNumber(emp.uanNumber || '');
    setEsicEnabled(Boolean(emp.esicEnabled));
    setEsicNumber(emp.esicNumber || '');
    setPtAmount(emp.ptAmount ?? 0);
    setBankName(emp.bankName || '');
    setBankAccountNo(emp.bankAccountNo || '');
    setBankIfsc(emp.bankIfsc || '');
    setUpiId(emp.upiId || '');
    setStatus(emp.status || 'ACTIVE');
    setPortalUserId(emp.portalUserId || '');
    setJoinDate(emp.joinDate || new Date().toISOString().split('T')[0]);
    applyEmpDraft(`hr_employee::${emp.id}`);
    setIsModalOpen(true);
  };

  const filteredEmployees = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return (employees || []).filter(emp => {
      if (!emp || !emp.id) return false;
      const matchesSearch =
        !q ||
        (emp.name || '').toLowerCase().includes(q) ||
        (emp.id || '').toLowerCase().includes(q) ||
        (emp.designation || '').toLowerCase().includes(q) ||
        (emp.email || '').toLowerCase().includes(q);
      const matchesDept = departmentFilter === 'ALL' || emp.department === departmentFilter;
      const matchesEnroll =
        enrollFilter === 'ALL' ||
        (enrollFilter === 'ENROLLED' && emp.faceEnrolled) ||
        (enrollFilter === 'PENDING' && !emp.faceEnrolled);
      return matchesSearch && matchesDept && matchesEnroll;
    });
  }, [employees, searchTerm, departmentFilter, enrollFilter]);

  const unlinkedPortalStaff = useMemo(() => {
    const linkedPortalIds = new Set(employees.map(e => e.portalUserId).filter(Boolean));
    const empEmails = new Set(employees.map(e => (e.email || '').toLowerCase()).filter(Boolean));
    return portalStaff.filter(
      s => s.isActive && !linkedPortalIds.has(s.id) && !empEmails.has(s.email.toLowerCase())
    );
  }, [employees, portalStaff]);

  const handleImportPortalUser = (staff: HrStaffProfileSummary) => {
    const unit = staff.plant === 'ALL' ? (activePlant === 'ALL' ? 'Haridwar' : activePlant) : staff.plant;
    onAddEmployee({
      name: staff.fullName,
      designation: staff.roleTitle || staff.role,
      department: inferDepartmentFromRole(staff.role),
      shift: 'General (09:00 - 18:00)',
      phone: '',
      email: staff.email,
      joinDate: new Date().toISOString().split('T')[0],
      dailyRate: 850,
      isOtEligible: true,
      plant: unit,
      locationId: resolveLocationIdForPlant(unit),
      portalUserId: staff.id,
      avatarUrl: staff.avatarUrl,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const resolvedDailyRate =
      payType === 'FIXED_MONTHLY'
        ? Math.round(((Number(monthlySalary) || 19500) / 26) * 100) / 100
        : Number(dailyRate) || 750;

    const payload = {
      name: name.trim(),
      designation: designation.trim() || 'Production Operator',
      department,
      shift: editingEmployee?.shift || 'General (09:00 - 18:00)',
      plant,
      locationId: resolveLocationIdForPlant(plant),
      phone: phone.trim() || '+91 98000 00000',
      email: email.trim() || `${name.toLowerCase().replace(/\s+/g, '')}@paintking.in`,
      payType,
      dailyRate: resolvedDailyRate,
      monthlySalary: payType === 'FIXED_MONTHLY' ? Number(monthlySalary) || 19500 : undefined,
      isOtEligible: payType === 'FIXED_MONTHLY' ? false : isOtEligible,
      otMultiplier: Number(otMultiplier) || 1.0,
      pfEnabled,
      pfMode,
      pfFixedAmount: pfMode === 'CUSTOM_FIXED' ? Number(pfFixedAmount) || 0 : undefined,
      uanNumber: uanNumber.trim() || undefined,
      esicEnabled,
      esicNumber: esicNumber.trim() || undefined,
      ptAmount: Number(ptAmount) || 0,
      bankName: bankName.trim() || undefined,
      bankAccountNo: bankAccountNo.trim() || undefined,
      bankIfsc: bankIfsc.trim().toUpperCase() || undefined,
      upiId: upiId.trim() || undefined,
      joinDate,
      portalUserId: portalUserId || undefined,
    };

    if (editingEmployee && onUpdateEmployee) {
      onUpdateEmployee({
        ...editingEmployee,
        ...payload,
        status,
      });
    } else {
      onAddEmployee(payload);
    }

    clearFormDraft(`hr_employee::${editingEmployee?.id || 'new'}`);
    setIsModalOpen(false);
    setEditingEmployee(null);
  };

  const totalEnrolled = employees.filter(e => e.faceEnrolled).length;

  const handleCopyEnrollLink = async () => {
    const baseUrl = window.location.origin;
    const plantParam = activePlant && activePlant !== 'ALL' ? `&plant=${encodeURIComponent(activePlant)}` : '';
    const enrollUrl = `${baseUrl}/?enroll=1${plantParam}`;
    try {
      await navigator.clipboard.writeText(enrollUrl);
      setCopiedEnrollLink(true);
      setTimeout(() => setCopiedEnrollLink(false), 2500);
    } catch {
      window.prompt('Copy Employee Self-Enrollment Link:', enrollUrl);
    }
  };

  return (
    <div className="space-y-3">
      {/* Compact Header & Toolbar */}
      <div className="bg-white p-3 sm:p-4 rounded-[20px] border border-[#ececec] shadow-2xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm sm:text-base font-serif text-[#17191c]">Employee Master</h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
              {employees.length} Staff • {totalEnrolled} Face OK
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopyEnrollLink()}
              className={`h-8 px-3 rounded-full border text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 active:scale-95 ${
                copiedEnrollLink
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border-[#dcdfe4]'
              }`}
              title="Copy shareable onboarding link for WhatsApp / SMS"
            >
              {copiedEnrollLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5 text-[#c09748]" />}
              <span>{copiedEnrollLink ? 'Link Copied' : 'Enroll Link'}</span>
            </button>
            {unlinkedPortalStaff.length > 0 && (
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 active:scale-95"
              >
                <Download className="w-3.5 h-3.5 text-[#c09748]" />
                <span>Sync Users ({unlinkedPortalStaff.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={openAddModal}
              className="h-8 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
            >
              <UserPlus size={14} />
              <span>Add Employee</span>
            </button>
          </div>
        </div>

        {/* Filter Row */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="sm:col-span-5 relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#979799]" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Search ID, name, role..."
              className="w-full h-8 pl-8 pr-3 text-xs bg-[#fafafb] border border-[#ececec] rounded-full text-[#17191c] focus:outline-none focus:border-[#c09748] focus:bg-white"
            />
          </div>

          <div className="sm:col-span-4">
            <select
              value={departmentFilter}
              onChange={e => setDepartmentFilter(e.target.value)}
              className="w-full h-8 px-3 text-xs bg-[#fafafb] border border-[#ececec] rounded-full text-[#17191c] focus:outline-none focus:border-[#c09748] cursor-pointer"
            >
              <option value="ALL">All Departments</option>
              {DEPARTMENTS.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3 flex gap-1 p-0.5 bg-[#fafafb] border border-[#ececec] rounded-full">
            {(['ALL', 'ENROLLED', 'PENDING'] as const).map(f => (
              <button
                key={f}
                type="button"
                onClick={() => setEnrollFilter(f)}
                className={`flex-1 h-7 text-[11px] font-semibold rounded-full transition cursor-pointer ${
                  enrollFilter === f
                    ? f === 'PENDING'
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]'
                    : 'text-[#777b86] hover:text-[#17191c]'
                }`}
              >
                {f === 'ALL' ? 'All' : f === 'ENROLLED' ? 'Face OK' : 'Pending'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Desktop 4-Column Table */}
      <div className="hidden md:block bg-white rounded-[20px] border border-[#ececec] shadow-2xs overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#f2f2f3] border-b border-[#dcdfe4] text-[11px] font-semibold text-[#17191c] uppercase tracking-wider">
              <th className="py-2.5 px-3.5">Employee &amp; ID</th>
              <th className="py-2.5 px-3">Department &amp; Role</th>
              <th className="py-2.5 px-3">Rate &amp; Biometric</th>
              <th className="py-2.5 px-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ececec] text-xs">
            {filteredEmployees.map(emp => (
              <tr key={emp.id} className="hover:bg-[#fafafb] transition-colors">
                <td className="py-2.5 px-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-full overflow-hidden bg-[#faf3e0] border border-[#f4e5be] flex items-center justify-center shrink-0">
                      {emp.avatarUrl ? (
                        <img src={emp.avatarUrl} alt={emp.name} className="h-full w-full object-cover" />
                      ) : (
                        <span className="text-[11px] font-bold text-[#8a6521]">
                          {emp.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-[#17191c] truncate">{emp.name}</div>
                      <div className="text-[10.5px] font-mono text-[#777b86]">
                        {emp.id} • {emp.plant || 'Haridwar'}
                      </div>
                    </div>
                  </div>
                </td>

                <td className="py-2.5 px-3">
                  <div className="font-medium text-[#17191c]">{emp.department}</div>
                  <div className="text-[10.5px] text-[#777b86] truncate max-w-[200px]">
                    {emp.designation}
                  </div>
                </td>

                <td className="py-2.5 px-3">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#17191c]">
                      {emp.payType === 'FIXED_MONTHLY'
                        ? `₹${(emp.monthlySalary || Math.round((emp.dailyRate || 750) * 26)).toLocaleString('en-IN')}/m`
                        : `₹${emp.dailyRate || 750}/d`}
                    </span>
                    {emp.faceEnrolled ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]">
                        <CheckCircle2 size={11} />
                        <span>Face OK</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                        <AlertCircle size={11} />
                        <span>Pending</span>
                      </span>
                    )}
                  </div>
                </td>

                <td className="py-2.5 px-3.5 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setViewingEmployee(emp)}
                      className="h-7 px-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      title="View Profile"
                    >
                      <Eye size={12} />
                      <span>Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => generateEmployeeIdCardPDF(emp)}
                      className="h-7 w-7 rounded-full text-[#8a6521] hover:bg-[#faf3e0] border border-[#f4e5be] inline-flex items-center justify-center cursor-pointer"
                      title="Download ID Card PDF"
                    >
                      <CreditCard size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenFaceEnroll(emp)}
                      className={`h-7 px-2.5 rounded-full text-[11px] font-semibold border inline-flex items-center gap-1 cursor-pointer ${
                        emp.faceEnrolled
                          ? 'bg-white hover:bg-[#fafafb] text-[#17191c] border-[#dcdfe4]'
                          : 'bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border-[#f4e5be]'
                      }`}
                      title="Enroll / Re-scan Face"
                    >
                      <Camera size={12} />
                      <span>{emp.faceEnrolled ? 'Re-Scan' : 'Enroll'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(emp)}
                      className="h-7 w-7 rounded-full text-[#777b86] hover:text-[#17191c] hover:bg-[#f2f2f3] border border-[#dcdfe4] inline-flex items-center justify-center cursor-pointer"
                      title="Edit Profile"
                    >
                      <Edit2 size={12} />
                    </button>
                    {onDeleteEmployee && (
                      <button
                        type="button"
                        onClick={() => onDeleteEmployee(emp.id)}
                        className="h-7 w-7 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer transition active:scale-95"
                        title="Super Admin Permanent Delete Employee"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}

            {filteredEmployees.length === 0 && (
              <tr>
                <td colSpan={4} className="py-10 text-center text-xs text-[#777b86]">
                  No employees found. Click <strong>Add Employee</strong> or <strong>Sync Users</strong>.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile 3-Row Cards (<768px) */}
      <div className="md:hidden space-y-2">
        {filteredEmployees.map(emp => (
          <div
            key={emp.id}
            className="bg-[#fafafb] rounded-[18px] border border-[#ececec] p-3.5 space-y-2 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-[#17191c] truncate">{emp.name}</div>
                <div className="text-[10.5px] font-mono text-[#777b86]">
                  {emp.id} • {emp.plant || 'Haridwar'}
                </div>
              </div>
              {emp.faceEnrolled ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shrink-0">
                  Face OK
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                  Pending
                </span>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#777b86]">
              <span>{emp.department} • {emp.designation}</span>
              <span className="font-mono font-bold text-[#17191c]">₹{emp.dailyRate || 750}/d</span>
            </div>

            <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-[#ececec]">
              <button
                type="button"
                onClick={() => setViewingEmployee(emp)}
                className="h-7 px-2.5 rounded-full bg-white border border-[#dcdfe4] text-[11px] font-semibold text-[#17191c] inline-flex items-center gap-1 cursor-pointer"
              >
                <Eye size={12} />
                <span>Profile</span>
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => generateEmployeeIdCardPDF(emp)}
                  className="h-7 w-7 rounded-full bg-white border border-[#f4e5be] text-[#8a6521] inline-flex items-center justify-center cursor-pointer"
                >
                  <CreditCard size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(emp)}
                  className="h-7 w-7 rounded-full bg-white border border-[#dcdfe4] text-[#777b86] inline-flex items-center justify-center cursor-pointer"
                >
                  <Edit2 size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenFaceEnroll(emp)}
                  className="h-7 px-2.5 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Camera size={12} />
                  <span>{emp.faceEnrolled ? 'Scan' : 'Enroll'}</span>
                </button>
                {onDeleteEmployee && (
                  <button
                    type="button"
                    onClick={() => onDeleteEmployee(emp.id)}
                    className="h-7 w-7 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer transition active:scale-95"
                    title="Super Admin Permanent Delete Employee"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}

        {filteredEmployees.length === 0 && (
          <div className="p-8 text-center bg-white rounded-[18px] border border-dashed border-[#dcdfe4] text-xs text-[#777b86]">
            No employees found.
          </div>
        )}
      </div>

      {/* EMPLOYEE PROFILE DETAILS MODAL */}
      {viewingEmployee && (
        <div
          className="fixed inset-0 z-50 bg-[#17191c]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div
            className="bg-white rounded-[24px] border border-[#ececec] shadow-xl w-full max-w-lg overflow-hidden"
          >
            <div className="p-4 border-b border-[#ececec] bg-[#fafafb] flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-full overflow-hidden bg-[#faf3e0] border border-[#f4e5be] flex items-center justify-center shrink-0">
                  {viewingEmployee.avatarUrl ? (
                    <img src={viewingEmployee.avatarUrl} alt={viewingEmployee.name} className="h-full w-full object-cover" />
                  ) : (
                    <span className="font-bold text-sm text-[#8a6521]">{viewingEmployee.name[0]}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-serif text-[#17191c] truncate">{viewingEmployee.name}</h3>
                  <p className="text-[11px] font-mono text-[#777b86]">
                    {viewingEmployee.id} • {viewingEmployee.plant || 'Haridwar'} • {viewingEmployee.status}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingEmployee(null)}
                className="h-8 w-8 rounded-full bg-white border border-[#ececec] flex items-center justify-center text-[#777b86] cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
                  <span className="text-[10px] font-mono uppercase text-[#777b86] block">Department</span>
                  <strong className="text-[#17191c]">{viewingEmployee.department}</strong>
                </div>
                <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
                  <span className="text-[10px] font-mono uppercase text-[#777b86] block">Designation</span>
                  <strong className="text-[#17191c]">{viewingEmployee.designation}</strong>
                </div>
                <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
                  <span className="text-[10px] font-mono uppercase text-[#777b86] block">Plant</span>
                  <strong className="text-[#17191c]">{viewingEmployee.plant || 'Haridwar'}</strong>
                </div>
                <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
                  <span className="text-[10px] font-mono uppercase text-[#777b86] block">Pay Structure</span>
                  <strong className="text-[#8a6521] font-mono">
                    {viewingEmployee.payType === 'FIXED_MONTHLY'
                      ? `Fixed ₹${(viewingEmployee.monthlySalary || 19500).toLocaleString('en-IN')}/26d`
                      : `₹${viewingEmployee.dailyRate || 750}/d • ${viewingEmployee.isOtEligible !== false ? `OT ${viewingEmployee.otMultiplier ?? 1}x` : 'No OT'}`}
                  </strong>
                </div>
                <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
                  <span className="text-[10px] font-mono uppercase text-[#777b86] block">PF / ESIC / Bank</span>
                  <span className="text-[#17191c] font-mono block truncate">
                    {viewingEmployee.pfEnabled ? 'PF ON' : 'PF OFF'} • {viewingEmployee.esicEnabled ? 'ESIC ON' : 'ESIC OFF'}
                  </span>
                  <span className="text-[10px] font-mono text-[#777b86] truncate block">
                    {viewingEmployee.bankAccountNo ? `A/C ${viewingEmployee.bankAccountNo}` : viewingEmployee.upiId || 'No Bank/UPI'}
                  </span>
                </div>
                <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
                  <span className="text-[10px] font-mono uppercase text-[#777b86] block">Phone</span>
                  <span className="text-[#17191c] font-mono">{viewingEmployee.phone || '-'}</span>
                </div>
                <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec]">
                  <span className="text-[10px] font-mono uppercase text-[#777b86] block">Email / Joined</span>
                  <span className="text-[#17191c] truncate block">{viewingEmployee.email || '-'}</span>
                  <span className="text-[10px] font-mono text-[#777b86]">
                    Joined: {formatDateDDMMYYYY(viewingEmployee.joinDate)}
                  </span>
                </div>
              </div>

              <div className="p-2.5 rounded-[14px] bg-[#faf7ed] border border-[#f4e5be] flex items-center justify-between">
                <span className="font-mono text-[11px] text-[#8a6521]">
                  Punches Logged: <strong>{attendanceRecords.filter(r => r.employeeId === viewingEmployee.id).length}</strong>
                </span>
                {viewingEmployee.faceEnrolled && onDeleteFaceBiometrics && (
                  <button
                    type="button"
                    onClick={() => {
                      void onDeleteFaceBiometrics(viewingEmployee.id);
                      setViewingEmployee(null);
                    }}
                    className="h-6 px-2.5 rounded-full bg-white text-rose-700 border border-rose-200 text-[10.5px] font-semibold cursor-pointer"
                  >
                    Revoke Biometrics
                  </button>
                )}
              </div>
            </div>

            <div className="p-3 bg-[#fafafb] border-t border-[#ececec] flex flex-wrap items-center justify-between gap-2">
              {onDeleteEmployee ? (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteEmployee(viewingEmployee.id);
                    setViewingEmployee(null);
                  }}
                  className="h-8 px-3 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 size={13} />
                  <span>Delete</span>
                </button>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const emp = viewingEmployee;
                    setViewingEmployee(null);
                    openEditModal(emp);
                  }}
                  className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer"
                >
                  Edit Profile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const emp = viewingEmployee;
                    setViewingEmployee(null);
                    onOpenFaceEnroll(emp);
                  }}
                  className="h-8 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer"
                >
                  {viewingEmployee.faceEnrolled ? 'Re-Scan Face' : 'Enroll Face'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SYNC PORTAL USERS MODAL */}
      {showImportModal && (
        <div
          className="fixed inset-0 z-50 bg-[#17191c]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div
            className="bg-white rounded-[24px] border border-[#ececec] shadow-xl w-full max-w-lg overflow-hidden"
          >
            <div className="p-4 border-b border-[#ececec] bg-[#fafafb] flex items-center justify-between">
              <div>
                <h3 className="text-base font-serif text-[#17191c]">Sync Portal Accounts</h3>
                <p className="text-[11px] text-[#777b86]">
                  Create live HR Employee profiles from registered Supabase staff accounts
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="h-8 w-8 rounded-full bg-white border border-[#ececec] flex items-center justify-center text-[#777b86] cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            <div className="p-4 max-h-80 overflow-y-auto space-y-2">
              {unlinkedPortalStaff.length === 0 ? (
                <div className="p-4 text-center text-xs text-[#777b86]">All portal accounts are already synced.</div>
              ) : (
                unlinkedPortalStaff.map(st => (
                  <div
                    key={st.id}
                    className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#17191c] truncate">{st.fullName}</div>
                      <div className="text-[10.5px] font-mono text-[#777b86] truncate">
                        {st.email} • {st.roleTitle} • {st.plant}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleImportPortalUser(st)}
                      className="h-7 px-3 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      + Add
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT EMPLOYEE MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#17191c]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-[24px] border border-[#ececec] shadow-xl w-full max-w-lg overflow-hidden my-auto">
            <div className="p-4 border-b border-[#ececec] flex items-center justify-between bg-[#fafafb]">
              <h3 className="text-base font-serif text-[#17191c]">
                {editingEmployee ? `Edit: ${editingEmployee.name}` : 'Add Employee'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="h-8 w-8 rounded-full flex items-center justify-center bg-white border border-[#ececec] text-[#777b86] cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 space-y-3 text-xs max-h-[78vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="e.g. Ramesh Kumar"
                    className="w-full px-3 py-2 text-xs bg-[#fafafb] border border-[#ececec] rounded-[14px] text-[#17191c] focus:outline-none focus:border-[#c09748] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Designation *</label>
                  <input
                    type="text"
                    required
                    value={designation}
                    onChange={e => setDesignation(e.target.value)}
                    placeholder="e.g. Sr. Spray Painter"
                    className="w-full px-3 py-2 text-xs bg-[#fafafb] border border-[#ececec] rounded-[14px] text-[#17191c] focus:outline-none focus:border-[#c09748] focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Department *</label>
                  <select
                    value={department}
                    onChange={e => setDepartment(e.target.value as Employee['department'])}
                    className="w-full px-2.5 py-2 text-xs bg-[#fafafb] border border-[#ececec] rounded-[14px] text-[#17191c] focus:outline-none focus:border-[#c09748]"
                  >
                    {DEPARTMENTS.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Unit / Plant *</label>
                  <select
                    value={plant}
                    onChange={e => setPlant(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-[#fafafb] border border-[#ececec] rounded-[14px] text-[#17191c] focus:outline-none focus:border-[#c09748]"
                  >
                    {PLANTS.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Join Date *</label>
                  <PaintkingDatePicker
                    value={joinDate}
                    onChange={setJoinDate}
                    placeholder="DD-MM-YYYY"
                  />
                </div>
              </div>

              {/* Pay Type & Salary Fields */}
              <div className="p-3 rounded-[16px] bg-[#fafafb] border border-[#ececec] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-[#17191c]">Pay Structure *</label>
                  <div className="flex gap-1 bg-white p-0.5 rounded-full border border-[#ececec]">
                    <button
                      type="button"
                      onClick={() => {
                        setPayType('DAILY');
                        setIsOtEligible(true);
                      }}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                        payType === 'DAILY'
                          ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]'
                          : 'text-[#777b86]'
                      }`}
                    >
                      Daily + OT
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPayType('FIXED_MONTHLY');
                        setIsOtEligible(false);
                      }}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                        payType === 'FIXED_MONTHLY'
                          ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]'
                          : 'text-[#777b86]'
                      }`}
                    >
                      Fixed Monthly (26d)
                    </button>
                  </div>
                </div>

                {payType === 'FIXED_MONTHLY' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Monthly Salary (₹) *</label>
                      <input
                        type="number"
                        min="2600"
                        step="100"
                        value={monthlySalary}
                        onChange={e => setMonthlySalary(Number(e.target.value))}
                        className="w-full px-3 py-2 text-xs bg-white border border-[#ececec] rounded-[12px] text-[#17191c] font-mono font-bold focus:outline-none focus:border-[#c09748]"
                      />
                    </div>
                    <div className="p-2 rounded-[12px] bg-[#faf7ed] border border-[#f4e5be] flex flex-col justify-center">
                      <span className="text-[10px] font-mono text-[#8a6521] uppercase">26-Day Rate (No OT)</span>
                      <strong className="font-mono text-[#17191c]">
                        ₹{Math.round((Number(monthlySalary) || 0) / 26).toLocaleString('en-IN')} / worked day
                      </strong>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Daily Rate (₹) *</label>
                      <input
                        type="number"
                        min="100"
                        step="50"
                        value={dailyRate}
                        onChange={e => setDailyRate(Number(e.target.value))}
                        className="w-full px-3 py-2 text-xs bg-white border border-[#ececec] rounded-[12px] text-[#17191c] font-mono font-bold focus:outline-none focus:border-[#c09748]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#17191c] mb-1">OT Rate Multiplier</label>
                      <select
                        value={otMultiplier}
                        onChange={e => setOtMultiplier(Number(e.target.value))}
                        className="w-full px-2.5 py-2 text-xs bg-white border border-[#ececec] rounded-[12px] text-[#17191c] font-mono focus:outline-none focus:border-[#c09748]"
                      >
                        <option value={1.0}>1.0x (Standard Hourly)</option>
                        <option value={1.25}>1.25x</option>
                        <option value={1.5}>1.5x (Factory OT)</option>
                        <option value={2.0}>2.0x (Double OT)</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Phone</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    placeholder="+91 95945 91313"
                    className="w-full px-3 py-2 text-xs bg-[#fafafb] border border-[#ececec] rounded-[14px] text-[#17191c] focus:outline-none focus:border-[#c09748]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="staff@paintking.in"
                    className="w-full px-3 py-2 text-xs bg-[#fafafb] border border-[#ececec] rounded-[14px] text-[#17191c] focus:outline-none focus:border-[#c09748]"
                  />
                </div>
              </div>

              {editingEmployee && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#17191c] mb-1">Status</label>
                  <select
                    value={status}
                    onChange={e => setStatus(e.target.value as Employee['status'])}
                    className="w-full px-2.5 py-2 text-xs bg-[#fafafb] border border-[#ececec] rounded-[14px] text-[#17191c]"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="ON_LEAVE">ON_LEAVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
              )}

              {payType === 'DAILY' && (
                <div className="p-2.5 rounded-[14px] bg-[#fafafb] border border-[#ececec] flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-[#17191c]">Overtime (OT) Eligible</span>
                    <span className="text-[10.5px] text-[#777b86] block font-mono">
                      {isOtEligible ? `Auto OT beyond duty hours (${otMultiplier}x)` : 'OT disabled'}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={isOtEligible}
                    onChange={e => setIsOtEligible(e.target.checked)}
                    className="h-4 w-4 accent-[#c09748] cursor-pointer"
                  />
                </div>
              )}

              {/* Statutory PF / ESIC / PT & Bank Payout Profile */}
              <div className="p-3 rounded-[16px] bg-[#fafafb] border border-[#ececec] space-y-2.5">
                <span className="text-[10.5px] font-mono font-bold uppercase text-[#8a6521] block">
                  PF / ESIC / PT &amp; Bank Details
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="flex items-center justify-between p-2 rounded-[12px] bg-white border border-[#ececec] cursor-pointer">
                    <span className="font-semibold text-[#17191c]">PF Deduction</span>
                    <input
                      type="checkbox"
                      checked={pfEnabled}
                      onChange={e => setPfEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#c09748] cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between p-2 rounded-[12px] bg-white border border-[#ececec] cursor-pointer">
                    <span className="font-semibold text-[#17191c]">ESIC (0.75% ≤21k)</span>
                    <input
                      type="checkbox"
                      checked={esicEnabled}
                      onChange={e => setEsicEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#c09748] cursor-pointer"
                    />
                  </label>
                </div>

                {pfEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10.5px] font-semibold text-[#17191c] mb-1">PF Rule</label>
                      <select
                        value={pfMode}
                        onChange={e => setPfMode(e.target.value as EmployeePfMode)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#ececec] rounded-[10px]"
                      >
                        <option value="EPFO_CAP_15K">12% Capped ₹15k (Max ₹1,800)</option>
                        <option value="UNCAPPED_12_PCT">12% Uncapped Full Basic</option>
                        <option value="CUSTOM_FIXED">Custom Fixed ₹ / month</option>
                      </select>
                    </div>
                    {pfMode === 'CUSTOM_FIXED' ? (
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#17191c] mb-1">Fixed PF ₹</label>
                        <input
                          type="number"
                          value={pfFixedAmount}
                          onChange={e => setPfFixedAmount(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#ececec] rounded-[10px] font-mono"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#17191c] mb-1">UAN Number</label>
                        <input
                          type="text"
                          value={uanNumber}
                          onChange={e => setUanNumber(e.target.value)}
                          placeholder="12-digit UAN"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#ececec] rounded-[10px] font-mono"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10.5px] font-semibold text-[#17191c] mb-1">PT Ded. (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={ptAmount}
                      onChange={e => setPtAmount(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#ececec] rounded-[10px] font-mono"
                    />
                  </div>
                  {esicEnabled && (
                    <div className="sm:col-span-2">
                      <label className="block text-[10.5px] font-semibold text-[#17191c] mb-1">ESIC IP No.</label>
                      <input
                        type="text"
                        value={esicNumber}
                        onChange={e => setEsicNumber(e.target.value)}
                        placeholder="10-digit IP"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#ececec] rounded-[10px] font-mono"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={bankName}
                    onChange={e => setBankName(e.target.value)}
                    placeholder="Bank Name (e.g. HDFC / SBI)"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#ececec] rounded-[10px]"
                  />
                  <input
                    type="text"
                    value={bankAccountNo}
                    onChange={e => setBankAccountNo(e.target.value)}
                    placeholder="Bank Account Number"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#ececec] rounded-[10px] font-mono"
                  />
                  <input
                    type="text"
                    value={bankIfsc}
                    onChange={e => setBankIfsc(e.target.value)}
                    placeholder="IFSC Code"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#ececec] rounded-[10px] font-mono uppercase"
                  />
                  <input
                    type="text"
                    value={upiId}
                    onChange={e => setUpiId(e.target.value)}
                    placeholder="UPI ID (Optional)"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#ececec] rounded-[10px]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#ececec] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="h-8 px-3.5 rounded-full bg-[#f2f2f3] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 px-4 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Plus size={13} />
                  <span>{editingEmployee ? 'Save Changes' : 'Register Employee'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
