import * as faceapi from '@vladmandic/face-api';
import { calculateEyeAspectRatio, estimateHeadPoseFromLandmarks } from '../services/faceRecognitionService';

export type LivenessChallengeType = 'BLINK' | 'TURN_LEFT' | 'TURN_RIGHT' | 'SMILE';

export interface LivenessChallenge {
  id: string;
  type: LivenessChallengeType;
  prompt: string;
  hindiPrompt: string;
  targetDurationMs: number;
}

export interface ChallengeEvaluationResult {
  completed: boolean;
  progress: number; // 0 - 100
  metricValue: number;
  reason?: string;
}

export const LIVENESS_CHALLENGES: LivenessChallenge[] = [
  {
    id: 'CH_BLINK',
    type: 'BLINK',
    prompt: 'Blink your eyes',
    hindiPrompt: 'अपनी आँखें झपकाएं',
    targetDurationMs: 3500,
  },
  {
    id: 'CH_TURN_LEFT',
    type: 'TURN_LEFT',
    prompt: 'Turn head slightly left',
    hindiPrompt: 'चेहरे को थोड़ा बायीं ओर घुमाएं',
    targetDurationMs: 4000,
  },
  {
    id: 'CH_TURN_RIGHT',
    type: 'TURN_RIGHT',
    prompt: 'Turn head slightly right',
    hindiPrompt: 'चेहरे को थोड़ा दायीं ओर घुमाएं',
    targetDurationMs: 4000,
  },
  {
    id: 'CH_SMILE',
    type: 'SMILE',
    prompt: 'Smile naturally',
    hindiPrompt: 'प्राकृतिक रूप से मुस्कुराएं',
    targetDurationMs: 3500,
  },
];

/**
 * Tracks subtle involuntary micro-dynamics over consecutive frames for a face.
 * Real living faces:
 *  - Micro eye tremors / subtle blinking (EAR variance > 0.0035 over 3-5 frames)
 *  - Natural pulse / respiratory micro-nodding (landmark coordinates jitter slightly by 0.4px - 3.5px)
 * Photos / screens:
 *  - Static landmark coordinates across frames (variance < 0.0008, 0% natural micro-motion)
 */
export type PassiveLivenessStatus = 'LIVE' | 'SPOOF';

export interface PassiveMicroLivenessResult {
  status: PassiveLivenessStatus;
  isLive: boolean;
  reason?: string;
}

interface MicroMotionSample {
  ear: number;
  noseX: number;
  noseY: number;
  mouthWidth: number;
  lipGap: number;
}

interface MicroMotionRecord {
  lastSeen: number;
  samples: MicroMotionSample[];
}

const faceMotionCache = new Map<string, MicroMotionRecord>();

export function resetPassiveMicroLiveness(trackingKey?: string): void {
  if (trackingKey) {
    faceMotionCache.delete(trackingKey);
  } else {
    faceMotionCache.clear();
  }
}

/**
 * Zero-friction passive 3D micro-liveness check using camera-shake-invariant normalized landmarks.
 * Normalizes points by eye-line distance & rotation so hand-shaking a 2D phone photo produces
 * near-zero normalized deformation. Allows instant normal recognition with zero "Blink Once" prompt,
 * silently flagging completely rigid 2D cutouts/photos after 6+ frames.
 */
export function evaluatePassiveMicroLiveness(
  trackingKey: string,
  landmarks: faceapi.FaceLandmarks68
): PassiveMicroLivenessResult {
  const now = Date.now();
  const pts = landmarks.positions;
  if (!pts || pts.length < 68) {
    return { status: 'LIVE', isLive: true };
  }

  const ear = calculateEyeAspectRatio(landmarks);

  // Align to eye-line vector (outer eye corners 36 & 45) to cancel 2D photo translation, zoom, and hand tilt
  const leftEye = pts[36];
  const rightEye = pts[45];
  const midX = (leftEye.x + rightEye.x) * 0.5;
  const midY = (leftEye.y + rightEye.y) * 0.5;
  const eyeDx = rightEye.x - leftEye.x;
  const eyeDy = rightEye.y - leftEye.y;
  const interOcular = Math.max(8, Math.hypot(eyeDx, eyeDy));
  const cos = eyeDx / interOcular;
  const sin = eyeDy / interOcular;

  const normalizePt = (pt: { x: number; y: number }) => {
    const dx = pt.x - midX;
    const dy = pt.y - midY;
    return {
      x: (dx * cos + dy * sin) / interOcular,
      y: (-dx * sin + dy * cos) / interOcular,
    };
  };

  const nose = normalizePt(pts[30]);
  const mouthL = normalizePt(pts[48]);
  const mouthR = normalizePt(pts[54]);
  const upperLip = normalizePt(pts[62]);
  const lowerLip = normalizePt(pts[66]);

  const sample: MicroMotionSample = {
    ear,
    noseX: nose.x,
    noseY: nose.y,
    mouthWidth: Math.hypot(mouthR.x - mouthL.x, mouthR.y - mouthL.y),
    lipGap: Math.hypot(lowerLip.x - upperLip.x, lowerLip.y - upperLip.y),
  };

  let record = faceMotionCache.get(trackingKey);
  if (!record || now - record.lastSeen > 2500) {
    record = {
      lastSeen: now,
      samples: [sample],
    };
    faceMotionCache.set(trackingKey, record);
    return { status: 'LIVE', isLive: true };
  }

  record.lastSeen = now;
  record.samples.push(sample);
  if (record.samples.length > 10) record.samples.shift();

  // Gather at least 6 frames before flagging a completely rigid 2D photo (no blink prompt friction)
  if (record.samples.length < 6) {
    return { status: 'LIVE', isLive: true };
  }

  const ears = record.samples.map((s) => s.ear);
  const earDelta = Math.max(...ears) - Math.min(...ears);

  const noseXs = record.samples.map((s) => s.noseX);
  const noseYs = record.samples.map((s) => s.noseY);
  const mouthWidths = record.samples.map((s) => s.mouthWidth);
  const lipGaps = record.samples.map((s) => s.lipGap);

  const noseShiftX = Math.max(...noseXs) - Math.min(...noseXs);
  const noseShiftY = Math.max(...noseYs) - Math.min(...noseYs);
  const mouthDelta =
    (Math.max(...mouthWidths) - Math.min(...mouthWidths)) +
    (Math.max(...lipGaps) - Math.min(...lipGaps));

  const isRigid2DFrozen =
    earDelta < 0.006 &&
    noseShiftX < 0.012 &&
    noseShiftY < 0.012 &&
    mouthDelta < 0.012;

  if (isRigid2DFrozen) {
    return {
      status: 'SPOOF',
      isLive: false,
      reason: 'Static 2D photo / screen detected (zero natural 3D micro-motion)',
    };
  }

  return { status: 'LIVE', isLive: true };
}

/**
 * Passive texture, moiré & rectangular phone-bezel analysis for instant Frame-1 spoof detection.
 * Inspects:
 * 1. Specular glare & backlit highlight clipping inside the face box.
 * 2. High-frequency adjacent pixel oscillation (LCD screen subpixel moiré / paper halftone).
 * 3. Opposite-edge dark phone bezel framing a brighter backlit photo display (left+right or top+bottom).
 */
export function analyzePassiveSpoof(
  canvas: HTMLCanvasElement,
  box: { x: number; y: number; width: number; height: number }
): { isLive: boolean; spoofConfidence: number; reasons: string[] } {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { isLive: true, spoofConfidence: 0.1, reasons: [] };

  const bx = Math.max(0, Math.min(canvas.width - 10, (box.x / 100) * canvas.width));
  const by = Math.max(0, Math.min(canvas.height - 10, (box.y / 100) * canvas.height));
  const bw = Math.max(20, Math.min(canvas.width - bx, (box.width / 100) * canvas.width));
  const bh = Math.max(20, Math.min(canvas.height - by, (box.height / 100) * canvas.height));

  const imgData = ctx.getImageData(bx, by, bw, bh);
  const data = imgData.data;
  const numPixels = Math.max(1, data.length / 4);

  let lumaSum = 0;
  let brightPixelCount = 0;
  let flatColorPixelCount = 0;
  let highContrastEdgeCount = 0;
  let moireOscillationCount = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    lumaSum += (r + g + b) / 3;

    if (r > 238 && g > 238 && b > 238) {
      brightPixelCount++;
    }

    if (Math.abs(r - g) < 5 && Math.abs(g - b) < 5) {
      flatColorPixelCount++;
    }

    if (i > 4) {
      const prevR = data[i - 4];
      const prevG = data[i - 3];
      const prevB = data[i - 2];
      const delta = Math.abs(r - prevR) + Math.abs(g - prevG) + Math.abs(b - prevB);
      if (delta > 110) {
        highContrastEdgeCount++;
      }

      if (i > 8) {
        const prev2Luma = (data[i - 8] + data[i - 7] + data[i - 6]) / 3;
        const prev1Luma = (prevR + prevG + prevB) / 3;
        const currLuma = (r + g + b) / 3;
        const d1 = prev1Luma - prev2Luma;
        const d2 = currLuma - prev1Luma;
        if (Math.abs(d1) > 14 && Math.abs(d2) > 14 && d1 * d2 < 0) {
          moireOscillationCount++;
        }
      }
    }
  }

  const avgFaceLuma = lumaSum / numPixels;
  const glareRatio = brightPixelCount / numPixels;
  const flatRatio = flatColorPixelCount / numPixels;
  const edgeRatio = highContrastEdgeCount / numPixels;
  const moireRatio = moireOscillationCount / numPixels;

  // Check outer 28% ring split by side (left/right/top/bottom) for rectangular phone bezel casing
  let oppositeBezelDetected = false;
  let bezelHaloDetected = false;
  if (avgFaceLuma > 95 && bw >= 30 && bh >= 30) {
    const padX = bw * 0.28;
    const padY = bh * 0.28;
    const ox = Math.max(0, Math.floor(bx - padX));
    const oy = Math.max(0, Math.floor(by - padY));
    const ow = Math.min(canvas.width - ox, Math.ceil(bw + padX * 2));
    const oh = Math.min(canvas.height - oy, Math.ceil(bh + padY * 2));
    if (ow > bw + 8 && oh > bh + 8) {
      const outerData = ctx.getImageData(ox, oy, ow, oh).data;
      const inLeft = bx - ox;
      const inRight = inLeft + bw;
      const inTop = by - oy;
      const inBottom = inTop + bh;

      let leftDark = 0, leftTotal = 0;
      let rightDark = 0, rightTotal = 0;
      let topDark = 0, topTotal = 0;
      let bottomDark = 0, bottomTotal = 0;
      let brightBorder = 0, borderTotal = 0;
      let borderLumaSum = 0;

      for (let py = 0; py < oh; py += 3) {
        for (let px = 0; px < ow; px += 3) {
          if (px >= inLeft && px <= inRight && py >= inTop && py <= inBottom) continue;
          const idx = (py * ow + px) * 4;
          const luma = (outerData[idx] + outerData[idx + 1] + outerData[idx + 2]) / 3;
          borderTotal++;
          borderLumaSum += luma;
          if (luma > 230) brightBorder++;

          if (px < inLeft) {
            leftTotal++;
            if (luma < 48) leftDark++;
          } else if (px > inRight) {
            rightTotal++;
            if (luma < 48) rightDark++;
          }
          if (py < inTop) {
            topTotal++;
            if (luma < 48) topDark++;
          } else if (py > inBottom) {
            bottomTotal++;
            if (luma < 48) bottomDark++;
          }
        }
      }

      if (borderTotal > 20) {
        const avgBorderLuma = borderLumaSum / borderTotal;
        const darkLeftRatio = leftTotal > 5 ? leftDark / leftTotal : 0;
        const darkRightRatio = rightTotal > 5 ? rightDark / rightTotal : 0;
        const darkTopRatio = topTotal > 5 ? topDark / topTotal : 0;
        const darkBottomRatio = bottomTotal > 5 ? bottomDark / bottomTotal : 0;
        const brightBorderRatio = brightBorder / borderTotal;

        const hasOppositeDarkSides =
          (darkLeftRatio > 0.34 && darkRightRatio > 0.34) ||
          (darkTopRatio > 0.34 && darkBottomRatio > 0.34);

        if (hasOppositeDarkSides && avgFaceLuma > avgBorderLuma + 28) {
          oppositeBezelDetected = true;
        }
        if (brightBorderRatio > 0.28) {
          bezelHaloDetected = true;
        }
      }
    }
  }

  const reasons: string[] = [];
  let spoofScore = 0;

  if (glareRatio > 0.14) {
    spoofScore += 0.65;
    reasons.push('Strong screen reflection / backlight glare detected');
  } else if (glareRatio > 0.05) {
    spoofScore += 0.35;
    reasons.push('Screen reflection / paper specular glare detected');
  }

  if (flatRatio > 0.42) {
    spoofScore += 0.40;
    reasons.push('Digital screen color banding detected');
  }

  if (edgeRatio > 0.24 || moireRatio > 0.15) {
    spoofScore += 0.45;
    reasons.push('LCD subpixel moiré / print halftone artifact detected');
  } else if (edgeRatio > 0.17 || moireRatio > 0.10) {
    spoofScore += 0.30;
    reasons.push('Digital display grid artifact detected');
  }

  if (oppositeBezelDetected) {
    spoofScore += 0.65;
    reasons.push('Phone screen bezel / rectangular casing detected');
  } else if (bezelHaloDetected) {
    spoofScore += 0.40;
    reasons.push('Backlit screen halo border detected');
  }

  return {
    isLive: spoofScore < 0.60,
    spoofConfidence: Number(spoofScore.toFixed(2)),
    reasons,
  };
}

/**
 * State machine for active liveness challenge verification across video frames.
 */
export class ActiveLivenessSession {
  public challenge: LivenessChallenge;
  public startTime: number;
  private earHistory: number[] = [];
  private yawHistory: number[] = [];
  private smileHistory: number[] = [];
  public completed: boolean = false;

  constructor(challenge?: LivenessChallenge) {
    this.challenge = challenge || LIVENESS_CHALLENGES[Math.floor(Math.random() * LIVENESS_CHALLENGES.length)];
    this.startTime = Date.now();
  }

  public reset(challenge?: LivenessChallenge) {
    this.challenge = challenge || LIVENESS_CHALLENGES[Math.floor(Math.random() * LIVENESS_CHALLENGES.length)];
    this.startTime = Date.now();
    this.earHistory = [];
    this.yawHistory = [];
    this.smileHistory = [];
    this.completed = false;
  }

  public update(landmarks: faceapi.FaceLandmarks68): ChallengeEvaluationResult {
    const elapsed = Date.now() - this.startTime;
    if (elapsed > this.challenge.targetDurationMs) {
      return {
        completed: false,
        progress: 0,
        metricValue: 0,
        reason: 'Challenge timed out. Please try again.',
      };
    }

    const ear = calculateEyeAspectRatio(landmarks);
    const pose = estimateHeadPoseFromLandmarks(landmarks);
    const mouthWidth = Math.hypot(
      landmarks.positions[54].x - landmarks.positions[48].x,
      landmarks.positions[54].y - landmarks.positions[48].y
    );
    const eyeDist = Math.hypot(
      landmarks.positions[45].x - landmarks.positions[36].x,
      landmarks.positions[45].y - landmarks.positions[36].y
    );
    const smileRatio = eyeDist > 0 ? mouthWidth / eyeDist : 0;

    this.earHistory.push(ear);
    this.yawHistory.push(pose.yaw);
    this.smileHistory.push(smileRatio);

    if (this.earHistory.length > 20) this.earHistory.shift();
    if (this.yawHistory.length > 20) this.yawHistory.shift();
    if (this.smileHistory.length > 20) this.smileHistory.shift();

    switch (this.challenge.type) {
      case 'BLINK': {
        // Blink verification: require an EAR dip below 0.17 followed by rebound above 0.23
        const minEar = Math.min(...this.earHistory);
        const maxEar = Math.max(...this.earHistory);
        const hasDipped = minEar <= 0.17 && maxEar >= 0.23;
        const progress = hasDipped ? 100 : Math.min(90, Math.round(((0.30 - ear) / 0.13) * 100));

        if (hasDipped) this.completed = true;
        return {
          completed: this.completed,
          progress: this.completed ? 100 : Math.max(0, progress),
          metricValue: Number(ear.toFixed(3)),
        };
      }

      case 'TURN_LEFT': {
        // Yaw turns negative when looking towards user's left
        const minYaw = Math.min(...this.yawHistory);
        const turnedLeft = minYaw <= -14;
        const progress = Math.min(100, Math.round((Math.abs(Math.min(0, minYaw)) / 14) * 100));

        if (turnedLeft) this.completed = true;
        return {
          completed: this.completed,
          progress: this.completed ? 100 : progress,
          metricValue: Number(pose.yaw.toFixed(1)),
        };
      }

      case 'TURN_RIGHT': {
        // Yaw turns positive when looking towards user's right
        const maxYaw = Math.max(...this.yawHistory);
        const turnedRight = maxYaw >= 14;
        const progress = Math.min(100, Math.round((Math.max(0, maxYaw) / 14) * 100));

        if (turnedRight) this.completed = true;
        return {
          completed: this.completed,
          progress: this.completed ? 100 : progress,
          metricValue: Number(pose.yaw.toFixed(1)),
        };
      }

      case 'SMILE': {
        const maxSmile = Math.max(...this.smileHistory);
        const hasSmiled = maxSmile >= 0.78;
        const progress = Math.min(100, Math.round(((maxSmile - 0.60) / 0.18) * 100));

        if (hasSmiled) this.completed = true;
        return {
          completed: this.completed,
          progress: this.completed ? 100 : Math.max(0, progress),
          metricValue: Number(smileRatio.toFixed(3)),
        };
      }
    }
  }
}
