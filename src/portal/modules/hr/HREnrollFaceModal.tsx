import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { 
  Camera,
  X, 
  Check, 
  RefreshCw, 
  RotateCw,
  Upload, 
  Smile, 
  Glasses, 
  ArrowLeft, 
  ArrowRight, 
  ArrowUp, 
  ArrowDown,
  CornerDownLeft,
  CornerDownRight,
  UserCheck,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  MapPin,
  Zap
} from 'lucide-react';
import {
  HEAD_OFFICE_LOCATION_ID,
  getVerifiedDeviceLocation,
  isMobileBrowserDevice,
} from '../../services/geofenceService';
import { Employee, EnrollmentQualityDetails } from '../../types/hrAttendanceTypes';
import { 
  loadFaceModels,
  computeMasterVector,
  checkDuplicateFace,
  assessEnrollmentQuality,
  playAttendanceConfirmationChime,
  extractBiometricBaseline,
  estimateHeadPoseFromLandmarks,
  EnrollmentBaseline,
  generateFaceEmbedding512,
  detectSingleFaceWithTiltSupport
} from '../../services/faceRecognitionService';

interface ServerDuplicateCheckMatch {
  isDuplicate: boolean;
  duplicateEmployeeId?: string;
  duplicateEmployeeName?: string;
  duplicateDesignation?: string;
  duplicateDepartment?: string;
  distance?: number;
}

interface HREnrollFaceModalProps {
  employee: Employee;
  allEmployees?: Employee[];
  isOpen: boolean;
  onClose: () => void;
  onSaveFaceDescriptors: (empId: string, descriptors: number[][], avatarUrl?: string) => void;
  skipInternalSuccessScreen?: boolean;
  onCheckServerDuplicate?: (descriptor: number[]) => Promise<ServerDuplicateCheckMatch | null>;
  allowDuplicateOverride?: boolean;
}

interface PoseInstruction {
  id: number;
  title: string;
  subtitle: string;
  hindiInstruction: string;
  icon: React.ReactNode;
  guideVisual: string;
  category?: 'STANDARD' | 'SPECTACLES' | 'APPEARANCE';
}

export const HREnrollFaceModal: React.FC<HREnrollFaceModalProps> = ({
  employee,
  allEmployees = [],
  isOpen,
  onClose,
  onSaveFaceDescriptors,
  skipInternalSuccessScreen = false,
  onCheckServerDuplicate,
  allowDuplicateOverride = true,
}) => {
  const [wearsGlasses, setWearsGlasses] = useState<boolean>(() => {
    return employee?.wearsGlasses ?? false;
  });
  const [cameraRotation, setCameraRotation] = useState<0 | 90 | 180 | 270>(0);

  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const currentStepIndexRef = useRef<number>(0);
  useEffect(() => {
    currentStepIndexRef.current = currentStepIndex;
  }, [currentStepIndex]);

  const [capturedPoses, setCapturedPoses] = useState<{ stepId: number; label: string; descriptor: number[]; imgDataUrl: string }[]>([]);
  const capturedPosesRef = useRef<{ stepId: number; label: string; descriptor: number[]; imgDataUrl: string }[]>([]);
  useEffect(() => {
    capturedPosesRef.current = capturedPoses;
  }, [capturedPoses]);

  const [isProcessing, setIsProcessing] = useState(false);
  const [isMobileDevice] = useState<boolean>(() => isMobileBrowserDevice());
  const [isLocationChecking, setIsLocationChecking] = useState<boolean>(false);
  const [isLocationVerified, setIsLocationVerified] = useState<boolean>(() => !isMobileBrowserDevice());
  const [locationErrorMsg, setLocationErrorMsg] = useState<string | null>(null);
  const [locationDistanceMeters, setLocationDistanceMeters] = useState<number | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [justCapturedFlash, setJustCapturedFlash] = useState(false);

  // Real-time quality gate & visual tracker
  const [qualityDetails, setQualityDetails] = useState<EnrollmentQualityDetails | null>(null);
  const [detectedBox, setDetectedBox] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [topErrorMessage, setTopErrorMessage] = useState<string | null>(null);

  // Duplicate face block error
  const [duplicateError, setDuplicateError] = useState<{
    matchedEmployee: Employee;
    distance: number;
    similarity: number;
    pendingPose?: { stepId: number; label: string; descriptor: number[]; imgDataUrl: string };
  } | null>(null);
  const [adminOverrideReason, setAdminOverrideReason] = useState<string>('');
  const [showOverridePanel, setShowOverridePanel] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const isProcessingRef = useRef<boolean>(false);
  const bypassDuplicateCheckRef = useRef<boolean>(false);
  const baselineRef = useRef<EnrollmentBaseline | null>(null);

  const ALL_20_POSE_STEPS: PoseInstruction[] = [
    {
      id: 1,
      title: 'Straight Front',
      subtitle: 'Look directly at camera (Yaw 0°, Pitch 0°)',
      hindiInstruction: 'सीधा कैमरे की तरफ देखें (Straight Front)',
      icon: <UserCheck size={24} className="text-[#c09748]" />,
      guideVisual: 'CENTER',
      category: 'STANDARD',
    },
    {
      id: 2,
      title: 'Slight Left',
      subtitle: 'Turn head slightly left (~10°)',
      hindiInstruction: 'थोड़ा बायीं तरफ घुमाएं (Slight Left ~10°)',
      icon: <ArrowLeft size={24} className="text-[#c09748]" />,
      guideVisual: 'ARROW_LEFT',
      category: 'STANDARD',
    },
    {
      id: 3,
      title: 'Slight Right',
      subtitle: 'Turn head slightly right (~10°)',
      hindiInstruction: 'थोड़ा दायीं तरफ घुमाएं (Slight Right ~10°)',
      icon: <ArrowRight size={24} className="text-[#c09748]" />,
      guideVisual: 'ARROW_RIGHT',
      category: 'STANDARD',
    },
    {
      id: 6,
      title: 'Looking Up',
      subtitle: 'Tilt chin slightly upward (~10°)',
      hindiInstruction: 'ठोड़ी को थोड़ा ऊपर उठाएं (Look Up ~10°)',
      icon: <ArrowUp size={24} className="text-[#c09748]" />,
      guideVisual: 'ARROW_UP',
      category: 'STANDARD',
    },
    {
      id: 7,
      title: 'Looking Down',
      subtitle: 'Tilt chin slightly downward (~10°)',
      hindiInstruction: 'ठोड़ी को थोड़ा नीचे झुकाएं (Look Down ~10°)',
      icon: <ArrowDown size={24} className="text-[#c09748]" />,
      guideVisual: 'ARROW_DOWN',
      category: 'STANDARD',
    },
    {
      id: 8,
      title: 'Head Tilt Left',
      subtitle: 'Tilt head slightly to left shoulder (~10°)',
      hindiInstruction: 'सिर को बायीं तरफ झुकाएं (Tilt Left ~10°)',
      icon: <CornerDownLeft size={24} className="text-[#c09748]" />,
      guideVisual: 'TILT_LEFT',
      category: 'STANDARD',
    },
    {
      id: 9,
      title: 'Head Tilt Right',
      subtitle: 'Tilt head slightly to right shoulder (~10°)',
      hindiInstruction: 'सिर को दायीं तरफ झुकाएं (Tilt Right ~10°)',
      icon: <CornerDownRight size={24} className="text-[#c09748]" />,
      guideVisual: 'TILT_RIGHT',
      category: 'STANDARD',
    },
    {
      id: 13,
      title: 'Glasses – Straight Front',
      subtitle: 'Straight front with everyday spectacles',
      hindiInstruction: 'चश्मे के साथ सीधा देखें (Glasses Straight)',
      icon: <Glasses size={24} className="text-[#c09748]" />,
      guideVisual: 'CENTER_GLASSES',
      category: 'SPECTACLES',
    },
    {
      id: 14,
      title: 'Glasses – Slight Left',
      subtitle: 'Turn head slightly left (~10°) with spectacles',
      hindiInstruction: 'चश्मे के साथ थोड़ा बायीं तरफ घुमाएं (Glasses Slight Left ~10°)',
      icon: <Glasses size={24} className="text-[#c09748]" />,
      guideVisual: 'ARROW_LEFT_GLASSES',
      category: 'SPECTACLES',
    },
    {
      id: 15,
      title: 'Glasses – Slight Right',
      subtitle: 'Turn head slightly right (~10°) with spectacles',
      hindiInstruction: 'चश्मे के साथ थोड़ा दायीं तरफ घुमाएं (Glasses Slight Right ~10°)',
      icon: <Glasses size={24} className="text-[#c09748]" />,
      guideVisual: 'ARROW_RIGHT_GLASSES',
      category: 'SPECTACLES',
    },
    {
      id: 16,
      title: 'Glasses – Looking Up',
      subtitle: 'Tilt chin up with spectacles',
      hindiInstruction: 'चश्मे के साथ ऊपर देखें (Glasses Up)',
      icon: <Glasses size={24} className="text-[#c09748]" />,
      guideVisual: 'ARROW_UP_GLASSES',
      category: 'SPECTACLES',
    },
    {
      id: 17,
      title: 'Glasses – Looking Down',
      subtitle: 'Tilt chin down with spectacles',
      hindiInstruction: 'चश्मे के साथ नीचे देखें (Glasses Down)',
      icon: <Glasses size={24} className="text-[#c09748]" />,
      guideVisual: 'ARROW_DOWN_GLASSES',
      category: 'SPECTACLES',
    },
    {
      id: 18,
      title: 'Glasses – Head Tilt',
      subtitle: 'Tilt head with spectacles',
      hindiInstruction: 'चश्मे के साथ सिर झुकाएं (Glasses Tilt)',
      icon: <Glasses size={24} className="text-[#c09748]" />,
      guideVisual: 'TILT_GLASSES',
      category: 'SPECTACLES',
    },
  ];

  const POSE_STEPS = useMemo(() => {
    if (!wearsGlasses) {
      return ALL_20_POSE_STEPS.filter((p) => p.category !== 'SPECTACLES');
    }
    return ALL_20_POSE_STEPS;
  }, [wearsGlasses]);

  const currentPose = POSE_STEPS[Math.min(currentStepIndex, POSE_STEPS.length - 1)] || POSE_STEPS[0];

  useEffect(() => {
    loadFaceModels();
  }, []);

  const checkEnrollmentLocation = useCallback(async (forceFresh: boolean = false) => {
    if (!isMobileDevice) {
      setIsLocationVerified(true);
      setLocationErrorMsg(null);
      return;
    }
    setIsLocationChecking(true);
    setLocationErrorMsg(null);
    const res = await getVerifiedDeviceLocation(HEAD_OFFICE_LOCATION_ID, false, forceFresh);
    setLocationDistanceMeters(res.stamp.distanceToHQ);
    const verified = Boolean(res.stamp.isHQVerified && !res.error);
    setIsLocationVerified(verified);
    if (!verified) {
      setLocationErrorMsg(
        res.error ||
          `You are ${res.stamp.distanceToHQ}m away from PaintKing Head Office (Max allowed: 20m on Mobile).`
      );
    }
    setIsLocationChecking(false);
  }, [isMobileDevice]);

  useEffect(() => {
    if (!isOpen) return;
    void checkEnrollmentLocation(false);
  }, [isOpen, checkEnrollmentLocation]);

  // Start Camera Stream (runs ONLY after Mobile Head Office GPS <= 20m is verified; Desktop runs immediately)
  useEffect(() => {
    if (!isOpen || (isMobileDevice && !isLocationVerified)) return;

    let isMounted = true;
    const startCamera = async () => {
      try {
        setCameraError(null);
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Camera permission not available.');
        }

        let stream: MediaStream | null = null;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: 'user',
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        if (isMounted && stream) {
          streamRef.current = stream;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.setAttribute('playsinline', 'true');
            await videoRef.current.play().catch(() => {});
          }
        }
      } catch (err) {
        if (isMounted) {
          setCameraError(err instanceof Error ? err.message : 'Unable to access camera.');
        }
      }
    };

    startCamera();

    return () => {
      isMounted = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [isOpen, isMobileDevice, isLocationVerified]);

  // Complete and save enrollment
  const finalizeEnrollment = (allPoses: typeof capturedPoses) => {
    if (allPoses.length === 0) return;
    const rawDescriptors = allPoses.map((p) => p.descriptor);
    const masterVector = computeMasterVector(rawDescriptors);

    // Final security gate: Check master vector against existing enrolled staff (calibrated 0.58 threshold)
    if (!bypassDuplicateCheckRef.current && allEmployees.length > 0) {
      const dup = checkDuplicateFace(masterVector, allEmployees, employee.id, 0.58);
      if (dup.isDuplicate && dup.matchedEmployee) {
        const similarity = Math.round(Math.max(70, Math.min(99, (1 - dup.distance / 0.65) * 30 + 70)));
        setDuplicateError({
          matchedEmployee: dup.matchedEmployee,
          distance: dup.distance,
          similarity,
        });
        return; // Abort saving!
      }
    }

    const combinedDescriptors = [masterVector, ...rawDescriptors];
    const avatarUrl = allPoses[0].imgDataUrl;

    if (skipInternalSuccessScreen) {
      playAttendanceConfirmationChime();
      onSaveFaceDescriptors(employee.id, combinedDescriptors, avatarUrl);
      onClose();
      return;
    }

    setIsSuccessModalOpen(true);
    playAttendanceConfirmationChime();

    setTimeout(() => {
      onSaveFaceDescriptors(employee.id, combinedDescriptors, avatarUrl);
      onClose();
    }, 2000);
  };

  // One-click Reassign & Overwrite biometrics to current employee (handles test profiles / re-enrollment cleanly)
  const handleForceReassignToCurrent = () => {
    bypassDuplicateCheckRef.current = true;
    setDuplicateError(null);
    setTopErrorMessage(null);

    if (duplicateError?.pendingPose) {
      const pending = duplicateError.pendingPose;
      const currentList = capturedPosesRef.current;
      const updatedPoses = [...currentList.filter((p) => p.stepId !== pending.stepId), pending];
      setCapturedPoses(updatedPoses);

      if (currentStepIndexRef.current >= POSE_STEPS.length - 1) {
        finalizeEnrollment(updatedPoses);
      } else {
        setCurrentStepIndex((prev) => prev + 1);
      }
    } else if (capturedPosesRef.current.length >= POSE_STEPS.length) {
      finalizeEnrollment(capturedPosesRef.current);
    }
  };

  // Authorize Admin Override for duplicate face
  const handleAdminOverrideConfirm = () => {
    if (!adminOverrideReason.trim() || !duplicateError) return;
    handleForceReassignToCurrent();
    setAdminOverrideReason('');
    setShowOverridePanel(false);
  };

  // Canvas drawing helper respecting camera mounting rotation (0, 90, 180, 270)
  const drawFrameToCanvas = useCallback(
    (video: HTMLVideoElement, targetCanvas: HTMLCanvasElement) => {
      const isSideways = cameraRotation === 90 || cameraRotation === 270;
      const vW = video.videoWidth || 640;
      const vH = video.videoHeight || 480;
      targetCanvas.width = isSideways ? vH : vW;
      targetCanvas.height = isSideways ? vW : vH;
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return null;

      if (cameraRotation !== 0) {
        ctx.save();
        ctx.translate(targetCanvas.width / 2, targetCanvas.height / 2);
        ctx.rotate((cameraRotation * Math.PI) / 180);
        ctx.drawImage(video, -vW / 2, -vH / 2, vW, vH);
        ctx.restore();
      } else {
        ctx.drawImage(video, 0, 0, targetCanvas.width, targetCanvas.height);
      }
      return ctx;
    },
    [cameraRotation]
  );

  // Manual Pose Capture Trigger (operator or employee clicks the button)
  const handleCapturePose = useCallback(async () => {
    if (isProcessingRef.current) return;
    isProcessingRef.current = true;
    setIsProcessing(true);
    setTopErrorMessage(null);

    try {
      const activeIdx = currentStepIndexRef.current;
      const targetPose = POSE_STEPS[Math.min(activeIdx, POSE_STEPS.length - 1)] || POSE_STEPS[0];

      const video = videoRef.current;
      if (!video) {
        setTopErrorMessage('कैमरा उपलब्ध नहीं है (Camera not available).');
        return;
      }

      const canvas = document.createElement('canvas');
      const ctx = drawFrameToCanvas(video, canvas);
      if (!ctx) {
        setTopErrorMessage('कैमरा फ्रेम कैप्चर नहीं हो सका (Frame capture failed).');
        return;
      }

      const detection = await detectSingleFaceWithTiltSupport(canvas, {
        minConfidence: 0.16,
        includeExpressions: true,
        allowRotationFallback: true,
      });

      if (!detection) {
        setTopErrorMessage('चेहरा नहीं दिखा (Face not detected). कृपया कैमरे के ठीक सामने आएं और दोबारा क्लिक करें।');
        return;
      }

      // Explicit Quality & Pose Verification
      const quality = assessEnrollmentQuality(
        detection,
        ctx,
        canvas.width,
        canvas.height,
        targetPose.id,
        baselineRef.current
      );

      if (!quality.passed) {
        const errReason = quality.reasons.length > 0
          ? quality.reasons[0]
          : 'Pose match nahi hua. Kripya instruction ke mutabiq pose banayein aur retry karein.';
        setTopErrorMessage(errReason);
        return;
      }

      // Pose Approved! Generate 5-pt aligned 512-D embedding
      const base128 = detection.descriptor ? Array.from(detection.descriptor) : undefined;
      const descriptor = await generateFaceEmbedding512(
        canvas,
        detection.detection.box,
        base128,
        detection.landmarks
      );
      if (!descriptor || descriptor.length < 128 || !descriptor.every((v) => Number.isFinite(v))) {
        setTopErrorMessage('बायोमेट्रिक वेक्टर सही नहीं बना (Invalid embedding). कृपया दोबारा प्रयास करें।');
        return;
      }
      const imgDataUrl = canvas.toDataURL('image/jpeg', 0.85);

      const newPose = {
        stepId: targetPose.id,
        label: targetPose.title,
        descriptor,
        imgDataUrl,
      };

      // Strict Duplicate Face Check on Step 1 (Frontal Neutral): Blocks early if face belongs to another employee
      if (!bypassDuplicateCheckRef.current && activeIdx === 0) {
        if (allEmployees.length > 0) {
          const dup = checkDuplicateFace(descriptor, allEmployees, employee.id, 0.58);
          if (dup.isDuplicate && dup.matchedEmployee) {
            const similarity = Math.round(Math.max(70, Math.min(99, (1 - dup.distance / 0.65) * 30 + 70)));
            setDuplicateError({
              matchedEmployee: dup.matchedEmployee,
              distance: dup.distance,
              similarity,
              pendingPose: newPose,
            });
            return; // Strictly abort and block saving!
          }
        }
        if (onCheckServerDuplicate) {
          const serverDup = await onCheckServerDuplicate(descriptor);
          if (serverDup?.isDuplicate && serverDup.duplicateEmployeeName) {
            const dist = typeof serverDup.distance === 'number' ? serverDup.distance : 0.25;
            const similarity = Math.round(Math.max(70, Math.min(99, (1 - dist / 0.65) * 30 + 70)));
            setDuplicateError({
              matchedEmployee: {
                ...employee,
                id: serverDup.duplicateEmployeeId || 'PK-EMP-EXISTING',
                name: serverDup.duplicateEmployeeName,
                designation: serverDup.duplicateDesignation || 'Registered Staff',
                department: (serverDup.duplicateDepartment as Employee['department']) || employee.department,
              },
              distance: dist,
              similarity,
              pendingPose: newPose,
            });
            return; // Strictly abort on Step 1 before scanning extra angles!
          }
        }
      }

      // Store facial baseline from Step 1 (Neutral Frontal) or Step 3 Turn Sign
      if (activeIdx === 0 && detection.landmarks) {
        baselineRef.current = extractBiometricBaseline(detection.landmarks);
      } else if (activeIdx === 2 && detection.landmarks) {
        const p = estimateHeadPoseFromLandmarks(detection.landmarks, undefined, baselineRef.current);
        const effectiveYaw = p.eyeNoseYaw - (baselineRef.current?.restingYaw || 0);
        const sign = Math.sign(effectiveYaw || p.jawYaw) || 1;
        if (baselineRef.current) {
          baselineRef.current.step3YawSign = sign;
        } else {
          baselineRef.current = {
            ...extractBiometricBaseline(detection.landmarks),
            step3YawSign: sign,
          };
        }
      }

      // Approved! Flash feedback & audio chime
      playAttendanceConfirmationChime();
      setJustCapturedFlash(true);
      setTimeout(() => setJustCapturedFlash(false), 300);

      const currentList = capturedPosesRef.current;
      const updatedPoses = [...currentList.filter((p) => p.stepId !== targetPose.id), newPose];
      setCapturedPoses(updatedPoses);
      setTopErrorMessage(null);

      // Check if all poses are now completed
      const allRequiredCaptured = POSE_STEPS.every((s) =>
        updatedPoses.some((p) => p.stepId === s.id)
      );

      if (allRequiredCaptured) {
        finalizeEnrollment(updatedPoses);
      } else {
        // Move to next pose!
        const nextMissingIndex = POSE_STEPS.findIndex(
          (s) => !updatedPoses.some((p) => p.stepId === s.id)
        );
        if (nextMissingIndex !== -1) {
          setCurrentStepIndex(nextMissingIndex);
        } else if (activeIdx < POSE_STEPS.length - 1) {
          setCurrentStepIndex(activeIdx + 1);
        }
      }
    } catch (err) {
      console.warn('Capture pose error:', err);
      setTopErrorMessage('प्रक्रिया में त्रुटि (Processing error). कृपया दोबारा प्रयास करें।');
    } finally {
      isProcessingRef.current = false;
      setIsProcessing(false);
    }
  }, [allEmployees, employee, POSE_STEPS, drawFrameToCanvas, onCheckServerDuplicate]);

  // Live Face Detection Tracker Loop (runs every 180ms - purely visual tracking, NEVER auto-captures)
  useEffect(() => {
    if (!isOpen || isSuccessModalOpen || duplicateError || (isMobileDevice && !isLocationVerified)) {
      return;
    }

    const interval = setInterval(async () => {
      const video = videoRef.current;
      if (!video || video.readyState !== 4 || isProcessingRef.current) return;

      try {
        const offscreen = document.createElement('canvas');
        const ctx = drawFrameToCanvas(video, offscreen);
        if (!ctx) return;

        const activeIdx = currentStepIndexRef.current;
        const targetPose = POSE_STEPS[Math.min(activeIdx, POSE_STEPS.length - 1)] || POSE_STEPS[0];

        const det = await detectSingleFaceWithTiltSupport(offscreen, {
          minConfidence: 0.18,
          includeExpressions: true,
          allowRotationFallback: true,
        });

        if (det) {
          const box = det.detection.box;
          const pctX = (box.x / offscreen.width) * 100;
          const pctY = (box.y / offscreen.height) * 100;
          const pctW = (box.width / offscreen.width) * 100;
          const pctH = (box.height / offscreen.height) * 100;
          setDetectedBox({ x: pctX, y: pctY, width: pctW, height: pctH });

          const quality = assessEnrollmentQuality(
            det,
            ctx,
            offscreen.width,
            offscreen.height,
            targetPose.id,
            baselineRef.current
          );
          setQualityDetails(quality);
        } else {
          setDetectedBox(null);
          setQualityDetails(null);
        }
      } catch {
        // scan frame glitch ignored
      }
    }, 180);

    return () => clearInterval(interval);
  }, [isOpen, isSuccessModalOpen, duplicateError, isMobileDevice, isLocationVerified, POSE_STEPS, drawFrameToCanvas]);

  const handleReset = () => {
    baselineRef.current = null;
    setCapturedPoses([]);
    setCurrentStepIndex(0);
    isProcessingRef.current = false;
    bypassDuplicateCheckRef.current = false;
    setDuplicateError(null);
    setAdminOverrideReason('');
    setShowOverridePanel(false);
    setTopErrorMessage(null);
  };

  const getPoseLabel = (poseType?: string) => {
    switch (poseType) {
      case 'SMILE': return 'Smiling (मुस्कान)';
      case 'LEFT': return 'Turned Left (बाएं)';
      case 'RIGHT': return 'Turned Right (दाएं)';
      case 'UP': return 'Chin Up (ठोड़ी ऊपर)';
      case 'DOWN': return 'Looking Down (नीचे)';
      case 'TILT': return 'Head Tilt (झुका हुआ)';
      case 'NEUTRAL': return 'Straight (सीधा)';
      default: return 'Positioning...';
    }
  };

  if (!isOpen || !employee || !employee.id) return null;

  if (isMobileDevice && !isLocationVerified) {
    return (
      <div className="fixed inset-0 z-[9999] bg-[#17191c] flex flex-col items-center justify-center p-6 text-center select-none">
        <div className="max-w-sm w-full bg-white/5 border border-[#c09748]/35 rounded-[24px] p-6 space-y-4 text-white">
          <div className="w-14 h-14 rounded-full bg-[#faf3e0]/15 border border-[#c09748]/50 text-[#f4e5be] mx-auto flex items-center justify-center">
            <MapPin size={26} />
          </div>
          <div>
            <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#c09748]">
              Head Office 20m GPS Mandatory
            </p>
            <h3 className="text-lg font-serif text-white mt-1">
              {isLocationChecking ? 'Verifying Head Office Location...' : 'Location Verification Required'}
            </h3>
            <p className="text-xs text-[#dcdfe4] mt-1.5 leading-relaxed">
              {isLocationChecking
                ? 'Checking Mobile GPS coordinates against PaintKing Head Office (20m zone)...'
                : locationErrorMsg ||
                  `You are ${locationDistanceMeters ?? '—'}m away. Face enrollment on Mobile is permitted only within 20m of PaintKing Head Office.`}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              disabled={isLocationChecking}
              onClick={() => void checkEnrollmentLocation(true)}
              className="h-9 px-4 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <RefreshCw size={13} className={isLocationChecking ? 'animate-spin' : ''} />
              <span>{isLocationChecking ? 'Checking...' : 'Retry GPS Check'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[9999] bg-[#17191c] flex flex-col justify-between overflow-hidden select-none">
      
      {/* FULL SCREEN CAMERA PREVIEW */}
      <div className="relative flex-1 w-full h-full overflow-hidden flex items-center justify-center bg-[#17191c]">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{
            transform: `scaleX(-1) rotate(${cameraRotation}deg)`,
          }}
          className={`w-full h-full object-cover transition-all duration-200 ${
            justCapturedFlash ? 'opacity-40' : 'opacity-100'
          }`}
        />

        {/* TOP BAR: PaintKing Charcoal Glass Header */}
        <div className="absolute top-0 inset-x-0 p-3 sm:p-5 bg-gradient-to-b from-[#17191c]/95 via-[#17191c]/60 to-transparent flex items-center justify-between z-20 gap-2">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-full bg-[#faf3e0]/15 backdrop-blur-md border border-[#c09748]/45 flex items-center justify-center text-[#f4e5be] font-serif font-semibold text-sm sm:text-base shrink-0">
              {employee.name.charAt(0)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-white font-serif text-base sm:text-lg drop-shadow-sm leading-tight truncate">
                  {employee.name}
                </h3>
                <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-[#c09748]/20 text-[#f4e5be] border border-[#c09748]/40 font-medium tracking-wide hidden sm:inline-block">
                  Manual Capture
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-[#a3a6af] font-mono truncate">
                {employee.id} • Pose {currentStepIndex + 1}/{POSE_STEPS.length}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Camera Rotation Switcher (0, 90, 180, 270) */}
            <button
              type="button"
              onClick={() => {
                setCameraRotation((prev) => {
                  if (prev === 0) return 90;
                  if (prev === 90) return 180;
                  if (prev === 180) return 270;
                  return 0;
                });
              }}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#17191c]/80 backdrop-blur-md border border-white/15 text-xs text-white/90 hover:text-white hover:border-[#c09748]/60 transition cursor-pointer select-none"
              title="Camera Orientation: 0°, 90°, 180°, 270°"
            >
              <RotateCw size={12} className="text-[#c09748]" />
              <span className="font-mono text-[11px]">{cameraRotation}°</span>
            </button>

            {/* Wears Spectacles Toggle */}
            <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#17191c]/80 backdrop-blur-md border border-white/15 text-xs text-white cursor-pointer select-none hover:border-[#c09748]/60 transition">
              <Glasses size={13} className="text-[#c09748]" />
              <span className="text-white/85 hidden xs:inline text-[11px] font-medium">Glasses</span>
              <input
                type="checkbox"
                checked={wearsGlasses}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setWearsGlasses(checked);
                  setCurrentStepIndex(0);
                  setCapturedPoses([]);
                  setTopErrorMessage(null);
                }}
                className="w-3.5 h-3.5 accent-[#c09748] rounded cursor-pointer"
              />
            </label>

            {/* Live AI Detected Pose Badge */}
            {qualityDetails && (
              <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#17191c]/80 backdrop-blur-md border border-white/15 text-xs text-white">
                <Zap size={13} className="text-[#c09748]" />
                <span className="text-[#a3a6af]">AI Sees:</span>
                <span className="font-semibold text-[#f4e5be]">
                  {getPoseLabel(qualityDetails.detectedPose)}
                </span>
              </div>
            )}

            <button
              onClick={onClose}
              aria-label="Close"
              className="h-9 w-9 sm:h-10 sm:w-10 rounded-full flex items-center justify-center bg-[#17191c]/80 text-white/85 hover:text-white border border-white/15 hover:border-[#c09748]/60 backdrop-blur-md cursor-pointer active:scale-95 transition"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* SCREEN TOP VALIDATION ERROR BANNER */}
        {topErrorMessage && (
          <div className="absolute top-16 sm:top-20 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 max-w-md z-30 bg-[#17191c]/95 text-white px-4 py-3 rounded-[20px] shadow-2xl backdrop-blur-md border border-rose-400/70 flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle size={18} className="shrink-0 text-rose-400" />
              <div className="text-xs sm:text-sm font-medium leading-snug">
                {topErrorMessage}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTopErrorMessage(null)}
              className="text-white/75 hover:text-white p-1 rounded-full cursor-pointer shrink-0"
              title="Dismiss"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* DYNAMIC FACE DETECTION TRACKER (Sharp 90° Corner Brackets) */}
        {detectedBox && (
          <div
            style={{
              left: `${Math.max(0, Math.min(100, 100 - detectedBox.x - detectedBox.width))}%`,
              top: `${detectedBox.y}%`,
              width: `${detectedBox.width}%`,
              height: `${detectedBox.height}%`,
            }}
            className="absolute pointer-events-none transition-all duration-150 z-15"
          >
            <div className={`absolute top-0 left-0 w-4 h-4 sm:w-5 sm:h-5 border-t-[2.5px] border-l-[2.5px] transition-colors duration-200 ${
              qualityDetails?.passed
                ? 'border-emerald-400 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
                : 'border-[#c09748] drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
            }`} />
            <div className={`absolute top-0 right-0 w-4 h-4 sm:w-5 sm:h-5 border-t-[2.5px] border-r-[2.5px] transition-colors duration-200 ${
              qualityDetails?.passed
                ? 'border-emerald-400 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
                : 'border-[#c09748] drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
            }`} />
            <div className={`absolute bottom-0 left-0 w-4 h-4 sm:w-5 sm:h-5 border-b-[2.5px] border-l-[2.5px] transition-colors duration-200 ${
              qualityDetails?.passed
                ? 'border-emerald-400 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
                : 'border-[#c09748] drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
            }`} />
            <div className={`absolute bottom-0 right-0 w-4 h-4 sm:w-5 sm:h-5 border-b-[2.5px] border-r-[2.5px] transition-colors duration-200 ${
              qualityDetails?.passed
                ? 'border-emerald-400 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
                : 'border-[#c09748] drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
            }`} />
          </div>
        )}

        {/* CENTRAL SUPREMA-STYLE SHARP OPTICAL FRAMING GUIDE (Mobile-Safe Direction HUD) */}
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-10 pb-20 sm:pb-16">
          <div className="relative w-[220px] h-[275px] sm:w-[270px] sm:h-[335px] flex items-center justify-center">
            <div className={`absolute top-0 left-0 w-7 h-7 border-t-[2.5px] border-l-[2.5px] transition-colors duration-300 ${
              qualityDetails?.passed ? 'border-emerald-400' : 'border-[#c09748]/85'
            }`} />
            <div className={`absolute top-0 right-0 w-7 h-7 border-t-[2.5px] border-r-[2.5px] transition-colors duration-300 ${
              qualityDetails?.passed ? 'border-emerald-400' : 'border-[#c09748]/85'
            }`} />
            <div className={`absolute bottom-0 left-0 w-7 h-7 border-b-[2.5px] border-l-[2.5px] transition-colors duration-300 ${
              qualityDetails?.passed ? 'border-emerald-400' : 'border-[#c09748]/85'
            }`} />
            <div className={`absolute bottom-0 right-0 w-7 h-7 border-b-[2.5px] border-r-[2.5px] transition-colors duration-300 ${
              qualityDetails?.passed ? 'border-emerald-400' : 'border-[#c09748]/85'
            }`} />

            {/* Precision Hairline Ticks */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1.5px] h-2 bg-white/45" />
            <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[1.5px] h-2 bg-white/45" />
            <div className="absolute left-0 top-1/2 -translate-y-1/2 h-[1.5px] w-2 bg-white/45" />
            <div className="absolute right-0 top-1/2 -translate-y-1/2 h-[1.5px] w-2 bg-white/45" />

            {/* Mobile-Safe Centered Directional Guidance Chips */}
            <div className="absolute -top-9 inset-x-0 flex items-center justify-center gap-1.5 flex-wrap">
              {(currentPose.guideVisual === 'ARROW_LEFT' || currentPose.guideVisual === 'ARROW_LEFT_GLASSES') && (
                <div className="flex items-center gap-1.5 text-[#f4e5be] font-semibold text-xs bg-[#17191c]/90 backdrop-blur-md px-3 py-1 rounded-full border border-[#c09748]/70 shadow-lg">
                  <ArrowLeft size={14} className="text-[#c09748]" />
                  <span>Turn Slight Left</span>
                </div>
              )}

              {(currentPose.guideVisual === 'ARROW_RIGHT' || currentPose.guideVisual === 'ARROW_RIGHT_GLASSES') && (
                <div className="flex items-center gap-1.5 text-[#f4e5be] font-semibold text-xs bg-[#17191c]/90 backdrop-blur-md px-3 py-1 rounded-full border border-[#c09748]/70 shadow-lg">
                  <span>Turn Slight Right</span>
                  <ArrowRight size={14} className="text-[#c09748]" />
                </div>
              )}

              {(currentPose.guideVisual === 'ARROW_UP' || currentPose.guideVisual === 'ARROW_UP_GLASSES') && (
                <div className="flex items-center gap-1.5 text-[#f4e5be] font-semibold text-xs bg-[#17191c]/90 backdrop-blur-md px-3 py-1 rounded-full border border-[#c09748]/70 shadow-lg">
                  <ArrowUp size={14} className="text-[#c09748]" />
                  <span>Chin Up</span>
                </div>
              )}

              {(currentPose.guideVisual === 'ARROW_DOWN' || currentPose.guideVisual === 'ARROW_DOWN_GLASSES') && (
                <div className="flex items-center gap-1.5 text-[#f4e5be] font-semibold text-xs bg-[#17191c]/90 backdrop-blur-md px-3 py-1 rounded-full border border-[#c09748]/70 shadow-lg">
                  <ArrowDown size={14} className="text-[#c09748]" />
                  <span>Look Down</span>
                </div>
              )}

              {currentPose.guideVisual === 'TILT_LEFT' && (
                <div className="flex items-center gap-1.5 text-[#f4e5be] font-semibold text-xs bg-[#17191c]/90 backdrop-blur-md px-3 py-1 rounded-full border border-[#c09748]/70 shadow-lg">
                  <CornerDownLeft size={14} className="text-[#c09748]" />
                  <span>Tilt Left</span>
                </div>
              )}

              {(currentPose.guideVisual === 'TILT_RIGHT' || currentPose.guideVisual === 'TILT_GLASSES') && (
                <div className="flex items-center gap-1.5 text-[#f4e5be] font-semibold text-xs bg-[#17191c]/90 backdrop-blur-md px-3 py-1 rounded-full border border-[#c09748]/70 shadow-lg">
                  <span>Tilt Right</span>
                  <CornerDownRight size={14} className="text-[#c09748]" />
                </div>
              )}

              {(currentPose.guideVisual === 'CENTER_GLASSES' || currentPose.category === 'SPECTACLES') && (
                <div className="flex items-center gap-1.5 text-[#faf3e0] font-semibold text-xs bg-[#17191c]/90 backdrop-blur-md px-3 py-1 rounded-full border border-[#c09748] shadow-lg">
                  <Glasses size={14} className="text-[#c09748]" />
                  <span>Wear Glasses</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* BOTTOM SECTION: Segmented Pose Stepper + Instruction + Single Capture Button */}
        <div className="absolute bottom-0 inset-x-0 px-4 pt-6 pb-6 sm:pb-8 bg-gradient-to-t from-[#17191c] via-[#17191c]/90 to-transparent flex flex-col items-center z-20">
          <div className="w-full max-w-sm flex flex-col items-center text-center space-y-3">
            {/* Segmented Step Bar */}
            <div className="w-full flex items-center gap-1 px-1">
              {POSE_STEPS.map((step, idx) => {
                const isDone = capturedPoses.some((p) => p.stepId === step.id);
                const isCurr = idx === currentStepIndex;
                return (
                  <div
                    key={step.id}
                    className={`h-1 flex-1 rounded-full transition-all duration-300 ${
                      isDone
                        ? 'bg-[#c09748]'
                        : isCurr
                        ? 'bg-[#f4e5be]'
                        : 'bg-white/20'
                    }`}
                  />
                );
              })}
            </div>

            {/* Pose Instruction Text */}
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/10 border border-white/15 text-[11px] text-white/85 font-mono mb-1.5">
                <span>Pose {currentStepIndex + 1} of {POSE_STEPS.length}</span>
                <span className="text-[#c09748] font-semibold">• {currentPose.title}</span>
              </div>
              <h2 className="text-lg sm:text-2xl font-serif text-white tracking-tight drop-shadow-sm">
                {currentPose.hindiInstruction}
              </h2>
              <p className="text-xs text-[#a3a6af] mt-0.5 font-medium">
                {currentPose.subtitle}
              </p>
            </div>

            {/* Exactly 1 Single Manual Capture Button */}
            <button
              type="button"
              onClick={() => handleCapturePose()}
              disabled={isProcessing}
              className="w-full py-3.5 px-6 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#17191c] border border-[#c09748]/50 text-sm sm:text-base font-semibold shadow-lg transition active:scale-95 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Camera size={18} className="text-[#8a6521]" />
              <span>{isProcessing ? 'Verifying Pose...' : `Capture Pose ${currentStepIndex + 1}`}</span>
            </button>
          </div>
        </div>

        {/* DUPLICATE FACE ERROR MODAL OVERLAY */}
        {duplicateError && (
          <div className="absolute inset-0 z-40 bg-[#17191c]/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center animate-in fade-in zoom-in-95 duration-200">
            <div className="h-18 w-18 rounded-full bg-rose-500/15 border border-rose-400/50 flex items-center justify-center mb-3 text-rose-400">
              <ShieldAlert size={36} />
            </div>

            <h3 className="text-xl sm:text-2xl font-serif text-white tracking-tight">
              चेहरा पहले से रजिस्टर्ड है!
            </h3>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/15 border border-rose-400/35 text-rose-200 text-xs font-semibold mt-1.5">
              <AlertTriangle size={13} />
              <span>Duplicate Face Detected ({duplicateError.similarity}% Match)</span>
            </div>

            <p className="text-xs text-[#a3a6af] mt-2.5 max-w-sm">
              Yeh chehra company ke database me pehle se registered employee se match karta hai:
            </p>

            {/* Matched Employee Details Box */}
            <div className="mt-3 p-4 rounded-[24px] bg-white/6 border border-white/15 text-left w-full max-w-sm">
              <div className="text-[10px] font-semibold text-[#a3a6af] uppercase tracking-[0.2em]">
                Enrolled Profile Match
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="text-base font-serif text-white">
                  {duplicateError.matchedEmployee.name}
                </span>
                <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-full bg-[#faf3e0]/15 text-[#f4e5be] border border-[#c09748]/40">
                  {duplicateError.matchedEmployee.id}
                </span>
              </div>
              <div className="mt-1 text-xs text-[#a3a6af] flex items-center gap-2">
                <span>{duplicateError.matchedEmployee.designation || 'Staff'}</span>
                <span>•</span>
                <span>{duplicateError.matchedEmployee.department}</span>
              </div>
            </div>

            <p className="text-[11px] text-[#a3a6af] mt-2.5 max-w-xs leading-relaxed">
              Company policy ke anusaar ek hi chehra do alag employee profiles me register nahi kiya ja sakta.
            </p>

            {/* Primary Action Buttons */}
            <div className="mt-5 flex flex-col gap-2.5 w-full max-w-sm">
              {allowDuplicateOverride && (
                <button
                  onClick={handleForceReassignToCurrent}
                  className="w-full py-2.5 px-4 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition active:scale-95 cursor-pointer shadow-md flex items-center justify-center gap-1.5"
                >
                  <Check size={14} />
                  <span>Reassign / Overwrite to {employee.name}</span>
                </button>
              )}

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setDuplicateError(null);
                    handleReset();
                  }}
                  className="flex-1 py-2.5 px-4 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <RefreshCw size={13} />
                  <span>Try Another Person</span>
                </button>
                <button
                  onClick={onClose}
                  className="flex-1 py-2.5 px-4 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold transition active:scale-95 cursor-pointer"
                >
                  Cancel & Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* FULL SCREEN SUCCESS MODAL */}
        {isSuccessModalOpen && (
          <div className="absolute inset-0 z-40 bg-[#17191c]/95 backdrop-blur-md flex flex-col items-center justify-center text-center p-6 animate-in fade-in zoom-in-95 duration-300">
            <div className="w-full max-w-xs p-6 rounded-[24px] bg-white/6 border border-white/15 flex flex-col items-center shadow-2xl">
              <div className="h-20 w-20 rounded-full bg-emerald-500/15 border border-emerald-400/50 flex items-center justify-center mb-4 text-emerald-400">
                <CheckCircle2 size={44} />
              </div>
              <h2 className="text-2xl font-serif text-white">Enrollment Successful!</h2>
              <p className="text-sm text-[#f4e5be] font-medium mt-1">चेहरा सफलतापूर्वक पंजीकृत हो गया</p>
              <p className="text-xs text-[#a3a6af] mt-2 leading-relaxed">
                {employee.name} can now punch attendance using AI Face Recognition.
              </p>
            </div>
          </div>
        )}
      </div>

    </div>
  );
};
