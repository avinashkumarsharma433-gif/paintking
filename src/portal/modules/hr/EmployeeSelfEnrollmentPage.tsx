import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CloudUpload,
  CreditCard,
  Glasses,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  AlertCircle,
  ArrowRight,
  Building2,
} from 'lucide-react';
import { Employee } from '../../types/hrAttendanceTypes';
import { HREnrollFaceModal } from './HREnrollFaceModal';
import { compressStaffAvatar } from '../../utils/imageCompression';
import {
  checkDuplicateFaceOnServer,
  submitEmployeeSelfEnrollment,
  SelfEnrollmentResult,
} from '../../services/hrSupabaseService';
import {
  HEAD_OFFICE_LOCATION_ID,
  getVerifiedDeviceLocation,
  isMobileBrowserDevice,
  resolveLocationIdForPlant,
} from '../../services/geofenceService';
import { generateEmployeeIdCardPDF } from '../../services/employeeIdCardPdfService';
import { getLocalIsoDate } from '../../types/portalTypes';

interface EmployeeSelfEnrollmentPageProps {
  onBackToWebsite?: () => void;
}

type EnrollmentPhase = 'details' | 'face_scan' | 'saving' | 'success';

const DEFAULT_DEPARTMENT: Employee['department'] = 'Liquid Coating';
const DEFAULT_SHIFT: Employee['shift'] = 'General (09:00 - 18:00)';
const PLANTS = ['Haridwar', 'Mumbai', 'Vapi', 'Vasai'] as const;

const getInitialPlantFromUrl = (): string => {
  try {
    const param = new URLSearchParams(window.location.search).get('plant');
    if (param && PLANTS.some(p => p.toLowerCase() === param.toLowerCase())) {
      return PLANTS.find(p => p.toLowerCase() === param.toLowerCase()) || 'Haridwar';
    }
  } catch {
    // ignore URL parse error
  }
  return 'Haridwar';
};

export const EmployeeSelfEnrollmentPage: React.FC<EmployeeSelfEnrollmentPageProps> = ({
  onBackToWebsite,
}) => {
  const [phase, setPhase] = useState<EnrollmentPhase>('details');
  const [name, setName] = useState('');
  const [designation, setDesignation] = useState('');
  const [plant, setPlant] = useState<string>(getInitialPlantFromUrl);
  const [phone, setPhone] = useState('');
  const [wearsGlasses, setWearsGlasses] = useState(false);

  const [isMobileDevice] = useState<boolean>(() => isMobileBrowserDevice());
  const [isCheckingLocation, setIsCheckingLocation] = useState<boolean>(isMobileDevice);
  const [isLocationVerified, setIsLocationVerified] = useState<boolean>(!isMobileDevice);
  const [locationDistanceMeters, setLocationDistanceMeters] = useState<number | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveStageText, setSaveStageText] = useState<string>('Preparing upload...');
  const [isFaceModalOpen, setIsFaceModalOpen] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const [capturedBiometrics, setCapturedBiometrics] = useState<{
    descriptors: number[][];
    avatarDataUrl: string;
  } | null>(null);

  const [savedEmployee, setSavedEmployee] = useState<SelfEnrollmentResult | null>(null);

  const draftEmployee: Employee = useMemo(
    () => ({
      id: 'PK-SELF-ENROLL',
      name: name.trim() || 'New Employee',
      designation: designation.trim() || 'Production Staff',
      department: DEFAULT_DEPARTMENT,
      shift: DEFAULT_SHIFT,
      plant,
      locationId: resolveLocationIdForPlant(plant),
      phone: phone.trim(),
      email: '',
      joinDate: getLocalIsoDate(),
      wearsGlasses,
      faceEnrolled: false,
      status: 'ACTIVE',
    }),
    [name, designation, plant, phone, wearsGlasses]
  );

  const persistEnrollment = async (descriptors: number[][], avatarDataUrl: string) => {
    setPhase('saving');
    setSaveError(null);

    try {
      setSaveStageText('Optimizing 500×500 profile photo & saving to Supabase...');
      const standardizedAvatarDataUrl = await compressStaffAvatar(avatarDataUrl, 500, 0.85);

      const dimensions: 128 | 512 = descriptors[0]?.length === 512 ? 512 : 128;
      const result = await submitEmployeeSelfEnrollment({
        name: name.trim(),
        designation: designation.trim(),
        department: DEFAULT_DEPARTMENT,
        shift: DEFAULT_SHIFT,
        phone: phone.trim(),
        email: '',
        joinDate: getLocalIsoDate(),
        plant,
        avatarUrl: standardizedAvatarDataUrl,
        faceDescriptors: descriptors,
        embeddingDimensions: dimensions,
        wearsGlasses,
      });

      setSavedEmployee(result);
      setPhase('success');
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Could not save enrollment. Please check internet connection and retry.'
      );
    }
  };

  const verifyHeadOfficeGps = async (forceFresh = false): Promise<boolean> => {
    if (!isMobileDevice) {
      setIsLocationVerified(true);
      setLocationError(null);
      return true;
    }
    setIsCheckingLocation(true);
    setLocationError(null);
    const res = await getVerifiedDeviceLocation(HEAD_OFFICE_LOCATION_ID, false, forceFresh);
    setLocationDistanceMeters(res.stamp.distanceToHQ);
    const verified = Boolean(res.stamp.isHQVerified && !res.error);
    setIsLocationVerified(verified);
    if (!verified) {
      setLocationError(
        res.error ||
          `You are ${res.stamp.distanceToHQ}m away from PaintKing Head Office (Max 20m allowed on Mobile).`
      );
    }
    setIsCheckingLocation(false);
    return verified;
  };

  useEffect(() => {
    void verifyHeadOfficeGps(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDetailsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const digits = phone.replace(/\D/g, '');
    if (!name.trim()) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!designation.trim()) {
      setFormError('Please enter your designation or role.');
      return;
    }
    if (digits.length < 10) {
      setFormError('Please enter a valid 10-digit mobile number.');
      return;
    }

    if (isMobileDevice) {
      const ok = await verifyHeadOfficeGps(true);
      if (!ok) {
        setFormError(
          'Location Verification Mandatory: Please stand within 20m of PaintKing Head Office to start mobile face enrollment.'
        );
        return;
      }
    }

    setPhase('face_scan');
    setIsFaceModalOpen(true);
  };

  const handleFaceCaptured = (
    _empId: string,
    descriptors: number[][],
    avatarDataUrl?: string
  ) => {
    if (!avatarDataUrl) {
      setPhase('details');
      setFormError('Profile photo capture missing. Please retry face enrollment.');
      return;
    }
    setCapturedBiometrics({ descriptors, avatarDataUrl });
    void persistEnrollment(descriptors, avatarDataUrl);
  };

  const handleRetrySave = () => {
    if (!capturedBiometrics) {
      setPhase('face_scan');
      setIsFaceModalOpen(true);
      return;
    }
    void persistEnrollment(capturedBiometrics.descriptors, capturedBiometrics.avatarDataUrl);
  };

  const handleDownloadIdCard = async () => {
    if (!savedEmployee) return;
    setIsGeneratingPdf(true);
    try {
      const empForPdf: Employee = {
        id: savedEmployee.id,
        name: savedEmployee.name,
        designation: savedEmployee.designation,
        department: (savedEmployee.department as Employee['department']) || DEFAULT_DEPARTMENT,
        shift: (savedEmployee.shift as Employee['shift']) || DEFAULT_SHIFT,
        phone: phone.trim(),
        email: '',
        joinDate: savedEmployee.joinDate || getLocalIsoDate(),
        plant: savedEmployee.plant || plant,
        locationId: resolveLocationIdForPlant(savedEmployee.plant || plant),
        avatarUrl: savedEmployee.avatarUrl,
        faceEnrolled: true,
        status: 'ACTIVE',
        wearsGlasses,
      };
      await generateEmployeeIdCardPDF(empForPdf);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleReset = () => {
    setName('');
    setDesignation('');
    setPhone('');
    setWearsGlasses(false);
    setFormError(null);
    setSaveError(null);
    setCapturedBiometrics(null);
    setSavedEmployee(null);
    setPhase('details');
  };

  const currentStepIdx = phase === 'details' ? 1 : phase === 'success' ? 3 : 2;

  return (
    <div className="min-h-screen bg-[#fafafb] text-[#17191c] flex flex-col">
      {/* Compact Brand Header */}
      <header className="bg-white border-b border-[#ececec] px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo.png"
              alt="PaintKing"
              className="h-8 w-auto object-contain"
              onError={e => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#c09748]">
                PaintKing HR Onboarding
              </p>
              <h1 className="text-sm sm:text-base font-serif text-[#17191c]">
                Employee Self-Enrollment
              </h1>
            </div>
          </div>
          {onBackToWebsite && (
            <button
              type="button"
              onClick={onBackToWebsite}
              className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer active:scale-95"
            >
              Website
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 px-4 py-5 sm:py-8">
        <div className="max-w-2xl mx-auto space-y-4">
          {/* Connected Pill Stepper */}
          <div className="bg-white border border-[#ececec] rounded-[20px] p-2.5 sm:p-3 flex items-center justify-between gap-2 shadow-2xs">
            {[
              { step: 1, label: 'Basic Details' },
              { step: 2, label: 'Face & Photo' },
              { step: 3, label: 'Verified' },
            ].map(item => {
              const isDone = currentStepIdx > item.step || phase === 'success';
              const isActive = currentStepIdx === item.step && phase !== 'success';
              return (
                <div
                  key={item.step}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-full text-[11px] font-semibold transition ${
                    isActive
                      ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]'
                      : isDone
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-[#fafafb] text-[#777b86] border border-[#ececec]'
                  }`}
                >
                  {isDone ? <CheckCircle2 size={13} /> : <span className="font-mono">{item.step}.</span>}
                  <span className="truncate">{item.label}</span>
                </div>
              );
            })}
          </div>

          {/* Step 1: Details Form */}
          {phase === 'details' && (
            <form
              onSubmit={handleDetailsSubmit}
              className="bg-white border border-[#ececec] rounded-[24px] p-4 sm:p-6 shadow-2xs space-y-4"
            >
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#f2f2f3]">
                <div>
                  <h2 className="text-base sm:text-lg font-serif text-[#17191c]">
                    Enter Your Profile Details
                  </h2>
                  <p className="text-xs text-[#777b86] mt-0.5">
                    After submitting, your camera will open for 7-pose guided biometric capture &amp; profile photo.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] text-[10px] font-semibold shrink-0">
                  Step 1 of 2
                </span>
              </div>

              {isMobileDevice ? (
                <div
                  className={`p-3 rounded-[16px] border flex flex-wrap items-center justify-between gap-2 text-xs ${
                    isLocationVerified
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <MapPin size={15} className="shrink-0" />
                    <span className="font-medium">
                      {isCheckingLocation
                        ? 'Checking Mobile GPS (within 20m of PaintKing Head Office)...'
                        : isLocationVerified
                        ? `Head Office Location Verified (${locationDistanceMeters ?? 0}m / 20m)`
                        : locationError || 'Location mandatory: Be within 20m of PaintKing Head Office'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void verifyHeadOfficeGps(true)}
                    disabled={isCheckingLocation}
                    className="h-7 px-3 rounded-full bg-white border border-current/25 text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1 shrink-0 active:scale-95 disabled:opacity-60"
                  >
                    <RefreshCw size={11} className={isCheckingLocation ? 'animate-spin' : ''} />
                    <span>Verify GPS</span>
                  </button>
                </div>
              ) : (
                <div className="p-2.5 rounded-[16px] bg-[#fafafb] border border-[#ececec] flex items-center gap-2 text-[11px] text-[#777b86]">
                  <MapPin size={13} className="text-[#c09748] shrink-0" />
                  <span>Company Desktop Computer detected — GPS location check not required on PC.</span>
                </div>
              )}

              {formError && (
                <div className="flex items-center gap-2 p-3 rounded-[16px] bg-red-50 border border-red-200 text-red-700 text-xs">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#17191c] mb-1">
                    Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="e.g. Rajesh Kumar"
                    className="w-full h-10 px-3.5 text-sm bg-[#fafafb] border border-[#dcdfe4] rounded-[16px] text-[#17191c] focus:outline-none focus:border-[#c09748] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#17191c] mb-1">
                    Designation / Role <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={designation}
                    onChange={e => setDesignation(e.target.value)}
                    placeholder="e.g. Spray Painter / QC Inspector"
                    className="w-full h-10 px-3.5 text-sm bg-[#fafafb] border border-[#dcdfe4] rounded-[16px] text-[#17191c] focus:outline-none focus:border-[#c09748] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#17191c] mb-1">
                    Plant / Unit
                  </label>
                  <select
                    value={plant}
                    onChange={e => setPlant(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-[#fafafb] border border-[#dcdfe4] rounded-[16px] text-[#17191c] focus:outline-none focus:border-[#c09748] cursor-pointer"
                  >
                    {PLANTS.map(p => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#17191c] mb-1">
                    Mobile Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="w-full h-10 px-3.5 text-sm bg-[#fafafb] border border-[#dcdfe4] rounded-[16px] text-[#17191c] focus:outline-none focus:border-[#c09748] focus:bg-white"
                  />
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 p-3 rounded-[16px] bg-[#fafafb] border border-[#ececec] cursor-pointer">
                <span className="flex items-center gap-2 text-xs font-medium text-[#17191c]">
                  <Glasses size={15} className="text-[#c09748]" />
                  <span>I regularly wear spectacles / safety glasses on duty</span>
                </span>
                <input
                  type="checkbox"
                  checked={wearsGlasses}
                  onChange={e => setWearsGlasses(e.target.checked)}
                  className="h-4 w-4 accent-[#c09748] cursor-pointer"
                />
              </label>

              <div className="pt-2 flex items-center justify-end">
                <button
                  type="submit"
                  disabled={isCheckingLocation}
                  className="h-10 px-5 rounded-full bg-[#c09748] hover:bg-[#a97e35] text-white text-xs sm:text-sm font-semibold shadow-2xs transition cursor-pointer inline-flex items-center gap-2 active:scale-95 disabled:opacity-60"
                >
                  {isCheckingLocation ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />}
                  <span>{isCheckingLocation ? 'Verifying Location...' : 'Start Face Enrollment'}</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </form>
          )}

          {/* Step 2: Face Scan Launch / Resume Card */}
          {phase === 'face_scan' && (
            <div className="bg-white border border-[#ececec] rounded-[24px] p-5 sm:p-7 text-center space-y-4 shadow-2xs">
              <div className="w-12 h-12 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] mx-auto flex items-center justify-center">
                <Camera size={22} />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-serif text-[#17191c]">
                  Face Enrollment & Photo Capture
                </h2>
                <p className="text-xs text-[#777b86] mt-1 max-w-md mx-auto">
                  Look directly into the camera for Step 1 to generate your profile photo, then follow the guided angle prompts.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPhase('details')}
                  className="h-9 px-4 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer active:scale-95"
                >
                  Edit Details
                </button>
                <button
                  type="button"
                  onClick={() => setIsFaceModalOpen(true)}
                  className="h-9 px-5 rounded-full bg-[#c09748] hover:bg-[#a97e35] text-white text-xs font-semibold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                >
                  <Camera size={14} />
                  <span>Open Camera Scan</span>
                </button>
              </div>
            </div>
          )}

          {/* Step 2.5: Saving to Supabase Storage & Database */}
          {phase === 'saving' && (
            <div className="bg-white border border-[#ececec] rounded-[24px] p-6 sm:p-8 text-center space-y-4 shadow-2xs">
              {!saveError ? (
                <>
                  <div className="w-12 h-12 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#c09748] mx-auto flex items-center justify-center">
                    <Loader2 size={22} className="animate-spin" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-serif text-[#17191c]">
                      Storing Profile & Photo...
                    </h2>
                    <p className="text-xs text-[#777b86] mt-1 flex items-center justify-center gap-1.5">
                      <CloudUpload size={14} className="text-[#c09748]" />
                      <span>{saveStageText}</span>
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="w-12 h-12 rounded-full bg-red-50 border border-red-200 text-red-600 mx-auto flex items-center justify-center">
                    <AlertCircle size={22} />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-serif text-[#17191c]">
                      Enrollment Save Interrupted
                    </h2>
                    <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-[16px] p-3 mt-2 max-w-md mx-auto">
                      {saveError}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPhase('details')}
                      className="h-9 px-4 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer active:scale-95"
                    >
                      Edit Details
                    </button>
                    <button
                      type="button"
                      onClick={handleRetrySave}
                      className="h-9 px-5 rounded-full bg-[#c09748] hover:bg-[#a97e35] text-white text-xs font-semibold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                    >
                      <RefreshCw size={14} />
                      <span>Retry Upload & Save</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Step 3: Confirmed Success Card (shown ONLY after Supabase Storage + DB succeed) */}
          {phase === 'success' && savedEmployee && (
            <div className="bg-white border border-emerald-200 rounded-[24px] p-5 sm:p-7 space-y-5 shadow-2xs">
              <div className="flex flex-col sm:flex-row items-center gap-4 pb-4 border-b border-[#f2f2f3]">
                <img
                  src={savedEmployee.avatarUrl}
                  alt={savedEmployee.name}
                  className="w-20 h-20 rounded-[20px] object-cover border-2 border-[#c09748] shadow-2xs shrink-0 bg-[#fafafb]"
                />
                <div className="text-center sm:text-left space-y-1 flex-1">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                    <ShieldCheck size={12} />
                    <span>Saved to Supabase</span>
                  </span>
                  <h2 className="text-lg sm:text-xl font-serif text-[#17191c]">
                    Enrollment Complete — {savedEmployee.name}
                  </h2>
                  <p className="text-xs text-[#777b86]">
                    Employee ID:{' '}
                    <span className="font-mono font-bold text-[#8a6521]">{savedEmployee.id}</span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="bg-[#fafafb] border border-[#ececec] rounded-[16px] p-2.5">
                  <p className="text-[10px] text-[#777b86] uppercase font-semibold">Designation</p>
                  <p className="font-semibold text-[#17191c] mt-0.5 truncate">
                    {savedEmployee.designation}
                  </p>
                </div>
                <div className="bg-[#fafafb] border border-[#ececec] rounded-[16px] p-2.5">
                  <p className="text-[10px] text-[#777b86] uppercase font-semibold flex items-center gap-1">
                    <Building2 size={10} /> Plant
                  </p>
                  <p className="font-semibold text-[#17191c] mt-0.5 truncate">
                    {savedEmployee.plant}
                  </p>
                </div>
                <div className="bg-[#fafafb] border border-[#ececec] rounded-[16px] p-2.5">
                  <p className="text-[10px] text-[#777b86] uppercase font-semibold">Mobile</p>
                  <p className="font-semibold text-[#17191c] mt-0.5 truncate">
                    {phone.trim()}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleDownloadIdCard()}
                  disabled={isGeneratingPdf}
                  className="h-9 px-4 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95 disabled:opacity-60"
                >
                  <CreditCard size={14} />
                  <span>{isGeneratingPdf ? 'Preparing ID Card...' : 'Download ID Card PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  className="h-9 px-4 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                >
                  <UserPlus size={14} className="text-[#c09748]" />
                  <span>Enroll Another Employee</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {isFaceModalOpen && (
        <HREnrollFaceModal
          employee={draftEmployee}
          isOpen={isFaceModalOpen}
          onClose={() => setIsFaceModalOpen(false)}
          onSaveFaceDescriptors={handleFaceCaptured}
          skipInternalSuccessScreen
          onCheckServerDuplicate={checkDuplicateFaceOnServer}
          allowDuplicateOverride={false}
        />
      )}
    </div>
  );
};
