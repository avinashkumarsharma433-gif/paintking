import React, { useState, useEffect, useRef } from 'react';
import { 
  Camera, 
  MapPin, 
  ShieldCheck, 
  ShieldAlert, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  RefreshCw, 
  Settings2, 
  Check,
  UserX,
  Users,
  Eye,
  Sliders,
  Maximize2,
  Minimize2,
  Activity,
  Zap,
  Link2
} from 'lucide-react';
import { 
  Employee, 
  AttendanceRecord, 
  LocationStamp, 
  TemporaryAttendanceLink,
  TerminalConfig,
  UnknownAttemptLog
} from '../../types/hrAttendanceTypes';
import { TemporaryAttendanceLinksModal } from './TemporaryAttendanceLinksModal';
import { getLocalIsoDate } from '../../types/portalTypes';
import {
  HEAD_OFFICE_LOCATION_ID,
  PAINTKING_LOCATIONS,
  getVerifiedDeviceLocation,
  isMobileBrowserDevice,
} from '../../services/geofenceService';
import {
  loadHrSettingFromSupabase,
  saveHrSettingToSupabase
} from '../../services/hrSupabaseService';
import { 
  loadFaceModels,
  areModelsLoaded,
  detectMultipleFacesFromCanvas,
  DetectedFaceSlot,
  playAttendanceConfirmationChime 
} from '../../services/faceRecognitionService';
import {
  ActiveLivenessSession,
  analyzePassiveSpoof,
  evaluatePassiveMicroLiveness,
  resetPassiveMicroLiveness,
  PassiveMicroLivenessResult,
  ChallengeEvaluationResult
} from '../../services/antiSpoofService';
import { MIN_PUNCH_WAIT_MINUTES, resolveShiftPunch } from '../../services/shiftPunchService';
import { PunchEvidenceMetadata } from '../../types/hrAttendanceTypes';
import { voiceEngine } from '../../services/voiceService';
import { Volume2, VolumeX, Lock } from 'lucide-react';

interface HRAttendanceTerminalProps {
  employees: Employee[];
  attendanceRecords: AttendanceRecord[];
  onRecordPunch: (
    employee: Employee, 
    type: 'IN' | 'OUT', 
    locationStamp: LocationStamp,
    evidence?: PunchEvidenceMetadata
  ) => void;
  onLogUnknownAttempt?: (log: UnknownAttemptLog) => void;
  activePlant?: string;
  createdBy?: string;
  temporaryLinks?: TemporaryAttendanceLink[];
  onSaveTemporaryLinks?: (nextLinks: TemporaryAttendanceLink[]) => void;
  kioskOnlyLocked?: boolean;
  canManageKiosk?: boolean;
  onKioskSwitchAccount?: () => void;
}

export const HRAttendanceTerminal: React.FC<HRAttendanceTerminalProps> = ({
  employees,
  attendanceRecords,
  onRecordPunch,
  onLogUnknownAttempt,
  activePlant = 'Mumbai',
  createdBy = 'HR Admin',
  temporaryLinks = [],
  onSaveTemporaryLinks,
  kioskOnlyLocked = false,
  canManageKiosk = true,
  onKioskSwitchAccount,
}) => {
  const [isMobileDevice] = useState<boolean>(() => isMobileBrowserDevice());

  // Terminal Settings with Security Threshold Slider
  const [config, setConfig] = useState<TerminalConfig>(() => {
    try {
      const saved = localStorage.getItem('pk_terminal_config');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (!parsed.minRecognitionConfidence || parsed.minRecognitionConfidence < 0.56 || parsed.minRecognitionConfidence > 0.70) {
          parsed.minRecognitionConfidence = 0.62; // Natural free-movement tolerance for MobileFaceNet 512-D
        }
        if (!parsed.minRecognitionMargin || parsed.minRecognitionMargin < 0.03) {
          parsed.minRecognitionMargin = 0.03;
        }
        if (!parsed.requiredConsecutiveFrames || parsed.requiredConsecutiveFrames > 4) {
          parsed.requiredConsecutiveFrames = 3; // Fast ~1s smooth multi-frame lock
        }
        if (!parsed.minPunchGapMinutes || parsed.minPunchGapMinutes < MIN_PUNCH_WAIT_MINUTES) {
          parsed.minPunchGapMinutes = MIN_PUNCH_WAIT_MINUTES;
        }
        if (!parsed.cooldownMinutes || parsed.cooldownMinutes < MIN_PUNCH_WAIT_MINUTES) {
          parsed.cooldownMinutes = MIN_PUNCH_WAIT_MINUTES;
        }
        if (!parsed.maxShiftDurationHours || parsed.maxShiftDurationHours < 20) {
          parsed.maxShiftDurationHours = 20;
        }
        return parsed;
      }
    } catch {}
    return {
      activeLocationId: HEAD_OFFICE_LOCATION_ID,
      strictGeofence: isMobileDevice,
      bypassGeofenceForDev: !isMobileDevice,
      minRecognitionConfidence: 0.62, // Natural free-movement threshold (rejects imposters at 1.15+)
      cooldownMinutes: MIN_PUNCH_WAIT_MINUTES,
      requiredConsecutiveFrames: 3, // Fast ~1s confirmed hold so normal posture movement locks smoothly
      minRecognitionMargin: 0.03,
      terminalMode: 'AUTO',
      minPunchGapMinutes: MIN_PUNCH_WAIT_MINUTES,
      maxShiftDurationHours: 20,
      autoScheduleEnabled: false,
      scheduleStartTime: '08:00',
      scheduleEndTime: '21:00',
      pureCameraKioskMode: true,
    };
  });

  const terminalConfigHydratedRef = useRef(false);

  useEffect(() => {
    void loadHrSettingFromSupabase<TerminalConfig>('pk_terminal_config', 'pk_terminal_config', config).then(remoteCfg => {
      if (remoteCfg && typeof remoteCfg === 'object') {
        const nextThresh =
          !remoteCfg.minRecognitionConfidence ||
          remoteCfg.minRecognitionConfidence < 0.56 ||
          remoteCfg.minRecognitionConfidence > 0.70
            ? 0.62
            : remoteCfg.minRecognitionConfidence;
        setConfig({
          ...remoteCfg,
          minRecognitionConfidence: nextThresh,
          requiredConsecutiveFrames:
            !remoteCfg.requiredConsecutiveFrames || remoteCfg.requiredConsecutiveFrames > 4
              ? 3
              : remoteCfg.requiredConsecutiveFrames,
          minPunchGapMinutes: Math.max(MIN_PUNCH_WAIT_MINUTES, remoteCfg.minPunchGapMinutes ?? MIN_PUNCH_WAIT_MINUTES),
          cooldownMinutes: Math.max(MIN_PUNCH_WAIT_MINUTES, remoteCfg.cooldownMinutes ?? MIN_PUNCH_WAIT_MINUTES),
          maxShiftDurationHours: Math.max(20, remoteCfg.maxShiftDurationHours ?? 20),
        });
        setSecurityPreset(nextThresh <= 0.57 ? 'STRICT' : nextThresh >= 0.65 ? 'FAST' : 'NORMAL');
      }
      terminalConfigHydratedRef.current = true;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    localStorage.setItem('pk_terminal_config', JSON.stringify(config));
    if (terminalConfigHydratedRef.current) {
      void saveHrSettingToSupabase('pk_terminal_config', 'TERMINAL_CONFIG', 'pk_terminal_config', config, 'ALL', 'Terminal');
    }
  }, [config]);

  const [requireLiveness, setRequireLiveness] = useState(true);
  const [activeChallengeMode, setActiveChallengeMode] = useState(false); // Seamless Zero-Effort Passive Liveness
  const [voiceGreetingEnabled, setVoiceGreetingEnabled] = useState(true);
  const [voiceLanguage, setVoiceLanguage] = useState<'hi-IN' | 'en-IN'>('hi-IN');
  const [activeChallengeState, setActiveChallengeState] = useState<{
    prompt: string;
    hindiPrompt: string;
    progress: number;
    completed: boolean;
  } | null>(null);
  const livenessSessionRef = useRef<ActiveLivenessSession | null>(null);
  const [securityPreset, setSecurityPreset] = useState<'STRICT' | 'NORMAL' | 'FAST'>(() =>
    config.minRecognitionConfidence <= 0.57 ? 'STRICT' : config.minRecognitionConfidence >= 0.65 ? 'FAST' : 'NORMAL'
  );

  // Geofence & Location State
  const [locationStamp, setLocationStamp] = useState<LocationStamp | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [isVerifyingGPS, setIsVerifyingGPS] = useState(true);

  // Camera & Recognition State
  const [cameraActive, setCameraActive] = useState(true);
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isModelReady, setIsModelReady] = useState(false);

  // Multi-person detected face slots (up to 4 people)
  const [detectedFaces, setDetectedFaces] = useState<DetectedFaceSlot[]>([]);

  // Live match card popup
  const [recentPunch, setRecentPunch] = useState<{
    employee: Employee;
    type: 'IN' | 'OUT';
    time: string;
    confidence: number;
    isLive: boolean;
  } | null>(null);
  const [punchCooldownToast, setPunchCooldownToast] = useState<{ name: string; reason: string } | null>(null);

  // Settings Panel Toggle
  const [showSettings, setShowSettings] = useState(false);
  const [showTempLinksModal, setShowTempLinksModal] = useState(false);

  // Cooldown tracker (empId -> timestamp ms)
  const lastPunchCooldownRef = useRef<Map<string, number>>(new Map());

  // Multi-frame confirmation buffer (empId -> recent frames)
  const matchHistoryRef = useRef<Map<string, { distance: number; margin: number; time: number }[]>>(new Map());

  // Unknown face logging cooldown tracker
  const lastUnknownLogTimeRef = useRef<number>(0);
  const isScanningRef = useRef<boolean>(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const kioskContainerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => {
    if (kioskOnlyLocked) return true;
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('kiosk') === '1' || params.get('autostart') === '1';
    } catch {
      return false;
    }
  });
  const [showAdminSignInPrompt, setShowAdminSignInPrompt] = useState(false);
  const [cameraRetryTick, setCameraRetryTick] = useState(0);
  const [nowClock, setNowClock] = useState<Date>(() => new Date());

  const isWithinScheduleWindow = (now: Date, startHHMM?: string, endHHMM?: string): boolean => {
    const parseMins = (hhmm: string | undefined, fallback: number) => {
      if (!hhmm || !hhmm.includes(':')) return fallback;
      const [h, m] = hhmm.split(':').map(Number);
      return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
    };
    const startM = parseMins(startHHMM, 8 * 60);
    const endM = parseMins(endHHMM, 21 * 60);
    const currM = now.getHours() * 60 + now.getMinutes();
    if (startM === endM) return true;
    return startM < endM
      ? currM >= startM && currM < endM
      : currM >= startM || currM < endM;
  };

  const isScheduledOff = Boolean(
    config.autoScheduleEnabled &&
      !isWithinScheduleWindow(nowClock, config.scheduleStartTime, config.scheduleEndTime)
  );

  useEffect(() => {
    const ticker = setInterval(() => setNowClock(new Date()), 15000);
    return () => clearInterval(ticker);
  }, []);

  useEffect(() => {
    if (!config.autoScheduleEnabled) return;
    if (isScheduledOff && cameraActive) {
      setCameraActive(false);
    } else if (!isScheduledOff && !cameraActive) {
      setCameraActive(true);
    }
  }, [config.autoScheduleEnabled, isScheduledOff, cameraActive]);

  // Fullscreen Kiosk Handler (locked kiosk users stay pinned full-viewport even on Esc)
  const toggleFullscreen = () => {
    if (kioskOnlyLocked) return;
    if (!kioskContainerRef.current) return;
    if (!isFullscreen && !document.fullscreenElement) {
      kioskContainerRef.current.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const handleFsChange = () => {
      if (kioskOnlyLocked) {
        setIsFullscreen(true);
        return;
      }
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, [kioskOnlyLocked]);

  // Self-heal USB camera warm-up or network reconnect on dedicated Kiosk boot
  useEffect(() => {
    if (!cameraError || !cameraActive) return;
    const timer = window.setInterval(() => {
      setCameraRetryTick(t => t + 1);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [cameraError, cameraActive]);

  useEffect(() => {
    const handleOnline = () => {
      if (!areModelsLoaded()) {
        loadFaceModels().then(() => setIsModelReady(true));
      }
      setCameraRetryTick(t => t + 1);
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, []);

  const todayStr = getLocalIsoDate();

  // 1. Verify GPS location (100% mandatory within 20m of PaintKing Head Office on Mobile; optional on Desktop PC)
  const refreshGPS = async (forceFresh: boolean = false) => {
    setIsVerifyingGPS(true);
    setLocationError(null);
    const shouldBypassLocation = !isMobileDevice;
    const res = await getVerifiedDeviceLocation(
      HEAD_OFFICE_LOCATION_ID,
      shouldBypassLocation,
      forceFresh
    );
    setLocationStamp(res.stamp);
    if (isMobileDevice && (res.error || !res.stamp.isHQVerified)) {
      setLocationError(res.error || 'Head Office (20m) GPS location could not be verified.');
    }
    setIsVerifyingGPS(false);
  };

  useEffect(() => {
    void refreshGPS(false);
    loadFaceModels().then(() => setIsModelReady(true));
  }, [isMobileDevice]);

  // 2. Enumerate available video inputs
  useEffect(() => {
    navigator.mediaDevices?.enumerateDevices().then((devices) => {
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      setCameraDevices(videoInputs);
      // Prefer front camera on mobile devices if unselected
      if (videoInputs.length > 0 && !selectedCameraId) {
        const frontCam = videoInputs.find(d => 
          d.label.toLowerCase().includes('front') || 
          d.label.toLowerCase().includes('user') ||
          d.label.toLowerCase().includes('selfie')
        );
        setSelectedCameraId(frontCam ? frontCam.deviceId : videoInputs[0].deviceId);
      }
    }).catch(() => {});
  }, []);

  // Preset security threshold adjustments (calibrated for real MobileFaceNet 512-D natural pose variation)
  const handlePresetChange = (preset: 'STRICT' | 'NORMAL' | 'FAST') => {
    setSecurityPreset(preset);
    if (preset === 'STRICT') setConfig((prev) => ({ ...prev, minRecognitionConfidence: 0.56, requiredConsecutiveFrames: 4 }));
    else if (preset === 'NORMAL') setConfig((prev) => ({ ...prev, minRecognitionConfidence: 0.62, requiredConsecutiveFrames: 3 }));
    else setConfig((prev) => ({ ...prev, minRecognitionConfidence: 0.66, requiredConsecutiveFrames: 2 }));
  };

  // 3. Start Camera Stream (with mobile portrait fallbacks, scheduled auto-stop & HTTPS checks)
  useEffect(() => {
    if (!cameraActive) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      return;
    }

    let isMounted = true;
    const startCamera = async () => {
      try {
        setCameraError(null);
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
        }

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          if (typeof window !== 'undefined' && !window.isSecureContext) {
            throw new Error(
              'Mobile browsers block camera on plain HTTP IP addresses. To access on mobile: 1) Use HTTPS/ngrok, or 2) On mobile Chrome, visit chrome://flags/#unsafely-treat-insecure-origin-as-secure and add this IP URL.'
            );
          }
          throw new Error('Camera access API is not available on this device browser.');
        }

        let stream: MediaStream | null = null;

        // Try primary constraints: Full 5MP Ultra-HD (2560x1920 / 2560x1440) -> 1080p Full HD -> 720p HD
        const primaryConstraints: MediaStreamConstraints = {
          video: selectedCameraId
            ? {
                deviceId: { exact: selectedCameraId },
                width: { ideal: 2560, min: 1280 },
                height: { ideal: 1920, min: 720 },
              }
            : {
                facingMode: 'user',
                width: { ideal: 2560, min: 1280 },
                height: { ideal: 1920, min: 720 },
              },
          audio: false,
        };

        try {
          stream = await navigator.mediaDevices.getUserMedia(primaryConstraints);
        } catch {
          // Fallback 1: basic facingMode without resolution constraint (for mobile portrait)
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: 'user' },
              audio: false,
            });
          } catch {
            // Fallback 2: any video input
            stream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
          }
        }

        if (isMounted && stream) {
          streamRef.current = stream;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.setAttribute('playsinline', 'true');
            videoRef.current.setAttribute('webkit-playsinline', 'true');
            videoRef.current.play().catch((e) => {
              console.warn('Video play deferred:', e);
            });
          }
        }
      } catch (err: unknown) {
        if (isMounted) {
          const msg = err instanceof Error ? err.message : 'Camera failed to start';
          setCameraError(msg);
        }
      }
    };

    startCamera();

    return () => {
      isMounted = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [cameraActive, selectedCameraId, cameraRetryTick]);

  // 4. Live Multi-Face & Anti-Spoofing Recognition Loop
  useEffect(() => {
    const mobileBlocked = isMobileDevice && (!locationStamp?.isHQVerified || Boolean(locationError));
    if (!cameraActive || isVerifyingGPS || mobileBlocked) {
      return;
    }

    const interval = setInterval(async () => {
      if (!videoRef.current || !canvasRef.current || isScanningRef.current) return;

      const video = videoRef.current;
      if (video.readyState !== 4) return;

      const canvas = canvasRef.current;
      // Preserve native un-stretched aspect ratio of video stream
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      isScanningRef.current = true;
      setIsScanning(true);
      try {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // Neural multi-face detection with CompreFace-style margin & multi-sample evaluation
        const detected = await detectMultipleFacesFromCanvas(
          canvas,
          employees,
          config.minRecognitionConfidence,
          requireLiveness,
          config.minRecognitionMargin || 0.04
        );

        // Run Instant Passive Reflection/Bezel Anti-Spoofing & Zero-Friction Normalized 3D Micro-Liveness
        const updatedDetected: DetectedFaceSlot[] = detected.map((face) => {
          const passive = analyzePassiveSpoof(canvas, face.box);
          const matchedId = face.matchResult.matchedEmployee?.id;

          if (!passive.isLive && face.status === 'RECOGNIZED') {
            if (matchedId) resetPassiveMicroLiveness(matchedId);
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

          if (requireLiveness && face.status === 'RECOGNIZED' && matchedId && face.landmarks) {
            const microLive: PassiveMicroLivenessResult = evaluatePassiveMicroLiveness(matchedId, face.landmarks);

            if (!microLive.isLive || microLive.status === 'SPOOF') {
              return {
                ...face,
                status: 'SPOOF_SUSPECTED' as const,
                spoofReason: microLive.reason,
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

        // Active Liveness Challenge Evaluation if active challenge mode is enabled
        let challengePassed = true;
        if (activeChallengeMode && updatedDetected.length > 0 && updatedDetected[0].landmarks) {
          if (!livenessSessionRef.current) {
            livenessSessionRef.current = new ActiveLivenessSession();
          }
          const evalRes = livenessSessionRef.current.update(updatedDetected[0].landmarks as any);
          setActiveChallengeState({
            prompt: livenessSessionRef.current.challenge.prompt,
            hindiPrompt: livenessSessionRef.current.challenge.hindiPrompt,
            progress: evalRes.progress,
            completed: evalRes.completed,
          });
          challengePassed = evalRes.completed;
          if (evalRes.completed) {
            // Auto renew after 3 seconds for next person
            setTimeout(() => {
              livenessSessionRef.current?.reset();
              setActiveChallengeState(null);
            }, 3000);
          }
        } else if (!activeChallengeMode) {
          setActiveChallengeState(null);
        }

        // Determine matching employees in current frame
        const currentRecognizedEmpIds = new Set<string>();
        for (const face of updatedDetected) {
          if (face.status === 'RECOGNIZED' && face.matchResult.matchedEmployee) {
            currentRecognizedEmpIds.add(face.matchResult.matchedEmployee.id);
          }
        }

        // Grace-window Streak: allow 1-frame drop (<1500ms) so tilted/angled poses don't reset at 80%
        const frameGraceNow = Date.now();
        matchHistoryRef.current.forEach((entries, empId) => {
          if (!currentRecognizedEmpIds.has(String(empId))) {
            const lastSeen = entries[entries.length - 1]?.time || 0;
            if (frameGraceNow - lastSeen > 1500) {
              matchHistoryRef.current.delete(empId);
            }
          }
        });

        const requiredFrames = config.requiredConsecutiveFrames || 3;

        // Augment detected faces with live holding progress (0% to 100%)
        const facesWithProgress = updatedDetected.map((face) => {
          if (face.status === 'RECOGNIZED' && face.matchResult.matchedEmployee) {
            const empId = face.matchResult.matchedEmployee.id;
            const currentHistory = matchHistoryRef.current.get(empId) || [];
            const progress = Math.min(100, Math.round(((currentHistory.length + 1) / requiredFrames) * 100));
            return {
              ...face,
              holdingProgress: progress,
            };
          }
          return face;
        });

        setDetectedFaces(facesWithProgress);

        for (const face of updatedDetected) {
          if (face.status === 'RECOGNIZED' && face.matchResult.matchedEmployee && (!activeChallengeMode || challengePassed)) {
            const emp = face.matchResult.matchedEmployee;
            const nowMs = Date.now();
            const lastPunchTime = lastPunchCooldownRef.current.get(emp.id) || 0;
            const cooldownMs = config.cooldownMinutes * 60 * 1000;

            if (nowMs - lastPunchTime > cooldownMs) {
              const history = matchHistoryRef.current.get(emp.id) || [];
              
              // Only keep continuous recent frames within 1500ms gap
              const lastEntry = history[history.length - 1];
              const isContinuous = !lastEntry || (nowMs - lastEntry.time < 1500);

              const nextStreak = isContinuous ? [...history] : [];
              nextStreak.push({
                distance: face.matchResult.distance,
                margin: face.matchResult.margin || 0.05,
                time: nowMs,
              });
              matchHistoryRef.current.set(emp.id, nextStreak);

              if (nextStreak.length >= requiredFrames) {
                // Compute average distance and average margin across all confirmed frames
                const avgDist = nextStreak.reduce((acc, f) => acc + f.distance, 0) / nextStreak.length;
                const avgMargin = nextStreak.reduce((acc, f) => acc + f.margin, 0) / nextStreak.length;

                const enrolledCount = employees.filter(e => e.faceEnrolled && e.faceDescriptors && e.faceDescriptors.length > 0).length;
                const isConfirmedMargin =
                  enrolledCount <= 1 ||
                  avgDist <= config.minRecognitionConfidence - 0.02 ||
                  avgMargin >= (config.minRecognitionMargin || 0.03);
                if (avgDist <= config.minRecognitionConfidence && isConfirmedMargin) {
                  // Phase 3: Shift-Aware Punch Resolution (15-min minimum wait after IN or OUT)
                  const resolution = resolveShiftPunch(emp, attendanceRecords, config, new Date());
                  if (!resolution.allowed || resolution.action === 'REJECT') {
                    // Suppress rapid repeat notifications cleanly for this employee only (never block other faces in frame!)
                    lastPunchCooldownRef.current.set(emp.id, nowMs - cooldownMs + 8000);
                    matchHistoryRef.current.delete(emp.id);
                    if (resolution.reason) {
                      setPunchCooldownToast({ name: emp.name, reason: resolution.reason });
                      setTimeout(() => {
                        setPunchCooldownToast(prev => (prev?.name === emp.name ? null : prev));
                      }, 4000);
                    }
                    continue;
                  }

                  lastPunchCooldownRef.current.set(emp.id, nowMs);
                  matchHistoryRef.current.delete(emp.id); // Reset buffer on successful punch
                  resetPassiveMicroLiveness(emp.id); // Require fresh liveness for next person

                  // Extract wide-angle evidence snapshot with strict 1:1 square aspect ratio
                  let snapshotDataUrl: string | undefined;
                  try {
                    const snapCanvas = document.createElement('canvas');
                    // 300x300 strict 1:1 aspect ratio prevents any distortion or stretch
                    const targetSize = 300;
                    snapCanvas.width = targetSize;
                    snapCanvas.height = targetSize;
                    const sctx = snapCanvas.getContext('2d');
                    if (sctx) {
                      const faceX = (face.box.x / 100) * canvas.width;
                      const faceY = (face.box.y / 100) * canvas.height;
                      const faceW = (face.box.width / 100) * canvas.width;
                      const faceH = (face.box.height / 100) * canvas.height;

                      // Determine face center coordinate
                      const centerX = faceX + faceW / 2;
                      const centerY = faceY + faceH / 2;

                      // Square dimension: capture 2.2x face size to include shoulders, hands, phone/paper frame
                      const maxDim = Math.max(faceW, faceH);
                      let squareSize = maxDim * 2.2;

                      // Constrain square inside available canvas bounds
                      squareSize = Math.min(squareSize, canvas.width, canvas.height);

                      let cropX = centerX - squareSize / 2;
                      let cropY = centerY - squareSize / 2;

                      // Bound checks to maintain 1:1 without going outside canvas
                      if (cropX < 0) cropX = 0;
                      if (cropY < 0) cropY = 0;
                      if (cropX + squareSize > canvas.width) cropX = canvas.width - squareSize;
                      if (cropY + squareSize > canvas.height) cropY = canvas.height - squareSize;

                      sctx.drawImage(canvas, cropX, cropY, squareSize, squareSize, 0, 0, targetSize, targetSize);
                      snapshotDataUrl = snapCanvas.toDataURL('image/jpeg', 0.75);
                    }
                  } catch {
                    // snapshot optional
                  }

                  const timeStr = new Date().toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    hour12: true,
                  });

                  const evidence: PunchEvidenceMetadata = {
                    snapshotDataUrl,
                    similarity: Number((1 - avgDist).toFixed(4)),
                    margin: Number(avgMargin.toFixed(4)),
                    livenessScore: face.matchResult.isLive ? 0.95 : 0.2,
                    modelVersion: 'ArcFace-512D-MobileFaceNet',
                    deviceId: 'PK-TERMINAL-01',
                    geofenceStamp: locationStamp || undefined,
                    punchTimestamp: new Date().toISOString(),
                  };

                  playAttendanceConfirmationChime();

                  // Phase 4: Industrial Speaker Voice Greeting
                  if (voiceGreetingEnabled) {
                    voiceEngine.speakAttendanceConfirmation(emp.name, resolution.action, timeStr, {
                      language: voiceLanguage,
                    });
                  }

                  if (locationStamp && emp && emp.id) {
                    onRecordPunch(emp, resolution.action, locationStamp, evidence);
                  }

                  setRecentPunch({
                    employee: emp,
                    type: resolution.action,
                    time: timeStr,
                    confidence: face.matchResult.confidence,
                    isLive: face.matchResult.isLive,
                  });

                  setTimeout(() => {
                    setRecentPunch((prev) => (prev?.employee?.id === emp?.id ? null : prev));
                  }, 4500);
                }
              }
            }
          } else if (face.status === 'UNKNOWN' || face.status === 'SPOOF_SUSPECTED') {
            // Log unknown or suspicious face attempts with thumbnail
            const nowMs = Date.now();
            if (nowMs - lastUnknownLogTimeRef.current > 12000) {
              lastUnknownLogTimeRef.current = nowMs;
              try {
                const thumbCanvas = document.createElement('canvas');
                thumbCanvas.width = 100;
                thumbCanvas.height = 100;
                const tctx = thumbCanvas.getContext('2d');
                if (tctx) {
                  const bx = Math.max(0, (face.box.x / 100) * canvas.width);
                  const by = Math.max(0, (face.box.y / 100) * canvas.height);
                  const bw = Math.max(20, (face.box.width / 100) * canvas.width);
                  const bh = Math.max(20, (face.box.height / 100) * canvas.height);
                  tctx.drawImage(canvas, bx, by, bw, bh, 0, 0, 100, 100);
                  const thumbData = thumbCanvas.toDataURL('image/jpeg', 0.65);

                  const log: UnknownAttemptLog = {
                    id: `UNK-${nowMs}`,
                    timestamp: new Date().toLocaleTimeString('en-IN'),
                    date: todayStr,
                    thumbnailDataUrl: thumbData,
                    bestDistance: face.matchResult.distance,
                    closestEmployeeName: face.matchResult.secondBestEmployee?.name,
                    reason: face.status === 'SPOOF_SUSPECTED' ? 'Liveness failure (photo/screen spoof alert)' : 'Unenrolled biometric face',
                  };

                  const existing: UnknownAttemptLog[] = JSON.parse(
                    localStorage.getItem('pk_hr_unknown_attempts') || '[]'
                  );
                  localStorage.setItem('pk_hr_unknown_attempts', JSON.stringify([log, ...existing.slice(0, 49)]));
                  onLogUnknownAttempt?.(log);
                }
              } catch {
                // Thumbnail capture fail ignored
              }
            }
          }
        }
      } catch {
        // Recognition loop error ignored
      } finally {
        isScanningRef.current = false;
        setIsScanning(false);
      }
    }, 350); // High-Precision scan cycle: 350ms (~2.8 FPS) - 7 frames = exactly ~2.5 to 2.8s hold

    return () => clearInterval(interval);
  }, [
    cameraActive, 
    isVerifyingGPS, 
    locationError, 
    employees, 
    attendanceRecords, 
    config, 
    locationStamp, 
    todayStr, 
    requireLiveness,
    voiceGreetingEnabled,
    voiceLanguage,
    onRecordPunch
  ]);

  const todayPunches = (attendanceRecords || [])
    .filter((r) => r && r.id && r.date === todayStr)
    .sort((a, b) => (b.outTime || b.inTime || '').localeCompare(a.outTime || a.inTime || ''))
    .slice(0, 6);

  const activeLocation = PAINTKING_LOCATIONS.find((l) => l && l.id === HEAD_OFFICE_LOCATION_ID) || PAINTKING_LOCATIONS[0];
  const isLockedOut = Boolean(
    isMobileDevice && !isVerifyingGPS && (!locationStamp?.isHQVerified || Boolean(locationError))
  );

  return (
    <div className={kioskOnlyLocked ? 'w-screen h-screen overflow-hidden bg-[#17191c]' : 'space-y-6'}>
      {/* Top Geofence Status Banner (Hidden completely in Zero-Admin Kiosk Mode) */}
      {!kioskOnlyLocked && (
      <div className={`p-4 rounded-[20px] border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
        isLockedOut
          ? 'bg-[#fff1f2] border-[#fecdd3] text-[#9f1239]'
          : locationStamp?.isHQVerified
          ? 'bg-[#faf3e0] border-[#f4e5be] text-[#8a6521]'
          : 'bg-[#fafafb] border-[#ececec] text-[#17191c]'
      }`}>
        <div className="flex items-center gap-3">
          <div className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 ${
            isLockedOut ? 'bg-[#fee2e2] text-[#991b1b]' : 'bg-white text-[#c09748] shadow-2xs'
          }`}>
            {isLockedOut ? <ShieldAlert size={20} /> : <ShieldCheck size={20} />}
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] block">
                {isLockedOut
                  ? 'Head Office 20m Geofence Lock'
                  : isMobileDevice
                  ? 'Head Office 20m Mobile Lock Active'
                  : 'Company PC Kiosk Mode'}
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-white/80 border border-current/20">
                {activeLocation.name} (20m)
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                Anti-Spoofing: {requireLiveness ? 'ON' : 'OFF'}
              </span>
            </div>

            <p className="text-xs font-medium mt-0.5">
              {!isMobileDevice ? (
                'Desktop Computer detected — Location check not required on fixed company PC.'
              ) : isVerifyingGPS ? (
                'Verifying Mobile GPS within 20m of PaintKing Head Office...'
              ) : isLockedOut ? (
                locationError ||
                `Locked: ${locationStamp?.distanceToHQ ?? '—'}m away from PaintKing Head Office (Max allowed: 20m on Mobile).`
              ) : (
                `Head Office 20m Verified (${locationStamp?.distanceToHQ || 0}m from HQ center, accuracy ±${locationStamp?.accuracy || 0}m).`
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canManageKiosk && onSaveTemporaryLinks && (
            <button
              type="button"
              onClick={() => setShowTempLinksModal(true)}
              className="px-3.5 py-1.5 bg-white text-[#17191c] border border-[#dcdfe4] text-xs font-semibold rounded-full hover:bg-[#faf7ed] hover:border-[#f4e5be] transition cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
              title="Create expiring camera-only attendance link for late-working staff"
            >
              <Link2 size={13} className="text-[#c09748]" />
              <span>Temp Camera Link</span>
              {temporaryLinks.some((l) => !l.revoked && new Date(l.expiresAt).getTime() > Date.now()) && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold">
                  {temporaryLinks.filter((l) => !l.revoked && new Date(l.expiresAt).getTime() > Date.now()).length}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="px-3.5 py-1.5 bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-xs font-semibold rounded-full hover:bg-[#f4e5be] transition cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
            title="Expand Terminal Viewport to Full Screen Kiosk"
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            <span>{isFullscreen ? 'Exit Full Screen' : 'Full Screen Kiosk'}</span>
          </button>

          {isMobileDevice && (
            <button
              type="button"
              onClick={() => void refreshGPS(true)}
              className="px-3 py-1.5 bg-white text-xs font-semibold rounded-full border border-current/30 hover:bg-white/80 transition cursor-pointer flex items-center gap-1 shadow-2xs"
            >
              <RefreshCw size={12} className={isVerifyingGPS ? 'animate-spin' : ''} />
              <span>Recalibrate GPS</span>
            </button>
          )}

          {canManageKiosk && (
            <button
              onClick={() => setShowSettings(!showSettings)}
              className="px-3 py-1.5 bg-white text-xs font-semibold rounded-full border border-current/30 hover:bg-white/80 transition cursor-pointer flex items-center gap-1 shadow-2xs"
            >
              <Settings2 size={13} />
              <span>AI Config &amp; Security</span>
            </button>
          )}
        </div>
      </div>
      )}

      {/* Terminal Settings Drawer (Collapsible — HR/Admin only) */}
      {!kioskOnlyLocked && canManageKiosk && showSettings && (
        <div className="p-5 bg-white rounded-[24px] border border-[#ececec] shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#f2f2f3] pb-3">
            <div>
              <h3 className="text-xs font-serif text-[#17191c] uppercase tracking-wider flex items-center gap-2">
                <Sliders size={14} className="text-[#c09748]" />
                <span>AI Accuracy & Anti-Spoofing Security Panel</span>
              </h3>
              <p className="text-[11px] text-[#777b86]">
                Configure biometric sensitivity, liveness detection, and physical entrance cameras
              </p>
            </div>
            <button
              onClick={() => setShowSettings(false)}
              className="text-xs text-[#777b86] hover:text-[#17191c] cursor-pointer"
            >
              Done
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Security Sensitivity Preset */}
            <div>
              <label className="block text-[11px] font-semibold text-[#17191c] mb-1">
                Security Preset Level
              </label>
              <div className="flex gap-1.5 p-1 bg-[#fafafb] border border-[#ececec] rounded-[16px]">
                <button
                  type="button"
                  onClick={() => handlePresetChange('STRICT')}
                  className={`flex-1 py-1.5 text-[11px] font-semibold rounded-[12px] transition cursor-pointer ${
                    securityPreset === 'STRICT' ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]' : 'text-[#777b86]'
                  }`}
                >
                  Strict
                </button>
                <button
                  type="button"
                  onClick={() => handlePresetChange('NORMAL')}
                  className={`flex-1 py-1.5 text-[11px] font-semibold rounded-[12px] transition cursor-pointer ${
                    securityPreset === 'NORMAL' ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs' : 'text-[#777b86]'
                  }`}
                >
                  Balanced
                </button>
                <button
                  type="button"
                  onClick={() => handlePresetChange('FAST')}
                  className={`flex-1 py-1.5 text-[11px] font-semibold rounded-[12px] transition cursor-pointer ${
                    securityPreset === 'FAST' ? 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] shadow-2xs' : 'text-[#777b86]'
                  }`}
                >
                  Fast
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#17191c] mb-1">
                Camera Source (1080p Full HD Recommended)
              </label>
              <select
                value={selectedCameraId}
                onChange={(e) => setSelectedCameraId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#fafafb] border border-[#ececec] rounded-[16px] text-[#17191c] focus:outline-none focus:border-[#c09748]"
              >
                {cameraDevices.map((dev) => (
                  <option key={dev.deviceId} value={dev.deviceId}>
                    {dev.label || `Camera ${dev.deviceId.slice(0, 6)}`}
                  </option>
                ))}
                {cameraDevices.length === 0 && <option value="">Default Front Camera</option>}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#17191c] mb-1">
                Punch Cooldown (Minutes)
              </label>
              <input
                type="number"
                min={MIN_PUNCH_WAIT_MINUTES}
                step="1"
                max="120"
                value={Math.max(MIN_PUNCH_WAIT_MINUTES, config.cooldownMinutes)}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    cooldownMinutes: Math.max(MIN_PUNCH_WAIT_MINUTES, parseFloat(e.target.value) || MIN_PUNCH_WAIT_MINUTES),
                  })
                }
                className="w-full px-3 py-2 text-xs bg-[#fafafb] border border-[#ececec] rounded-[16px] text-[#17191c] focus:outline-none focus:border-[#c09748]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#17191c] mb-1">
                Min Wait After Punch IN / OUT (Min {MIN_PUNCH_WAIT_MINUTES}m)
              </label>
              <input
                type="number"
                min={MIN_PUNCH_WAIT_MINUTES}
                step="1"
                max="180"
                value={Math.max(MIN_PUNCH_WAIT_MINUTES, config.minPunchGapMinutes ?? MIN_PUNCH_WAIT_MINUTES)}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    minPunchGapMinutes: Math.max(MIN_PUNCH_WAIT_MINUTES, parseFloat(e.target.value) || MIN_PUNCH_WAIT_MINUTES),
                  })
                }
                className="w-full px-3 py-2 text-xs bg-[#fafafb] border border-[#ececec] rounded-[16px] text-[#17191c] focus:outline-none focus:border-[#c09748]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#17191c] mb-1">
                Multi-Frame Agreement (N Frames)
              </label>
              <input
                type="number"
                min="1"
                max="10"
                value={config.requiredConsecutiveFrames || 3}
                onChange={(e) => setConfig({ ...config, requiredConsecutiveFrames: parseInt(e.target.value) || 3 })}
                className="w-full px-3 py-2 text-xs bg-[#fafafb] border border-[#ececec] rounded-[16px] text-[#17191c] focus:outline-none focus:border-[#c09748]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#17191c] mb-1">
                Top-2 Separation Margin (Min Gap)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max="0.20"
                value={config.minRecognitionMargin || 0.04}
                onChange={(e) => setConfig({ ...config, minRecognitionMargin: parseFloat(e.target.value) || 0.04 })}
                className="w-full px-3 py-2 text-xs bg-[#fafafb] border border-[#ececec] rounded-[16px] text-[#17191c] focus:outline-none focus:border-[#c09748]"
              />
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-6 text-xs text-[#17191c]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={requireLiveness}
                onChange={(e) => setRequireLiveness(e.target.checked)}
                className="rounded border-[#dcdfe4] text-[#c09748] focus:ring-[#c09748]"
              />
              <span className="font-semibold text-[#8a6521] flex items-center gap-1">
                <Eye size={13} className="text-[#c09748]" />
                <span>Passive Glare & Screen Anti-Spoof</span>
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={activeChallengeMode}
                onChange={(e) => {
                  setActiveChallengeMode(e.target.checked);
                  if (e.target.checked) {
                    livenessSessionRef.current = new ActiveLivenessSession();
                  } else {
                    livenessSessionRef.current = null;
                    setActiveChallengeState(null);
                  }
                }}
                className="rounded border-[#dcdfe4] text-[#c09748] focus:ring-[#c09748]"
              />
              <span className="font-semibold text-emerald-700 flex items-center gap-1">
                <Zap size={13} className="text-emerald-600" />
                <span>Active Liveness Challenge (Blink / Head Turn / Smile)</span>
              </span>
            </label>

            <span className="text-[11px] font-medium text-[#777b86]">
              {isMobileDevice
                ? 'Mobile GPS: Mandatory Head Office (20m)'
                : 'Desktop PC Mode: GPS Bypassed'}
            </span>

            {/* Voice Audio Speaker Settings */}
            <div className="flex items-center gap-2 border-l border-[#dcdfe4] pl-3">
              <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={voiceGreetingEnabled}
                  onChange={(e) => setVoiceGreetingEnabled(e.target.checked)}
                  className="rounded border-[#dcdfe4] text-[#c09748] focus:ring-[#c09748]"
                />
                <span className="font-semibold text-[#17191c] flex items-center gap-1">
                  {voiceGreetingEnabled ? <Volume2 size={13} className="text-[#c09748]" /> : <VolumeX size={13} className="text-[#979799]" />}
                  <span>Voice Speaker</span>
                </span>
              </label>

              {voiceGreetingEnabled && (
                <select
                  value={voiceLanguage}
                  onChange={(e) => setVoiceLanguage(e.target.value as any)}
                  className="bg-[#fafafb] border border-[#dcdfe4] rounded-lg px-2 py-0.5 text-[11px] font-semibold text-[#17191c] focus:outline-none"
                >
                  <option value="hi-IN">हिन्दी (Hindi)</option>
                  <option value="en-IN">English (Indian)</option>
                </select>
              )}
            </div>

            {/* Shift Mode Selector */}
            <div className="flex items-center gap-1.5 ml-auto text-xs">
              <span className="text-[#777b86] font-medium">Terminal Mode:</span>
              <select
                value={config.terminalMode || 'AUTO'}
                onChange={(e) => setConfig({ ...config, terminalMode: e.target.value as any })}
                className="bg-[#fafafb] border border-[#dcdfe4] rounded-lg px-2 py-1 text-xs font-semibold text-[#17191c] focus:outline-none focus:border-[#c09748]"
              >
                <option value="AUTO">Auto (Smart IN / OUT)</option>
                <option value="FIXED_IN">Fixed IN Only (Turnstile)</option>
                <option value="FIXED_OUT">Fixed OUT Only (Exit Gate)</option>
              </select>
            </div>
          </div>

          {/* Scheduled Auto-Start / Auto-Stop & Pure Kiosk Options */}
          <div className="pt-3 border-t border-[#f2f2f3] flex flex-wrap items-center gap-4 text-xs text-[#17191c]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.pureCameraKioskMode !== false}
                onChange={(e) => setConfig({ ...config, pureCameraKioskMode: e.target.checked })}
                className="rounded border-[#dcdfe4] text-[#c09748] focus:ring-[#c09748]"
              />
              <span className="font-semibold">Pure Live Camera View in Full Screen</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(config.autoScheduleEnabled)}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  setConfig({ ...config, autoScheduleEnabled: enabled });
                  if (!enabled) setCameraActive(true);
                }}
                className="rounded border-[#dcdfe4] text-[#c09748] focus:ring-[#c09748]"
              />
              <span className="font-semibold text-[#8a6521] flex items-center gap-1">
                <Clock size={13} className="text-[#c09748]" />
                <span>Auto Camera Schedule Window</span>
              </span>
            </label>

            {config.autoScheduleEnabled && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] text-[#777b86]">ON:</span>
                <input
                  type="time"
                  value={config.scheduleStartTime || '08:00'}
                  onChange={(e) => setConfig({ ...config, scheduleStartTime: e.target.value })}
                  className="px-2 py-1 rounded-lg bg-[#fafafb] border border-[#dcdfe4] font-mono text-xs"
                />
                <span className="text-[11px] text-[#777b86]">OFF:</span>
                <input
                  type="time"
                  value={config.scheduleEndTime || '21:00'}
                  onChange={(e) => setConfig({ ...config, scheduleEndTime: e.target.value })}
                  className="px-2 py-1 rounded-lg bg-[#fafafb] border border-[#dcdfe4] font-mono text-xs"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Expanded Kiosk Viewport */}
      <div
        ref={kioskContainerRef}
        className={`relative overflow-hidden bg-[#17191c] border border-[#ececec] shadow-md flex items-center justify-center transition-all duration-300 ${
          isFullscreen
            ? 'fixed inset-0 z-50 rounded-none w-screen h-screen'
            : 'rounded-[24px] w-full min-h-[500px] h-[580px] sm:h-[620px]'
        }`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover scale-x-[-1] transition-opacity duration-300 ${
            isLockedOut ? 'opacity-20 blur-sm' : 'opacity-100'
          }`}
        />
            
            <canvas ref={canvasRef} className="hidden" />

            {/* Locked Out Overlay */}
            {isLockedOut && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#17191c]/90 backdrop-blur-xs text-white z-20">
                <ShieldAlert size={48} className="text-[#f43f5e] mb-3 animate-bounce" />
                <h3 className="text-xl font-serif">Head Office 20m Location Required</h3>
                <p className="text-xs text-[#dcdfe4] max-w-md mt-1 leading-relaxed">
                  {locationError ||
                    `You are ${locationStamp?.distanceToHQ ?? '—'}m away from PaintKing Head Office. On mobile devices, face attendance works only within 20m of Head Office.`}
                </p>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void refreshGPS(true)}
                    className="px-4 py-2 bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] text-xs font-semibold rounded-full transition cursor-pointer"
                  >
                    Retry GPS Check (20m)
                  </button>
                </div>
              </div>
            )}

            {/* Scheduled Off Window Overlay */}
            {isScheduledOff && !isLockedOut && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#17191c]/95 backdrop-blur-xs text-white z-25">
                <Clock size={44} className="text-[#c09748] mb-3" />
                <h3 className="text-xl font-serif">Attendance Camera Scheduled OFF</h3>
                <p className="text-xs text-[#dcdfe4] max-w-md mt-1.5 leading-relaxed">
                  Daily schedule window: <strong className="text-[#f4e5be]">{config.scheduleStartTime || '08:00'}</strong> to{' '}
                  <strong className="text-[#f4e5be]">{config.scheduleEndTime || '21:00'}</strong>. Camera aur face detection next active window par khud start ho jayega.
                </p>
              </div>
            )}

            {/* Camera Error / Permission Overlay */}
            {cameraError && !isLockedOut && !isScheduledOff && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#17191c]/95 backdrop-blur-xs text-white z-25">
                <Camera size={44} className="text-amber-400 mb-3 animate-pulse" />
                <h3 className="text-lg font-serif">Camera Access Issue</h3>
                <p className="text-xs text-[#dcdfe4] max-w-md mt-1.5 leading-relaxed bg-white/5 p-3 rounded-[16px] border border-white/10">
                  {cameraError}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    onClick={() => {
                      setCameraActive(false);
                      setTimeout(() => setCameraActive(true), 150);
                    }}
                    className="px-4 py-2 bg-[#f2f2f3] text-[#17191c] text-xs font-semibold rounded-full hover:bg-[#e5e7eb] transition cursor-pointer"
                  >
                    Retry Camera
                  </button>
                </div>
              </div>
            )}

            {/* Active Terminal HUD Overlay */}
            {!isLockedOut && !isScheduledOff && (() => {
              const isPureKiosk = isFullscreen && config.pureCameraKioskMode !== false;
              return (
              <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-6">
                
                {/* HUD Top Bar (Pure Kiosk hides Neural Engine pill for clean full-screen video) */}
                <div className={`flex items-center text-white/90 ${isPureKiosk ? 'justify-end' : 'justify-between'}`}>
                  {!isPureKiosk && (
                    <div className="flex items-center gap-2 bg-[#17191c]/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10 text-xs">
                      <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="font-mono text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                        <Users size={12} className="text-[#c09748]" />
                        <span>Neural Engine: ResNet-34 + Anti-Spoof</span>
                      </span>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-2 bg-[#17191c]/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10 text-xs font-mono">
                      <Clock size={13} className="text-[#c09748]" />
                      <span>{nowClock.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>

                    {kioskOnlyLocked ? (
                      onKioskSwitchAccount ? (
                        <button
                          type="button"
                          onClick={() => setShowAdminSignInPrompt(true)}
                          className="flex items-center gap-1.5 bg-[#17191c]/70 hover:bg-[#17191c]/90 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/20 text-xs text-white/85 transition pointer-events-auto cursor-pointer shadow-sm active:scale-95"
                          title="Admin Login (Email & Password required)"
                        >
                          <Lock size={12} className="text-[#c09748]" />
                          <span className="hidden sm:inline">Admin Login</span>
                        </button>
                      ) : null
                    ) : (
                      <button
                        type="button"
                        onClick={toggleFullscreen}
                        className="flex items-center gap-1.5 bg-[#17191c]/70 hover:bg-[#17191c]/90 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/20 text-xs text-white transition pointer-events-auto cursor-pointer shadow-sm active:scale-95"
                        title={isFullscreen ? 'Exit Full Screen' : 'Full Screen View'}
                      >
                        {isFullscreen ? <Minimize2 size={12} className="text-[#c09748]" /> : <Maximize2 size={12} className="text-[#c09748]" />}
                        <span className="hidden sm:inline">{isFullscreen ? 'Exit' : 'Full Screen'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* ACTIVE LIVENESS CHALLENGE HUD BANNER */}
                {activeChallengeState && (
                  <div className="mt-3 flex items-center justify-center">
                    <div className="bg-[#17191c]/85 border-2 border-[#c09748] rounded-[20px] px-5 py-2.5 shadow-2xl backdrop-blur-md flex items-center gap-3.5 text-white animate-pulse">
                      <Zap size={20} className="text-[#c09748] animate-bounce" />
                      <div>
                        <div className="text-[11px] font-mono uppercase tracking-wider text-[#f4e5be]">
                          Active Liveness Challenge / लाइव सत्यापन
                        </div>
                        <div className="text-sm font-bold text-white">
                          {activeChallengeState.prompt} • <span className="text-amber-300 font-normal">{activeChallengeState.hindiPrompt}</span>
                        </div>
                      </div>
                      <div className="w-16 bg-white/20 rounded-full h-2 overflow-hidden border border-white/30 ml-2">
                        <div
                          className="bg-emerald-400 h-full transition-all duration-200"
                          style={{ width: `${activeChallengeState.progress}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {punchCooldownToast && !recentPunch && (
                  <div className="self-center z-20 pointer-events-none">
                    <div className="bg-[#17191c]/90 border border-[#c09748]/70 rounded-[16px] px-4 py-2 shadow-xl backdrop-blur-md flex items-center gap-2.5 text-white text-xs">
                      <Clock size={14} className="text-[#c09748] shrink-0" />
                      <span>
                        <strong className="font-semibold text-[#f4e5be]">{punchCooldownToast.name}:</strong>{' '}
                        {punchCooldownToast.reason}
                      </span>
                    </div>
                  </div>
                )}

                {/* DYNAMIC MULTI-FACE BOUNDING BOXES */}
                <div className="absolute inset-0 pointer-events-none">
                  {(() => {
                    const seenSlotKeys = new Set<string>();
                    return detectedFaces.map((slot) => {
                      const isRecognized = slot.status === 'RECOGNIZED';
                      const isSpoof = slot.status === 'SPOOF_SUSPECTED';
                      const matchedEmp = slot.matchResult.matchedEmployee;
                      const empName = isRecognized ? matchedEmp?.name : undefined;
                      const progress = slot.holdingProgress || 0;
                      const isConfirmed = progress >= 100;

                      // Mirror-align X coordinate with CSS scale-x-[-1] video preview
                      const mirroredLeft = Math.max(0, Math.min(100, 100 - slot.box.x - slot.box.width));

                      // Stable independent identity key so boxes never slide/jump between two faces
                      const baseKey =
                        isRecognized && matchedEmp?.id
                          ? `emp-${matchedEmp.id}`
                          : `anon-${slot.status}-${Math.round(mirroredLeft / 12)}-${Math.round(slot.box.y / 12)}`;
                      let uniqueKey = baseKey;
                      let dupIdx = 1;
                      while (seenSlotKeys.has(uniqueKey)) {
                        uniqueKey = `${baseKey}-${dupIdx}`;
                        dupIdx += 1;
                      }
                      seenSlotKeys.add(uniqueKey);

                      const cornerTone = isRecognized
                        ? isConfirmed
                          ? 'border-emerald-400 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
                          : 'border-[#c09748] drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
                        : isSpoof
                          ? 'border-rose-400 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
                          : 'border-white/75 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]';

                      const tickTone = isRecognized
                        ? isConfirmed
                          ? 'bg-emerald-400/75'
                          : 'bg-[#f4e5be]/75'
                        : isSpoof
                          ? 'bg-rose-400/80'
                          : 'bg-white/45';

                      const stripeTone = isRecognized
                        ? isConfirmed
                          ? 'border-l-emerald-400'
                          : 'border-l-[#c09748]'
                        : isSpoof
                          ? 'border-l-rose-400'
                          : 'border-l-white/60';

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
                          {/* Sharp 90-Degree Open Optical Corner Reticles (Zero Rounded Box) */}
                          <div className={`absolute top-0 left-0 w-4 h-4 sm:w-5 sm:h-5 border-t-[2.5px] border-l-[2.5px] ${cornerTone}`} />
                          <div className={`absolute top-0 right-0 w-4 h-4 sm:w-5 sm:h-5 border-t-[2.5px] border-r-[2.5px] ${cornerTone}`} />
                          <div className={`absolute bottom-0 left-0 w-4 h-4 sm:w-5 sm:h-5 border-b-[2.5px] border-l-[2.5px] ${cornerTone}`} />
                          <div className={`absolute bottom-0 right-0 w-4 h-4 sm:w-5 sm:h-5 border-b-[2.5px] border-r-[2.5px] ${cornerTone}`} />

                          {/* Subtle Precision Crosshair Edge Ticks */}
                          <div className={`absolute top-0 left-1/2 -translate-x-1/2 w-[1.5px] h-1.5 ${tickTone}`} />
                          <div className={`absolute left-0 top-1/2 -translate-y-1/2 h-[1.5px] w-1.5 ${tickTone}`} />
                          <div className={`absolute right-0 top-1/2 -translate-y-1/2 h-[1.5px] w-1.5 ${tickTone}`} />

                          {/* Enterprise Telemetry Header Plate */}
                          <div
                            className={`absolute -top-7 left-0 px-2.5 py-0.5 rounded-[3px] bg-[#17191c]/92 backdrop-blur-md border border-white/15 border-l-[2.5px] ${stripeTone} text-[11px] font-medium flex items-center gap-2 whitespace-nowrap shadow-md`}
                          >
                            {isRecognized ? (
                              <>
                                <CheckCircle2
                                  size={11}
                                  className={isConfirmed ? 'text-emerald-400 shrink-0' : 'text-[#c09748] shrink-0'}
                                />
                                <span className="font-semibold tracking-tight text-white">{empName}</span>
                                <span className="text-[10px] font-mono text-[#f4e5be] border-l border-white/15 pl-1.5">
                                  {slot.matchResult.confidence}%
                                </span>
                              </>
                            ) : isSpoof ? (
                              <>
                                <AlertTriangle size={11} className="text-rose-400 shrink-0" />
                                <span className="text-rose-200 tracking-tight">Photo / Screen Blocked</span>
                              </>
                            ) : (
                              <>
                                <UserX size={11} className="text-white/65 shrink-0" />
                                <span className="text-white/85 tracking-tight">Unregistered</span>
                              </>
                            )}
                          </div>

                          {/* Integrated Razor-Slim 2px Biometric Scan Progress Along Bottom Edge */}
                          {isRecognized && (
                            <div className="absolute bottom-0 inset-x-4 sm:inset-x-5 flex flex-col items-end gap-0.5">
                              <span
                                className={`px-1.5 py-[1px] rounded-[2px] bg-[#17191c]/88 text-[9px] font-mono font-semibold uppercase tracking-wider ${
                                  isConfirmed ? 'text-emerald-300' : 'text-[#f4e5be]'
                                }`}
                              >
                                {isConfirmed
                                  ? 'Verified'
                                  : `Lock ${Math.max(1, Math.ceil((100 - progress) / 33))}s`}
                              </span>
                              <div className="w-full h-[2.5px] bg-white/15 overflow-hidden">
                                <div
                                  className={`h-full transition-[width] duration-150 ${
                                    isConfirmed
                                      ? 'bg-emerald-400'
                                      : 'bg-gradient-to-r from-[#c09748] to-[#f4e5be]'
                                  }`}
                                  style={{ width: `${progress}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()}

                  {/* Fallback Static Gold Frame (Hidden in Pure Live Camera Full Screen) */}
                  {detectedFaces.length === 0 && !isPureKiosk && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="relative w-[240px] h-[300px] flex items-center justify-center">
                        <div className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-[#c09748]" />
                        <div className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-[#c09748]" />
                        <div className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-[#c09748]" />
                        <div className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-[#c09748]" />
                        <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-[#c09748] to-transparent opacity-80 animate-pulse" />
                        <span className="absolute bottom-3 text-[10px] text-white/80 font-mono uppercase tracking-widest bg-[#17191c]/70 px-2 py-0.5 rounded-full">
                          Multi-Face Scan Ready
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* HUD Bottom Bar */}
                {!isPureKiosk && (
                  <div className="flex items-center justify-between text-white/80 text-[11px] z-10">
                    <span className="bg-[#17191c]/60 backdrop-blur-md px-3 py-1 rounded-full border border-white/10">
                      Location: {activeLocation.name}
                    </span>
                    <span className="bg-[#17191c]/60 backdrop-blur-md px-3 py-1 rounded-full border border-white/10 font-mono">
                      Enrolled Roster: {employees.filter((e) => e.faceEnrolled).length}
                    </span>
                  </div>
                )}
              </div>
              );
            })()}

            {/* Real-time Match Success Popup Banner */}
            {recentPunch && (
              <div className="absolute bottom-6 inset-x-4 sm:inset-x-6 z-30 animate-in slide-in-from-bottom duration-300">
                <div className="p-4 bg-white/96 backdrop-blur-md rounded-[20px] border border-[#f4e5be] shadow-xl flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-12 w-12 rounded-full overflow-hidden bg-[#faf3e0] border border-[#f4e5be] flex items-center justify-center shrink-0">
                      {recentPunch.employee.avatarUrl ? (
                        <img src={recentPunch.employee.avatarUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-base font-serif font-semibold text-[#8a6521]">
                          {recentPunch.employee.name[0]}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                          recentPunch.type === 'IN'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be]'
                        }`}>
                          Check {recentPunch.type} Successful
                        </span>
                        <span className="text-[10px] font-mono text-[#8a6521] bg-[#faf7ed] px-2 py-0.5 rounded-full border border-[#f4e5be]">
                          Match: {recentPunch.confidence}% • Live
                        </span>
                      </div>
                      <h4 className="text-base sm:text-lg font-serif text-[#17191c] mt-0.5 truncate">
                        {recentPunch.type === 'IN'
                          ? `Welcome, ${recentPunch.employee.name}`
                          : `Bye, ${recentPunch.employee.name}`}
                      </h4>
                      <p className="text-[11px] text-[#777b86] truncate">
                        {recentPunch.employee.department} • Time: {recentPunch.time}
                      </p>
                    </div>
                  </div>

                  <div className="h-10 w-10 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] flex items-center justify-center shrink-0">
                    <CheckCircle2 size={20} className="text-[#c09748]" />
                  </div>
                </div>
              </div>
            )}
            {/* Admin Sign-In Switch Prompt (Zero-Admin Kiosk Only) */}
            {kioskOnlyLocked && showAdminSignInPrompt && onKioskSwitchAccount && (
              <div className="fixed inset-0 z-50 bg-[#17191c]/80 backdrop-blur-sm flex items-center justify-center p-4">
                <div className="bg-white rounded-[24px] border border-[#ececec] max-w-sm w-full p-6 shadow-2xl space-y-4 text-center">
                  <div className="w-11 h-11 rounded-full bg-[#faf3e0] border border-[#f4e5be] text-[#8a6521] flex items-center justify-center mx-auto">
                    <Lock size={20} />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-serif font-normal text-[#17191c]">
                      Open Admin Login?
                    </h3>
                    <p className="text-xs text-[#777b86] leading-relaxed">
                      Kiosk session will sign out and open the login screen. Full Admin ERP access unlocks only with your Admin Email &amp; Password.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAdminSignInPrompt(false)}
                      className="px-4 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition cursor-pointer"
                    >
                      Stay in Kiosk
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAdminSignInPrompt(false);
                        onKioskSwitchAccount();
                      }}
                      className="px-4 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer"
                    >
                      Go to Admin Login
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Today's Live Attendance Audit Trail (Hidden in locked Face Kiosk mode) */}
          {!kioskOnlyLocked && (
          <div className="p-6 bg-white rounded-[24px] border border-[#ececec] shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#f2f2f3] pb-4 gap-2">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#c09748] block">
                  Today's Audit Trail
                </span>
                <h3 className="text-base font-serif text-[#17191c] mt-0.5">
                  Live Punch Stream & Attendance Verification
                </h3>
              </div>
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1.5 text-xs text-[#777b86]">
                  <MapPin size={13} className="text-[#c09748]" />
                  <span>Geofence {activeLocation.radiusMeters}m Active</span>
                </span>
                <span className="text-xs px-3 py-1 rounded-full bg-[#fafafb] border border-[#ececec] text-[#17191c] font-semibold">
                  {todayPunches.length} recorded
                </span>
              </div>
            </div>

            {/* Punch Stream Grid: 3 columns on desktop, 1 on mobile */}
            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[320px] overflow-y-auto pr-1">
              {todayPunches.map((rec) => {
                if (!rec || !rec.id) return null;
                const initialChar = (rec.employeeName && rec.employeeName.trim()[0]) || 'E';
                return (
                  <div
                    key={rec.id}
                    className="p-3.5 rounded-[18px] bg-[#fafafb] border border-[#ececec] flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="h-9 w-9 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] flex items-center justify-center font-bold text-xs shrink-0">
                        {initialChar}
                      </div>
                      <div>
                        <span className="font-semibold text-[#17191c] block truncate max-w-[130px]">
                          {rec.employeeName || 'Employee'}
                        </span>
                        <span className="text-[10px] text-[#777b86] block">
                          {rec.department || 'Operations'}
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                        rec.outTime
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : rec.status === 'LATE'
                          ? 'bg-rose-50 text-rose-800 border border-rose-200'
                          : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      }`}>
                        {rec.outTime ? `OUT: ${rec.outTime}` : `IN: ${rec.inTime}`}
                      </span>
                      <span className="text-[9px] text-[#979799] block mt-0.5">
                        {rec.inLocation?.isHQVerified ? 'Verified at HQ' : 'Remote'}
                      </span>
                    </div>
                  </div>
                );
              })}

              {todayPunches.length === 0 && (
                <div className="col-span-full py-10 text-center text-[#979799]">
                  <Clock size={28} className="mx-auto mb-2 opacity-50" />
                  <p className="text-xs">No attendance punches recorded yet today</p>
                  <p className="text-[11px] mt-0.5">Faces recognized at the terminal will appear here automatically.</p>
                </div>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-[#f2f2f3] flex items-center justify-between text-[11px] text-[#777b86]">
              <span className="flex items-center gap-1">
                <MapPin size={12} className="text-[#c09748]" />
                <span>Geofence {activeLocation.radiusMeters}m Active</span>
              </span>
              <span className="text-[#17191c] font-medium">Auto-Cooldown {Math.max(MIN_PUNCH_WAIT_MINUTES, config.cooldownMinutes)}m</span>
            </div>
          </div>
          )}

          {!kioskOnlyLocked && canManageKiosk && onSaveTemporaryLinks && (
            <TemporaryAttendanceLinksModal
              isOpen={showTempLinksModal}
              onClose={() => setShowTempLinksModal(false)}
              links={temporaryLinks}
              onSaveLinks={onSaveTemporaryLinks}
              activePlant={activePlant}
              createdBy={createdBy}
              employees={employees}
            />
          )}
    </div>
  );
};
