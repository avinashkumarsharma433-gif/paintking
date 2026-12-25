import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldAlert,
  SwitchCamera,
  UserX,
} from 'lucide-react';
import {
  AttendanceRecord,
  Employee,
  LocationStamp,
  PunchEvidenceMetadata,
  TemporaryAttendanceLink,
  TerminalConfig,
} from '../../types/hrAttendanceTypes';
import { getLocalIsoDate } from '../../types/portalTypes';
import {
  HEAD_OFFICE_LOCATION_ID,
  getVerifiedDeviceLocation,
  isMobileBrowserDevice,
} from '../../services/geofenceService';
import {
  DetectedFaceSlot,
  areModelsLoaded,
  detectMultipleFacesFromCanvas,
  loadFaceModels,
  playAttendanceConfirmationChime,
} from '../../services/faceRecognitionService';
import {
  analyzePassiveSpoof,
  evaluatePassiveMicroLiveness,
  resetPassiveMicroLiveness,
} from '../../services/antiSpoofService';
import { MIN_PUNCH_WAIT_MINUTES, resolveShiftPunch } from '../../services/shiftPunchService';
import {
  fetchTemporaryAttendanceSession,
  submitTemporaryAttendancePunch,
} from '../../services/hrSupabaseService';
import { uploadDataUrlToCloudinary } from '../../utils/imageCompression';
import { voiceEngine } from '../../services/voiceService';

interface MobileCameraAttendancePageProps {
  onBackToWebsite?: () => void;
}

type LinkSessionState = 'loading' | 'active' | 'expired' | 'revoked' | 'invalid' | 'error';

function formatCountdown(msRemaining: number): string {
  if (!Number.isFinite(msRemaining) || msRemaining <= 0) return '00:00';
  const totalSec = Math.floor(msRemaining / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, '0')}m`;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const MobileCameraAttendancePage: React.FC<MobileCameraAttendancePageProps> = ({
  onBackToWebsite,
}) => {
  const [token] = useState<string>(() => {
    try {
      return new URLSearchParams(window.location.search).get('token')?.trim() || '';
    } catch {
      return '';
    }
  });

  const [sessionState, setSessionState] = useState<LinkSessionState>('loading');
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [linkInfo, setLinkInfo] = useState<TemporaryAttendanceLink | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [remainingMs, setRemainingMs] = useState<number>(0);

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [config, setConfig] = useState<TerminalConfig>({
    activeLocationId: HEAD_OFFICE_LOCATION_ID,
    strictGeofence: isMobileBrowserDevice(),
    bypassGeofenceForDev: !isMobileBrowserDevice(),
    minRecognitionConfidence: 0.62,
    cooldownMinutes: MIN_PUNCH_WAIT_MINUTES,
    requiredConsecutiveFrames: 3,
    minRecognitionMargin: 0.03,
    terminalMode: 'AUTO',
    minPunchGapMinutes: MIN_PUNCH_WAIT_MINUTES,
    maxShiftDurationHours: 20,
    pureCameraKioskMode: true,
  });

  const [isMobileDevice] = useState<boolean>(() => isMobileBrowserDevice());
  const [isVerifyingGps, setIsVerifyingGps] = useState<boolean>(false);
  const [locationStamp, setLocationStamp] = useState<LocationStamp | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);

  const [isModelReady, setIsModelReady] = useState<boolean>(false);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [cameraRetryNonce, setCameraRetryNonce] = useState<number>(0);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [detectedFaces, setDetectedFaces] = useState<DetectedFaceSlot[]>([]);

  const [recentPunch, setRecentPunch] = useState<{
    employeeName: string;
    type: 'IN' | 'OUT';
    time: string;
    confidence: number;
  } | null>(null);
  const [cooldownNotice, setCooldownNotice] = useState<{ name: string; reason: string } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const isScanningRef = useRef<boolean>(false);
  const lastPunchCooldownRef = useRef<Map<string, number>>(new Map());
  const matchHistoryRef = useRef<
    Map<string, Array<{ distance: number; margin: number; time: number }>>
  >(new Map());

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const verifyGpsIfNeeded = useCallback(
    async (link: TemporaryAttendanceLink | null, forceFresh = false) => {
      const gpsRequired = link?.requireHeadOfficeGps !== false;
      const shouldBypass = !gpsRequired || !isMobileDevice;
      setIsVerifyingGps(true);
      setLocationError(null);

      const res = await getVerifiedDeviceLocation(HEAD_OFFICE_LOCATION_ID, shouldBypass, forceFresh);
      setLocationStamp(res.stamp);
      if (!shouldBypass && (res.error || !res.stamp.isHQVerified)) {
        setLocationError(res.error || 'Head Office (20m) GPS verification required on mobile.');
      }
      setIsVerifyingGps(false);
    },
    [isMobileDevice]
  );

  const hydrateLinkSession = useCallback(
    async (silentRefresh = false) => {
      if (!silentRefresh) setSessionState('loading');
      const res = await fetchTemporaryAttendanceSession(token);
      const offset = (res.serverNow || Date.now()) - Date.now();
      setServerOffsetMs(offset);

      if (!res.valid || res.status !== 'ACTIVE' || !res.link) {
        stopCameraStream();
        setLinkInfo(res.link || null);
        setSessionError(res.error || null);
        if (res.status === 'EXPIRED') setSessionState('expired');
        else if (res.status === 'REVOKED') setSessionState('revoked');
        else if (res.status === 'ERROR') setSessionState('error');
        else setSessionState('invalid');
        return;
      }

      setLinkInfo(res.link);
      setSessionError(null);
      setEmployees(Array.isArray(res.employees) ? res.employees : []);
      setAttendanceRecords(Array.isArray(res.attendanceRecords) ? res.attendanceRecords : []);

      if (res.terminalConfig) {
        const remote = res.terminalConfig;
        setConfig((prev) => ({
          ...prev,
          minRecognitionConfidence:
            remote.minRecognitionConfidence &&
            remote.minRecognitionConfidence >= 0.56 &&
            remote.minRecognitionConfidence <= 0.70
              ? remote.minRecognitionConfidence
              : 0.62,
          minRecognitionMargin: Math.max(0.03, remote.minRecognitionMargin || 0.03),
          requiredConsecutiveFrames:
            remote.requiredConsecutiveFrames && remote.requiredConsecutiveFrames <= 4
              ? remote.requiredConsecutiveFrames
              : 3,
          minPunchGapMinutes: Math.max(MIN_PUNCH_WAIT_MINUTES, remote.minPunchGapMinutes || MIN_PUNCH_WAIT_MINUTES),
          cooldownMinutes: Math.max(MIN_PUNCH_WAIT_MINUTES, remote.cooldownMinutes || MIN_PUNCH_WAIT_MINUTES),
          maxShiftDurationHours: Math.max(20, remote.maxShiftDurationHours || 20),
          terminalMode: remote.terminalMode || 'AUTO',
        }));
      }

      const expMs = new Date(res.link.expiresAt).getTime();
      const left = Math.max(0, expMs - (Date.now() + offset));
      setRemainingMs(left);
      if (left <= 0) {
        stopCameraStream();
        setSessionState('expired');
        return;
      }

      setSessionState('active');
      if (!silentRefresh) {
        void verifyGpsIfNeeded(res.link, false);
      }
    },
    [token, stopCameraStream, verifyGpsIfNeeded]
  );

  // Initial session validation & model warmup
  useEffect(() => {
    void hydrateLinkSession(false);
    void loadFaceModels().then(() => setIsModelReady(true));
  }, [hydrateLinkSession]);

  // Live 1s countdown + automatic hard stop upon link expiry
  useEffect(() => {
    if (sessionState !== 'active' || !linkInfo?.expiresAt) return;
    const expMs = new Date(linkInfo.expiresAt).getTime();

    const tick = window.setInterval(() => {
      const left = expMs - (Date.now() + serverOffsetMs);
      if (!Number.isFinite(left) || left <= 0) {
        setRemainingMs(0);
        stopCameraStream();
        setSessionState('expired');
      } else {
        setRemainingMs(left);
      }
    }, 1000);

    return () => window.clearInterval(tick);
  }, [sessionState, linkInfo?.expiresAt, serverOffsetMs, stopCameraStream]);

  // Re-check link revocation/expiry silently every 30s while active
  useEffect(() => {
    if (sessionState !== 'active') return;
    const poll = window.setInterval(() => {
      void hydrateLinkSession(true);
    }, 30000);
    return () => window.clearInterval(poll);
  }, [sessionState, hydrateLinkSession]);

  const gpsRequiredOnMobile = linkInfo?.requireHeadOfficeGps !== false && isMobileDevice;
  const isGpsLocked = Boolean(
    sessionState === 'active' &&
      gpsRequiredOnMobile &&
      !isVerifyingGps &&
      (!locationStamp?.isHQVerified || Boolean(locationError))
  );

  // Start / Restart camera whenever link is active & not GPS-locked
  useEffect(() => {
    if (sessionState !== 'active' || isGpsLocked) {
      stopCameraStream();
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      try {
        setCameraError(null);
        stopCameraStream();

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error(
            window.isSecureContext
              ? 'Camera access API is unavailable on this browser.'
              : 'Camera requires HTTPS secure connection on mobile browsers.'
          );
        }

        let stream: MediaStream | null = null;
        const attempts: MediaStreamConstraints[] = [
          {
            video: {
              facingMode: cameraFacing,
              width: { ideal: 1920, min: 720 },
              height: { ideal: 1080, min: 480 },
            },
            audio: false,
          },
          {
            video: { facingMode: cameraFacing },
            audio: false,
          },
          { video: true, audio: false },
        ];

        for (const constraints of attempts) {
          try {
            stream = await navigator.mediaDevices.getUserMedia(constraints);
            break;
          } catch {
            // try next fallback constraint
          }
        }

        if (!stream) {
          throw new Error('Could not open device camera. Please allow camera permission.');
        }

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err) {
        if (!cancelled) {
          setCameraError(err instanceof Error ? err.message : 'Unable to start camera.');
        }
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [sessionState, isGpsLocked, cameraFacing, cameraRetryNonce, stopCameraStream]);

  // Real-time Face Recognition & Automatic Punch Loop
  useEffect(() => {
    if (
      sessionState !== 'active' ||
      isGpsLocked ||
      isVerifyingGps ||
      !isModelReady ||
      !areModelsLoaded()
    ) {
      return;
    }

    const todayStr = getLocalIsoDate();

    const interval = window.setInterval(async () => {
      if (isScanningRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2 || video.videoWidth === 0) return;

      try {
        isScanningRef.current = true;
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        const detected = await detectMultipleFacesFromCanvas(
          canvas,
          employees,
          config.minRecognitionConfidence,
          true,
          config.minRecognitionMargin || 0.04
        );

        const updatedDetected: DetectedFaceSlot[] = detected.map((face) => {
          const passive = analyzePassiveSpoof(canvas, face.box);
          const empId = face.matchResult.matchedEmployee?.id;

          if (!passive.isLive && face.status === 'RECOGNIZED') {
            if (empId) resetPassiveMicroLiveness(empId);
            return {
              ...face,
              status: 'SPOOF_SUSPECTED' as const,
              spoofReason: passive.reasons[0] || 'Screen glare / photo detected',
              holdingProgress: 0,
              matchResult: {
                ...face.matchResult,
                isLive: false,
                isMatch: false,
                matchedEmployee: undefined,
              },
            };
          }

          if (face.status === 'RECOGNIZED' && empId && face.landmarks) {
            const liveCheck = evaluatePassiveMicroLiveness(empId, face.landmarks);
            if (!liveCheck.isLive || liveCheck.status === 'SPOOF') {
              return {
                ...face,
                status: 'SPOOF_SUSPECTED' as const,
                spoofReason: liveCheck.reason,
                holdingProgress: 0,
                matchResult: {
                  ...face.matchResult,
                  isLive: false,
                  isMatch: false,
                  matchedEmployee: undefined,
                },
              };
            }
          }
          return face;
        });

        const currentRecognizedIds = new Set<string>();
        for (const face of updatedDetected) {
          if (face.status === 'RECOGNIZED' && face.matchResult.matchedEmployee) {
            currentRecognizedIds.add(face.matchResult.matchedEmployee.id);
          }
        }

        const frameNow = Date.now();
        matchHistoryRef.current.forEach((entries, empId) => {
          if (!currentRecognizedIds.has(String(empId))) {
            const lastSeen = entries[entries.length - 1]?.time || 0;
            if (frameNow - lastSeen > 1500) {
              matchHistoryRef.current.delete(empId);
            }
          }
        });

        const requiredFrames = config.requiredConsecutiveFrames || 3;
        const facesWithProgress = updatedDetected.map((face) => {
          if (face.status === 'RECOGNIZED' && face.matchResult.matchedEmployee) {
            const history = matchHistoryRef.current.get(face.matchResult.matchedEmployee.id) || [];
            const progress = Math.min(100, Math.round(((history.length + 1) / requiredFrames) * 100));
            return { ...face, holdingProgress: progress };
          }
          return face;
        });

        setDetectedFaces(facesWithProgress);

        for (const face of updatedDetected) {
          if (face.status !== 'RECOGNIZED' || !face.matchResult.matchedEmployee) continue;

          const emp = face.matchResult.matchedEmployee;
          const nowMs = Date.now();
          const lastPunchTime = lastPunchCooldownRef.current.get(emp.id) || 0;
          const cooldownMs = config.cooldownMinutes * 60 * 1000;
          if (nowMs - lastPunchTime <= cooldownMs) continue;

          const history = matchHistoryRef.current.get(emp.id) || [];
          const lastEntry = history[history.length - 1];
          const isContinuous = !lastEntry || nowMs - lastEntry.time < 1500;
          const nextStreak = isContinuous ? [...history] : [];
          nextStreak.push({
            distance: face.matchResult.distance,
            margin: face.matchResult.margin || 0.05,
            time: nowMs,
          });
          matchHistoryRef.current.set(emp.id, nextStreak);

          if (nextStreak.length < requiredFrames) continue;

          const avgDist = nextStreak.reduce((acc, f) => acc + f.distance, 0) / nextStreak.length;
          const avgMargin = nextStreak.reduce((acc, f) => acc + f.margin, 0) / nextStreak.length;
          const enrolledCount = employees.filter(
            (e) => e.faceEnrolled && e.faceDescriptors && e.faceDescriptors.length > 0
          ).length;
          const isConfirmedMargin =
            enrolledCount <= 1 ||
            avgDist <= config.minRecognitionConfidence - 0.02 ||
            avgMargin >= (config.minRecognitionMargin || 0.03);

          if (avgDist > config.minRecognitionConfidence || !isConfirmedMargin) continue;

          const resolution = resolveShiftPunch(emp, attendanceRecords, config, new Date());
          if (!resolution.allowed || resolution.action === 'REJECT') {
            lastPunchCooldownRef.current.set(emp.id, nowMs - cooldownMs + 8000);
            matchHistoryRef.current.delete(emp.id);
            if (resolution.reason) {
              setCooldownNotice({ name: emp.name, reason: resolution.reason });
              window.setTimeout(() => {
                setCooldownNotice((prev) => (prev?.name === emp.name ? null : prev));
              }, 4000);
            }
            continue;
          }

          matchHistoryRef.current.delete(emp.id);
          resetPassiveMicroLiveness(emp.id);

          let snapshotUrl: string | undefined;
          try {
            const snapCanvas = document.createElement('canvas');
            const size = 300;
            snapCanvas.width = size;
            snapCanvas.height = size;
            const sctx = snapCanvas.getContext('2d');
            if (sctx) {
              const fx = (face.box.x / 100) * canvas.width;
              const fy = (face.box.y / 100) * canvas.height;
              const fw = (face.box.width / 100) * canvas.width;
              const fh = (face.box.height / 100) * canvas.height;
              const cx = fx + fw / 2;
              const cy = fy + fh / 2;
              const sq = Math.min(Math.max(fw, fh) * 2.2, canvas.width, canvas.height);
              const sx = Math.max(0, Math.min(canvas.width - sq, cx - sq / 2));
              const sy = Math.max(0, Math.min(canvas.height - sq, cy - sq / 2));
              sctx.drawImage(canvas, sx, sy, sq, sq, 0, 0, size, size);
              const rawDataUrl = snapCanvas.toDataURL('image/jpeg', 0.78);
              try {
                const uploadPromise = uploadDataUrlToCloudinary(rawDataUrl, {
                  plant: emp.plant || 'Mumbai',
                  category: 'hr_attendance',
                  referenceNo: emp.id,
                  proofType: resolution.action === 'OUT' ? 'punch_out' : 'punch_in',
                  customer: emp.name,
                  date: todayStr,
                  maxDimension: 500,
                  quality: 0.82,
                  tags: ['temp_camera_link', emp.id],
                });
                const timeoutPromise = new Promise<string | undefined>((resolve) =>
                  window.setTimeout(() => resolve(undefined), 8000)
                );
                snapshotUrl = await Promise.race([uploadPromise, timeoutPromise]);
              } catch {
                snapshotUrl = undefined;
              }
            }
          } catch {
            // Snapshot capture optional
          }

          const resolvedStamp: LocationStamp = locationStamp || {
            lat: 0,
            lng: 0,
            accuracy: 0,
            distanceToHQ: 0,
            isHQVerified: true,
            locationName: linkInfo?.label || 'Temporary Attendance Camera',
          };

          const evidence: PunchEvidenceMetadata = {
            snapshotDataUrl: snapshotUrl,
            similarity: Number((1 - avgDist).toFixed(4)),
            margin: Number(avgMargin.toFixed(4)),
            livenessScore: face.matchResult.isLive ? 0.95 : 0.2,
            modelVersion: 'ArcFace-512D-TempLink',
            deviceId: `PK-TEMP-${token.slice(-6)}`,
            geofenceStamp: resolvedStamp,
            punchTimestamp: new Date().toISOString(),
          };

          const punchRes = await submitTemporaryAttendancePunch({
            token,
            employeeId: emp.id,
            type: resolution.action,
            locationStamp: resolvedStamp,
            evidence,
          });

          if (punchRes.status === 'EXPIRED' || punchRes.status === 'REVOKED') {
            stopCameraStream();
            setSessionState(punchRes.status === 'REVOKED' ? 'revoked' : 'expired');
            return;
          }

          if (punchRes.status === 'RECORDED' && punchRes.record) {
            lastPunchCooldownRef.current.set(emp.id, nowMs);
            const savedRec = punchRes.record;
            setAttendanceRecords((prev) => {
              const exists = prev.some((r) => r.id === savedRec.id);
              return exists ? prev.map((r) => (r.id === savedRec.id ? savedRec : r)) : [savedRec, ...prev];
            });

            const timeStr = new Date().toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              hour12: true,
            });

            playAttendanceConfirmationChime();
            voiceEngine.speakAttendanceConfirmation(emp.name, resolution.action, timeStr, {
              language: 'hi-IN',
            });

            setRecentPunch({
              employeeName: emp.name,
              type: resolution.action,
              time: timeStr,
              confidence: face.matchResult.confidence,
            });
            window.setTimeout(() => {
              setRecentPunch((prev) => (prev?.employeeName === emp.name ? null : prev));
            }, 4500);
          } else {
            lastPunchCooldownRef.current.set(emp.id, nowMs - cooldownMs + 6000);
            if (punchRes.error) {
              setCooldownNotice({ name: emp.name, reason: punchRes.error });
              window.setTimeout(() => {
                setCooldownNotice((prev) => (prev?.name === emp.name ? null : prev));
              }, 4000);
            }
          }
        }
      } catch {
        // Ignore single scan frame failure cleanly
      } finally {
        isScanningRef.current = false;
      }
    }, 350);

    return () => window.clearInterval(interval);
  }, [
    sessionState,
    isGpsLocked,
    isVerifyingGps,
    isModelReady,
    employees,
    attendanceRecords,
    config,
    locationStamp,
    linkInfo?.label,
    token,
    stopCameraStream,
  ]);

  // Inactive / Expired / Invalid Fullscreen Gate
  if (sessionState !== 'active') {
    const expDateStr = linkInfo?.expiresAt
      ? new Date(linkInfo.expiresAt).toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        })
      : null;

    return (
      <div className="min-h-[100dvh] bg-[#17191c] text-white flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-[24px] bg-[#202328] border border-white/10 p-6 sm:p-8 text-center space-y-4 shadow-2xl">
          {sessionState === 'loading' ? (
            <>
              <Loader2 size={36} className="mx-auto text-[#c09748] animate-spin" />
              <h1 className="text-xl font-serif">Validating Attendance Camera Link...</h1>
              <p className="text-xs text-[#a3a6af]">Checking link expiry and server access.</p>
            </>
          ) : (
            <>
              <div className="w-14 h-14 mx-auto rounded-full bg-rose-500/15 border border-rose-400/30 flex items-center justify-center">
                <ShieldAlert size={28} className="text-rose-400" />
              </div>
              <span className="inline-block px-3 py-1 rounded-full bg-[#faf3e0]/10 border border-[#f4e5be]/25 text-[#f4e5be] text-[10px] font-mono uppercase tracking-widest">
                {sessionState === 'expired'
                  ? 'Link Expired'
                  : sessionState === 'revoked'
                    ? 'Link Stopped'
                    : 'Invalid Camera Link'}
              </span>
              <h1 className="text-xl sm:text-2xl font-serif">
                {sessionState === 'expired'
                  ? 'Attendance Camera Window Ended'
                  : sessionState === 'revoked'
                    ? 'Attendance Link Deactivated'
                    : 'Camera Link Not Found'}
              </h1>
              <p className="text-xs text-[#dcdfe4] leading-relaxed">
                {sessionError ||
                  (sessionState === 'expired'
                    ? 'Is temporary attendance camera link ki validity khatam ho chuki hai. HR / Admin se naya link lein.'
                    : 'Please request a fresh temporary attendance camera link from PaintKing HR / Admin.')}
              </p>
              {expDateStr && (
                <div className="text-[11px] font-mono text-[#a3a6af] bg-black/25 rounded-[14px] py-2 px-3">
                  Expired at: {expDateStr}
                </div>
              )}
              <div className="pt-2 flex justify-center gap-2">
                {sessionState === 'error' && (
                  <button
                    type="button"
                    onClick={() => void hydrateLinkSession(false)}
                    className="px-4 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] text-xs font-semibold cursor-pointer"
                  >
                    Retry
                  </button>
                )}
                {onBackToWebsite && (
                  <button
                    type="button"
                    onClick={onBackToWebsite}
                    className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold cursor-pointer"
                  >
                    PaintKing Home
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#17191c] text-white select-none">
      {/* Live Camera Video */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`w-full h-full object-cover transition-opacity duration-300 ${
          cameraFacing === 'user' ? 'scale-x-[-1]' : ''
        } ${isGpsLocked ? 'opacity-20 blur-sm' : 'opacity-100'}`}
      />
      <canvas ref={canvasRef} className="hidden" />

      {/* Top Minimal Camera Header Bar */}
      <div className="absolute top-0 inset-x-0 z-30 p-3 sm:p-5 flex items-start justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex flex-col gap-1.5 bg-[#17191c]/80 backdrop-blur-md px-3.5 py-2 rounded-[18px] border border-white/15 shadow-lg max-w-[68vw]">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="text-xs font-semibold tracking-tight truncate">
              {linkInfo?.label || 'PaintKing Late Shift Camera'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-mono text-[#dcdfe4]">
            <span className="inline-flex items-center gap-1 text-[#f4e5be]">
              <Clock size={11} className="text-[#c09748]" />
              <span>Valid: {formatCountdown(remainingMs)}</span>
            </span>
            <span>•</span>
            <span className={employees.length > 0 ? 'text-emerald-300' : 'text-rose-300 font-bold'}>
              {linkInfo?.plant === 'ALL' ? 'All Units' : `${linkInfo?.plant || 'HQ'}`} ({employees.length}{' '}
              {employees.length === 1 ? 'Face' : 'Faces'})
            </span>
            <span>•</span>
            <span className="inline-flex items-center gap-1">
              <MapPin size={11} className="text-[#c09748]" />
              <span>
                {!gpsRequiredOnMobile
                  ? 'Camera Ready'
                  : isVerifyingGps
                    ? 'Checking HQ GPS...'
                    : locationStamp?.isHQVerified
                      ? `HQ ${locationStamp.distanceToHQ}m OK`
                      : 'Outside 20m HQ'}
              </span>
            </span>
          </div>
          {employees.length === 0 && (
            <div className="text-[10.5px] font-semibold text-amber-300 mt-0.5">
              0 enrolled faces loaded for "{linkInfo?.plant || 'this location'}". Select "All Plants" or check employee plant in HR Directory.
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setCameraFacing((prev) => (prev === 'user' ? 'environment' : 'user'))}
          className="pointer-events-auto h-10 px-3.5 rounded-full bg-[#17191c]/80 hover:bg-[#17191c] backdrop-blur-md border border-white/20 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer shadow-lg active:scale-95 shrink-0"
          title="Switch Front / Back Camera"
        >
          <SwitchCamera size={15} className="text-[#c09748]" />
          <span className="hidden sm:inline">Flip Camera</span>
        </button>
      </div>

      {/* GPS Lock Overlay (Mobile inside 20m PaintKing HQ 19.208702, 72.824278) */}
      {isGpsLocked && (
        <div className="absolute inset-0 z-25 flex flex-col items-center justify-center p-6 text-center bg-[#17191c]/90 backdrop-blur-xs">
          <ShieldAlert size={48} className="text-rose-400 mb-3 animate-bounce" />
          <h2 className="text-xl font-serif">Head Office 20m Location Required</h2>
          <p className="text-xs text-[#dcdfe4] max-w-sm mt-1.5 leading-relaxed">
            {locationError ||
              `You are ${locationStamp?.distanceToHQ ?? '—'}m away from PaintKing Head Office (Max allowed: 20m).`}
          </p>
          <button
            type="button"
            onClick={() => void verifyGpsIfNeeded(linkInfo, true)}
            className="mt-4 px-5 py-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={13} className={isVerifyingGps ? 'animate-spin' : ''} />
            <span>Retry GPS Check (20m)</span>
          </button>
        </div>
      )}

      {/* Camera Permission Error Overlay */}
      {cameraError && !isGpsLocked && (
        <div className="absolute inset-0 z-25 flex flex-col items-center justify-center p-6 text-center bg-[#17191c]/95 backdrop-blur-xs">
          <Camera size={44} className="text-[#c09748] mb-3" />
          <h2 className="text-lg font-serif">Allow Camera Permission</h2>
          <p className="text-xs text-[#dcdfe4] max-w-sm mt-1.5 leading-relaxed">{cameraError}</p>
          <button
            type="button"
            onClick={() => {
              setCameraError(null);
              setCameraRetryNonce((n) => n + 1);
            }}
            className="mt-4 px-5 py-2.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] text-xs font-semibold cursor-pointer"
          >
            Retry Camera
          </button>
        </div>
      )}

      {/* Face Bounding Reticles Overlay */}
      {!isGpsLocked && !cameraError && (
        <div className="absolute inset-0 pointer-events-none z-20">
          {(() => {
            const seenKeys = new Set<string>();
            return detectedFaces.map((slot) => {
              const isRecognized = slot.status === 'RECOGNIZED';
              const isSpoof = slot.status === 'SPOOF_SUSPECTED';
              const matchedEmp = slot.matchResult.matchedEmployee;
              const progress = slot.holdingProgress || 0;
              const isConfirmed = progress >= 100;
              const mirroredLeft =
                cameraFacing === 'user'
                  ? Math.max(0, Math.min(100, 100 - slot.box.x - slot.box.width))
                  : slot.box.x;

              const baseKey =
                isRecognized && matchedEmp?.id
                  ? `emp-${matchedEmp.id}`
                  : `anon-${slot.status}-${Math.round(mirroredLeft / 12)}-${Math.round(slot.box.y / 12)}`;
              let uniqueKey = baseKey;
              let idx = 1;
              while (seenKeys.has(uniqueKey)) {
                uniqueKey = `${baseKey}-${idx}`;
                idx += 1;
              }
              seenKeys.add(uniqueKey);

              const cornerTone = isRecognized
                ? isConfirmed
                  ? 'border-emerald-400'
                  : 'border-[#c09748]'
                : isSpoof
                  ? 'border-rose-400'
                  : 'border-white/75';

              return (
                <div
                  key={uniqueKey}
                  style={{
                    left: `${mirroredLeft}%`,
                    top: `${slot.box.y}%`,
                    width: `${slot.box.width}%`,
                    height: `${slot.box.height}%`,
                  }}
                  className="absolute"
                >
                  <div className={`absolute top-0 left-0 w-4 h-4 sm:w-5 sm:h-5 border-t-[2.5px] border-l-[2.5px] ${cornerTone}`} />
                  <div className={`absolute top-0 right-0 w-4 h-4 sm:w-5 sm:h-5 border-t-[2.5px] border-r-[2.5px] ${cornerTone}`} />
                  <div className={`absolute bottom-0 left-0 w-4 h-4 sm:w-5 sm:h-5 border-b-[2.5px] border-l-[2.5px] ${cornerTone}`} />
                  <div className={`absolute bottom-0 right-0 w-4 h-4 sm:w-5 sm:h-5 border-b-[2.5px] border-r-[2.5px] ${cornerTone}`} />

                  <div className="absolute -top-7 left-0 px-2.5 py-0.5 rounded-[3px] bg-[#17191c]/90 backdrop-blur-md border border-white/15 border-l-[2.5px] border-l-[#c09748] text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap shadow-md">
                    {isRecognized ? (
                      <>
                        <CheckCircle2
                          size={11}
                          className={isConfirmed ? 'text-emerald-400 shrink-0' : 'text-[#c09748] shrink-0'}
                        />
                        <span className="font-semibold text-white">{matchedEmp?.name}</span>
                        <span className="text-[10px] font-mono text-[#f4e5be]">{slot.matchResult.confidence}%</span>
                      </>
                    ) : isSpoof ? (
                      <>
                        <AlertTriangle size={11} className="text-rose-400 shrink-0" />
                        <span className="text-rose-200">Photo Blocked</span>
                      </>
                    ) : (
                      <>
                        <UserX size={11} className="text-white/70 shrink-0" />
                        <span className="text-white/85">Unregistered</span>
                      </>
                    )}
                  </div>

                  {isRecognized && (
                    <div className="absolute bottom-0 inset-x-4 h-[2.5px] bg-white/15 overflow-hidden">
                      <div
                        className={`h-full transition-[width] duration-150 ${
                          isConfirmed ? 'bg-emerald-400' : 'bg-[#c09748]'
                        }`}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  )}
                </div>
              );
            });
          })()}

          {detectedFaces.length === 0 && !recentPunch && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="relative w-56 h-72 flex items-center justify-center">
                <div className="absolute top-0 left-0 w-7 h-7 border-t-2 border-l-2 border-[#c09748]" />
                <div className="absolute top-0 right-0 w-7 h-7 border-t-2 border-r-2 border-[#c09748]" />
                <div className="absolute bottom-0 left-0 w-7 h-7 border-b-2 border-l-2 border-[#c09748]" />
                <div className="absolute bottom-0 right-0 w-7 h-7 border-b-2 border-r-2 border-[#c09748]" />
                <span className="px-3 py-1 rounded-full bg-[#17191c]/75 border border-white/10 text-[10px] font-mono uppercase tracking-widest text-[#f4e5be]">
                  {isModelReady ? 'Look at Camera' : 'Loading Face AI...'}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom Punch Confirmation / Cooldown Toast */}
      <div className="absolute bottom-5 inset-x-4 z-30 flex justify-center pointer-events-none">
        {recentPunch ? (
          <div className="max-w-md w-full p-4 rounded-[20px] bg-[#17191c]/95 border border-[#c09748] shadow-2xl backdrop-blur-md flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
                <CheckCircle2 size={20} className="text-emerald-400" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#f4e5be]">
                  Attendance {recentPunch.type} Marked
                </div>
                <div className="text-sm font-semibold text-white truncate">{recentPunch.employeeName}</div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="px-2.5 py-1 rounded-full bg-[#faf3e0] text-[#8a6521] text-xs font-mono font-bold">
                {recentPunch.type} • {recentPunch.time}
              </span>
            </div>
          </div>
        ) : cooldownNotice ? (
          <div className="max-w-md w-full px-4 py-3 rounded-[18px] bg-[#17191c]/92 border border-[#c09748]/70 shadow-xl backdrop-blur-md flex items-center gap-2.5 text-xs">
            <Clock size={15} className="text-[#c09748] shrink-0" />
            <span>
              <strong className="text-[#f4e5be]">{cooldownNotice.name}:</strong> {cooldownNotice.reason}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
};
