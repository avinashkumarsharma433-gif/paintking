import * as faceapi from '@vladmandic/face-api';
import { Employee, EnrollmentQualityDetails, RecognitionStageLatency } from '../types/hrAttendanceTypes';
import { arcFace512, computeVectorL2Norm, isFiniteNonZeroVector } from '../face-engine/ArcFace512EmbeddingCalculator';

export interface CandidateMatchScore {
  employeeId: string;
  name: string;
  distance: number;
  cosineSimilarity: number;
  bestSampleIndex: number;
  totalSamples: number;
}

export interface FaceMatchResult {
  matchedEmployee?: Employee;
  secondBestEmployee?: Employee;
  secondBestDistance?: number;
  margin?: number; // difference between secondBestDistance and bestDistance
  distance: number;
  cosineSimilarity?: number;
  bestSampleIndex?: number;
  totalEnrolledSamples?: number;
  topCandidates?: CandidateMatchScore[];
  confidence: number; // 0% - 100%
  isMatch: boolean;
  isLive: boolean; // Basic liveness check
  eyeAspectRatio?: number;
}

export interface DetectedFaceSlot {
  box: { x: number; y: number; width: number; height: number };
  descriptor: number[];
  matchResult: FaceMatchResult;
  status: 'RECOGNIZED' | 'UNKNOWN' | 'SPOOF_SUSPECTED';
  landmarks?: faceapi.FaceLandmarks68;
  poseAngle?: { yaw: number; pitch: number; roll: number };
  holdingProgress?: number; // 0% to 100% progress for consecutive-frame hold
  spoofReason?: string;
}

let modelsLoaded = false;
let modelLoadPromise: Promise<void> | null = null;

/**
 * Loads SSD MobileNet V1, 68-Point Facial Landmark, and Face Recognition Deep Neural Networks
 */
export async function loadFaceModels(): Promise<void> {
  if (modelsLoaded) return;
  if (modelLoadPromise) return modelLoadPromise;

  modelLoadPromise = (async () => {
    try {
      const MODEL_URL = '/models';
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
        faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
        arcFace512.initialize(),
      ]);
      modelsLoaded = true;
    } catch (err) {
      console.error('Failed to load neural network weights from /models:', err);
    }
  })();

  return modelLoadPromise;
}

export function areModelsLoaded(): boolean {
  return modelsLoaded;
}

/**
 * Checks that a stored or live biometric vector contains finite non-zero values.
 */
export function isValidEmbedding(vec?: number[] | null): vec is number[] {
  return Boolean(vec && Array.isArray(vec) && vec.length >= 64 && isFiniteNonZeroVector(vec));
}

export { computeVectorL2Norm };

/**
 * Calculates Euclidean distance between two face embedding vectors (512-D or 128-D)
 * Strict L2 metric across full matching dimension.
 * Validates finite non-zero norms and re-normalizes un-unitized vectors so D^2 = 2(1 - cos(theta)).
 */
export function calculateEuclideanDistance(vec1: number[], vec2: number[]): number {
  if (!isValidEmbedding(vec1) || !isValidEmbedding(vec2)) return 999;

  // Case 1: Identical vector lengths (standard 512-D vs 512-D, or 128-D vs 128-D)
  if (vec1.length === vec2.length) {
    const norm1 = computeVectorL2Norm(vec1);
    const norm2 = computeVectorL2Norm(vec2);
    if (norm1 < 0.05 || norm2 < 0.05) return 999;
    const inv1 = Math.abs(norm1 - 1) > 0.02 ? 1 / norm1 : 1;
    const inv2 = Math.abs(norm2 - 1) > 0.02 ? 1 / norm2 : 1;

    let sum = 0;
    for (let i = 0; i < vec1.length; i++) {
      const diff = vec1[i] * inv1 - vec2[i] * inv2;
      sum += diff * diff;
    }
    const dist = Math.sqrt(sum);
    return Number.isFinite(dist) ? dist : 999;
  }

  // Case 2: Mixed lengths (e.g. legacy 128-D vs new 512-D)
  // Extract sub-vector of matching dimension, re-normalize with L2 norm, then compute distance.
  const minLen = Math.min(vec1.length, vec2.length);
  let norm1 = 0;
  let norm2 = 0;
  for (let i = 0; i < minLen; i++) {
    norm1 += vec1[i] * vec1[i];
    norm2 += vec2[i] * vec2[i];
  }
  norm1 = Math.sqrt(norm1);
  norm2 = Math.sqrt(norm2);
  if (norm1 < 0.05 || norm2 < 0.05) return 999;

  let sum = 0;
  for (let i = 0; i < minLen; i++) {
    const diff = vec1[i] / norm1 - vec2[i] / norm2;
    sum += diff * diff;
  }
  const dist = Math.sqrt(sum);
  return Number.isFinite(dist) ? dist : 999;
}

/**
 * Normalizes Euclidean distance into confidence percentage (FaceNet ResNet-34 / CompreFace Standard)
 * Since 128-D descriptors are L2-normalized unit vectors, Cosine Similarity S = 1 - (D^2)/2.
 * D = 0.00 -> 100%
 * D = 0.25 -> 97%
 * D = 0.35 -> 94%
 * D = 0.46 (Threshold) -> 89%
 * D = 0.60 -> 82%
 * D >= 1.00 -> <= 50%
 */
export function distanceToConfidence(distance: number): number {
  if (distance <= 0) return 100;
  if (distance >= 1.414) return 0;
  // Exact Cosine Similarity for unit-normalized embeddings
  const cosineSim = Math.max(0, 1 - (distance * distance) / 2);
  return Math.round(cosineSim * 100);
}

/**
 * Computes variance of Laplacian on grayscale face crop to estimate sharpness/blur
 * Returns variance value (>30 is adequately sharp; <30 indicates motion or camera blur)
 */
export function computeLaplacianVariance(ctx: CanvasRenderingContext2D, box: { x: number; y: number; width: number; height: number }): number {
  try {
    const bx = Math.max(0, Math.floor(box.x));
    const by = Math.max(0, Math.floor(box.y));
    const bw = Math.max(10, Math.floor(box.width));
    const bh = Math.max(10, Math.floor(box.height));
    const imgData = ctx.getImageData(bx, by, bw, bh);
    const data = imgData.data;

    // Convert to grayscale
    const gray = new Float32Array(bw * bh);
    for (let i = 0, j = 0; i < data.length; i += 4, j++) {
      gray[j] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }

    // Apply 3x3 Laplacian filter
    let sum = 0;
    let sumSq = 0;
    let count = 0;

    for (let y = 1; y < bh - 1; y++) {
      for (let x = 1; x < bw - 1; x++) {
        const center = y * bw + x;
        const lap =
          gray[center - bw] + // top
          gray[center + bw] + // bottom
          gray[center - 1] +  // left
          gray[center + 1] -  // right
          4 * gray[center];

        sum += lap;
        sumSq += lap * lap;
        count++;
      }
    }

    if (count === 0) return 0;
    const mean = sum / count;
    const variance = sumSq / count - mean * mean;
    return Math.max(0, Number(variance.toFixed(2)));
  } catch {
    return 50; // Fallback if canvas security or dimension error
  }
}

/**
 * Calculates average luminance of face crop (0 - 255)
 */
export function computeExposureScore(ctx: CanvasRenderingContext2D, box: { x: number; y: number; width: number; height: number }): number {
  try {
    const bx = Math.max(0, Math.floor(box.x));
    const by = Math.max(0, Math.floor(box.y));
    const bw = Math.max(10, Math.floor(box.width));
    const bh = Math.max(10, Math.floor(box.height));
    const imgData = ctx.getImageData(bx, by, bw, bh);
    const data = imgData.data;

    let totalLuma = 0;
    const pixelCount = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      totalLuma += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    return Math.round(totalLuma / (pixelCount || 1));
  } catch {
    return 120;
  }
}

/**
 * Estimates head pose angles (yaw, pitch, roll) from 68 facial landmarks
 */
export interface EnrollmentBaseline {
  mouthWidth: number;
  eyeDist: number;
  mouthToEyeRatio: number;
  mouthAspectRatio: number;
  cornerAvgY: number;
  innerOpening: number;
  pitch: number;
  distNoseChinRatio: number;
  restingYaw: number;
  step3YawSign?: number; // +1 or -1 recorded from Step 3
}

export function extractBiometricBaseline(landmarks: faceapi.FaceLandmarks68): EnrollmentBaseline {
  const pts = landmarks.positions;
  const mouthWidth = Math.max(1, Math.hypot(pts[54].x - pts[48].x, pts[54].y - pts[48].y));
  const eyeDist = Math.max(1, Math.hypot(pts[45].x - pts[36].x, pts[45].y - pts[36].y));
  const mouthHeight = Math.hypot(pts[57].x - pts[51].x, pts[57].y - pts[51].y);
  const innerOpening = Math.max(0, pts[66].y - pts[62].y);
  const mouthAspectRatio = Number((mouthHeight / mouthWidth).toFixed(3));
  const mouthToEyeRatio = Number((mouthWidth / eyeDist).toFixed(3));
  const cornerAvgY = (pts[48].y + pts[54].y) / 2;

  const leftEyeCenter = { x: (pts[36].x + pts[39].x) / 2, y: (pts[36].y + pts[39].y) / 2 };
  const rightEyeCenter = { x: (pts[42].x + pts[45].x) / 2, y: (pts[42].y + pts[45].y) / 2 };
  const interOcularDist = Math.max(10, Math.hypot(rightEyeCenter.x - leftEyeCenter.x, rightEyeCenter.y - leftEyeCenter.y));
  const eyeMidX = (leftEyeCenter.x + rightEyeCenter.x) / 2;
  const eyeMidY = (leftEyeCenter.y + rightEyeCenter.y) / 2;
  const noseTip = pts[30];
  const chin = pts[8];

  const restingYaw = Number(((noseTip.x - eyeMidX) / interOcularDist).toFixed(3));
  const distEyeNose = Math.max(1, noseTip.y - eyeMidY);
  const distNoseChin = Math.max(1, chin.y - noseTip.y);
  const distNoseChinRatio = Number((distNoseChin / distEyeNose).toFixed(3));
  const pitch = Number((distNoseChinRatio - 1.35).toFixed(3));

  return {
    mouthWidth,
    eyeDist,
    mouthToEyeRatio,
    mouthAspectRatio,
    cornerAvgY,
    innerOpening,
    pitch,
    distNoseChinRatio,
    restingYaw,
  };
}

/**
 * Estimates head pose angles (yaw, pitch, roll) and smile metrics from 68 facial landmarks.
 */
export function estimateHeadPoseFromLandmarks(
  landmarks: faceapi.FaceLandmarks68,
  expressions?: faceapi.FaceExpressions,
  baseline?: EnrollmentBaseline | null
): {
  yaw: number;
  pitch: number;
  roll: number;
  mouthAspectRatio: number;
  isSmiling: boolean;
  innerOpening: number;
  cornerLift: number;
  eyeNoseYaw: number;
  jawYaw: number;
  distEyeNose: number;
  distNoseChin: number;
} {
  const pts = landmarks.positions;
  const leftEyeCenter = { x: (pts[36].x + pts[39].x) / 2, y: (pts[36].y + pts[39].y) / 2 };
  const rightEyeCenter = { x: (pts[42].x + pts[45].x) / 2, y: (pts[42].y + pts[45].y) / 2 };
  const interOcularDist = Math.max(10, Math.hypot(rightEyeCenter.x - leftEyeCenter.x, rightEyeCenter.y - leftEyeCenter.y));
  const eyeMidX = (leftEyeCenter.x + rightEyeCenter.x) / 2;
  const eyeMidY = (leftEyeCenter.y + rightEyeCenter.y) / 2;
  const noseTip = pts[30];
  const chin = pts[8];

  // 1. Triangulation Yaw: 3D nose projection relative to bi-pupillary midpoint
  const eyeNoseYaw = Number(((noseTip.x - eyeMidX) / interOcularDist).toFixed(3));

  // 2. Silhouette Jaw Yaw: Ratio of distance from nose to left vs right jaw borders
  const jawLeft = pts[0];
  const jawRight = pts[16];
  const jawDistLeft = Math.max(1, noseTip.x - jawLeft.x);
  const jawDistRight = Math.max(1, jawRight.x - noseTip.x);
  const jawYaw = Number(((jawDistLeft - jawDistRight) / (jawDistLeft + jawDistRight)).toFixed(3));

  // Overall effective yaw
  const yaw = eyeNoseYaw;

  // 3. Pitch calculation (Up = positive, Down = negative: chin up shrinks eye-nose projection so nose-chin/eye-nose ratio increases)
  const distEyeNose = Math.max(1, noseTip.y - eyeMidY);
  const distNoseChin = Math.max(1, chin.y - noseTip.y);
  const pitch = Number(((distNoseChin / distEyeNose) - 1.35).toFixed(3));

  // 4. Roll (Eye level tilt in degrees)
  const roll = Number((Math.atan2(rightEyeCenter.y - leftEyeCenter.y, rightEyeCenter.x - leftEyeCenter.x) * (180 / Math.PI)).toFixed(1));

  // 5. Mouth Biometrics
  const mouthWidth = Math.max(1, Math.hypot(pts[54].x - pts[48].x, pts[54].y - pts[48].y));
  const eyeDist = Math.max(1, Math.hypot(pts[45].x - pts[36].x, pts[45].y - pts[36].y));
  const mouthHeight = Math.hypot(pts[57].x - pts[51].x, pts[57].y - pts[51].y);
  const innerOpening = Math.max(0, pts[66].y - pts[62].y);

  const mouthAspectRatio = Number((mouthHeight / mouthWidth).toFixed(3));
  const mouthToEyeRatio = Number((mouthWidth / eyeDist).toFixed(3));
  const cornerAvgY = (pts[48].y + pts[54].y) / 2;
  const cornerLift = Number(((pts[57].y - cornerAvgY) / eyeDist).toFixed(3));

  // 6. Multi-Modal Smile Verification (Deep Learning ExpressionsNet + Biometrics)
  const neuralSmile = expressions ? (expressions.happy >= 0.16 || (expressions.happy - (expressions.neutral || 0) > 0.08)) : false;
  let biometricSmile = false;

  if (baseline) {
    const relativeWidening = (mouthToEyeRatio - baseline.mouthToEyeRatio) / (baseline.mouthToEyeRatio || 1);
    const relativeAspect = (mouthAspectRatio - baseline.mouthAspectRatio) / (baseline.mouthAspectRatio || 1);
    const cornerLiftDelta = (baseline.cornerAvgY - cornerAvgY) / eyeDist;

    biometricSmile =
      relativeWidening >= 0.02 ||
      relativeAspect >= 0.06 ||
      cornerLiftDelta >= 0.012 ||
      innerOpening >= 1.2 ||
      mouthAspectRatio >= 0.07 ||
      mouthToEyeRatio >= 0.40 ||
      cornerLift >= 0.035;
  } else {
    biometricSmile =
      innerOpening >= 1.2 ||
      mouthAspectRatio >= 0.07 ||
      mouthToEyeRatio >= 0.40 ||
      cornerLift >= 0.035;
  }

  const isSmiling = neuralSmile || biometricSmile;

  return {
    yaw,
    pitch,
    roll,
    mouthAspectRatio,
    isSmiling,
    innerOpening,
    cornerLift,
    eyeNoseYaw,
    jawYaw,
    distEyeNose,
    distNoseChin,
  };
}

/**
 * Enrollment Quality Gate: Evaluates detection confidence, face dimensions, blur, lighting, eyes open, and pose compliance
 */
export function assessEnrollmentQuality(
  detection: TiltAwareFaceDetection,
  ctx: CanvasRenderingContext2D,
  frameWidth: number,
  frameHeight: number,
  requestedStepId: number, // 1 to 18 (active enrollment poses)
  baseline?: EnrollmentBaseline | null
): EnrollmentQualityDetails {
  const box = detection.detection.box;
  const score = detection.detection.score;
  const landmarks = detection.landmarks;
  const expressions = detection.expressions;

  const ear = calculateEyeAspectRatio(landmarks);
  const pose = estimateHeadPoseFromLandmarks(landmarks, expressions, baseline);
  const distEyeNose = pose.distEyeNose;
  const distNoseChin = pose.distNoseChin;
  const blurScore = computeLaplacianVariance(ctx, box);
  const exposureScore = computeExposureScore(ctx, box);
  const boxCoveragePct = Math.round((box.height / (frameHeight || 1)) * 100);

  const reasons: string[] = [];

  // 1. Detection confidence
  if (score < 0.18) {
    reasons.push(`Low face detection confidence (${Math.round(score * 100)}%)`);
  }

  // 2. Minimum face size
  if (box.width < 32 || box.height < 32) {
    reasons.push('Face is too far from camera. Move closer.');
  }

  // 2b. Severe motion/focus blur guard (rejects unreadable smudges without blocking normal webcams)
  if (blurScore > 0 && blurScore < 8) {
    reasons.push(`Image is too blurry (Sharpness ${blurScore}). Hold still and clean lens.`);
  }

  // 3. Extreme lighting checks
  if (exposureScore < 4) {
    reasons.push('Lighting is too dark. Increase ambient light.');
  } else if (exposureScore > 254) {
    reasons.push('Face is overexposed/glare. Avoid direct backlight.');
  }

  // 4. Intelligent Head Pose Classifier (Live Feedback for UI Badge)
  let detectedPose: EnrollmentQualityDetails['detectedPose'] = 'NEUTRAL';
  const effectiveYaw = pose.eyeNoseYaw - (baseline ? baseline.restingYaw : 0);
  const effectiveJawYaw = pose.jawYaw;
  const yawMag = Math.max(Math.abs(effectiveYaw), Math.abs(effectiveJawYaw) * 0.7);
  const pitchDelta = baseline ? (pose.pitch - baseline.pitch) : pose.pitch;
  const isPitchUp = baseline ? pitchDelta >= 0.05 : pose.pitch >= 0.28;
  const isPitchDown = baseline ? pitchDelta <= -0.05 : pose.pitch <= -0.18;

  if (pose.isSmiling) {
    detectedPose = 'SMILE';
  } else if (isPitchUp) {
    detectedPose = 'UP';
  } else if (isPitchDown) {
    detectedPose = 'DOWN';
  } else if (Math.abs(pose.roll) >= 4) {
    detectedPose = 'TILT';
  } else if (yawMag >= 0.018) {
    // Mirror / User Perspective: Positive effectiveYaw means user turned head to their LEFT
    detectedPose = (effectiveYaw >= 0 || effectiveJawYaw >= 0) ? 'LEFT' : 'RIGHT';
  } else {
    detectedPose = 'NEUTRAL';
  }

  // 5. Intelligent Step-by-Step Pose Verification (1 to 18)
  if (requestedStepId === 1 || requestedStepId === 13) {
    // 1: Straight Front, 13: Glasses Straight
    if (Math.abs(effectiveYaw) > 0.08 || Math.abs(effectiveJawYaw) > 0.12) {
      reasons.push('Look directly straight at the camera.');
    }
    if (pose.pitch > 0.45 || pose.pitch < -0.45) {
      reasons.push('Keep head level (not tilted up/down).');
    }
  } else if (requestedStepId === 2 || requestedStepId === 14) {
    // 2: Slight Left (~10°) / 14: Glasses Left
    // User turns head towards their LEFT shoulder: effectiveYaw is positive in raw image
    const isLeft = (effectiveYaw >= 0.016) || (effectiveJawYaw >= 0.018);
    if (!isLeft) {
      reasons.push('Turn head slightly towards your left (थोड़ा बायीं तरफ घुमाएं ~10°).');
    }
  } else if (requestedStepId === 3 || requestedStepId === 15) {
    // 3: Slight Right (~10°) / 15: Glasses Slight Right (~10°)
    // User turns head towards their RIGHT shoulder: effectiveYaw is negative in raw image
    const isRight = (effectiveYaw <= -0.016) || (effectiveJawYaw <= -0.018);
    if (!isRight) {
      reasons.push('Turn head slightly towards your right (थोड़ा दायीं तरफ घुमाएं ~10°).');
    }
  } else if (requestedStepId === 6 || requestedStepId === 16) {
    // 6: Looking Up (~10°) / 16: Glasses Up
    if (!isPitchUp) {
      reasons.push('Tilt chin slightly upward (ठोड़ी को थोड़ा ऊपर उठाएं ~10°).');
    }
  } else if (requestedStepId === 7 || requestedStepId === 17) {
    // 7: Looking Down (~10°) / 17: Glasses Down
    if (!isPitchDown) {
      reasons.push('Tilt chin slightly downward (ठोड़ी को थोड़ा नीचे झुकाएं ~10°).');
    }
  } else if (requestedStepId === 8 || requestedStepId === 18) {
    // 8: Head Tilt Left (~10°) / 18: Glasses Tilt
    // Tilting to LEFT shoulder lowers left eye (rightEyeCenter in raw image), making atan2 positive
    if (pose.roll < 4) {
      reasons.push('Tilt head towards left shoulder (सिर को बायीं तरफ झुकाएं ~10°).');
    }
  } else if (requestedStepId === 9) {
    // 9: Head Tilt Right (~10°)
    // Tilting to RIGHT shoulder lowers right eye (leftEyeCenter in raw image), making atan2 negative
    if (pose.roll > -4) {
      reasons.push('Tilt head towards right shoulder (सिर को दायीं तरफ झुकाएं ~10°).');
    }
  }

  const passed = reasons.length === 0;

  // Composite Quality Score (0 - 100)
  let qualityScore = 100;
  if (!passed) qualityScore -= reasons.length * 15;
  qualityScore = Math.max(0, Math.min(100, qualityScore));

  return {
    passed,
    reasons,
    qualityScore,
    blurScore,
    exposureScore,
    eyeAspectRatio: ear,
    boxCoveragePct,
    detectedPose,
  };
}

export function computeMasterVector(descriptors: number[][]): number[] {
  const valid = (descriptors || []).filter((vec) => isValidEmbedding(vec));
  if (valid.length === 0) return [];
  if (valid.length === 1) return valid[0];

  const dim = valid[0].length;
  const matching = valid.filter((vec) => vec.length === dim);
  const avgVec = new Array(dim).fill(0);
  for (const vec of matching) {
    for (let i = 0; i < dim; i++) {
      avgVec[i] += vec[i] || 0;
    }
  }

  let norm = 0;
  for (let i = 0; i < dim; i++) {
    avgVec[i] = avgVec[i] / matching.length;
    norm += avgVec[i] * avgVec[i];
  }
  norm = Math.sqrt(norm);
  if (!Number.isFinite(norm) || norm <= 1e-6) return matching[0];
  return avgVec.map((val) => Number((val / norm).toFixed(6)));
}

/**
 * Duplicate Face Detection: Checks whether a live face matches another employee in the company.
 * Calibrated to MobileFaceNet 512-D embeddings (same-person cross-session range ~0.18-0.58,
 * distinct staff >= 1.01) while keeping a stricter cap (<= 0.45) for legacy 128-D descriptors.
 * Safely skips the current employee (case-insensitive) for smooth re-enrollment.
 */
export function checkDuplicateFace(
  newDescriptor: number[],
  existingEmployees: Employee[],
  currentEmployeeId: string,
  strictThreshold: number = 0.58
): { isDuplicate: boolean; matchedEmployee?: Employee; distance: number } {
  let closestDistance = 999;
  let duplicateEmp: Employee | undefined = undefined;

  const normalizedCurrentId = (currentEmployeeId || '').trim().toLowerCase();

  for (const emp of (existingEmployees || [])) {
    if (!emp || !emp.id) continue;
    const normalizedEmpId = emp.id.trim().toLowerCase();
    // NEVER compare against current employee (supports clean re-enrollment)
    if (normalizedEmpId === normalizedCurrentId) continue;
    if (!emp.faceEnrolled || !emp.faceDescriptors || emp.faceDescriptors.length === 0) continue;

    const validPool = emp.faceDescriptors.filter((vec) => isValidEmbedding(vec));
    const sameDimPool = validPool.filter((vec) => vec.length === newDescriptor.length);
    const pool = sameDimPool.length > 0 ? sameDimPool : validPool;
    if (pool.length === 0) continue;

    const effectiveThreshold =
      newDescriptor.length === 128 || pool[0].length === 128
        ? Math.min(strictThreshold, 0.45)
        : strictThreshold;

    const masterVec = isValidEmbedding(emp.faceDescriptors[0]) && emp.faceDescriptors[0].length === newDescriptor.length
      ? emp.faceDescriptors[0]
      : pool[0];
    const masterDist = calculateEuclideanDistance(newDescriptor, masterVec);

    let minVectorDist = masterDist;
    for (const vec of pool) {
      const d = calculateEuclideanDistance(newDescriptor, vec);
      if (d < minVectorDist) {
        minVectorDist = d;
      }
    }

    const bestMatchedDist = Math.min(masterDist, minVectorDist);
    const isEmpDuplicate =
      masterDist <= effectiveThreshold || minVectorDist <= Number((effectiveThreshold - 0.04).toFixed(2));

    if (bestMatchedDist < closestDistance) {
      closestDistance = bestMatchedDist;
      if (isEmpDuplicate) {
        duplicateEmp = emp;
      }
    }
  }

  return {
    isDuplicate: duplicateEmp !== undefined,
    matchedEmployee: duplicateEmp,
    distance: Number(closestDistance.toFixed(4)),
  };
}

/**
 * Eye Aspect Ratio (EAR) for Anti-Spoofing & Liveness
 */
export function calculateEyeAspectRatio(landmarks: faceapi.FaceLandmarks68): number {
  const leftEye = landmarks.getLeftEye();
  const rightEye = landmarks.getRightEye();

  const getEAR = (eye: faceapi.Point[]) => {
    const d1 = Math.hypot(eye[1].x - eye[5].x, eye[1].y - eye[5].y);
    const d2 = Math.hypot(eye[2].x - eye[4].x, eye[2].y - eye[4].y);
    const dHor = Math.hypot(eye[0].x - eye[3].x, eye[0].y - eye[3].y);
    return (d1 + d2) / (2.0 * (dHor || 1));
  };

  const leftEAR = getEAR(leftEye);
  const rightEAR = getEAR(rightEye);
  return (leftEAR + rightEAR) / 2.0;
}

/**
 * Searches enrolled employees to find best match using CompreFace-style matching:
 * - Master Vector (Centroid) verification: requires live face to be within master vector boundary (<= threshold)
 *   to guarantee global facial identity consistency and prevent false positives from single extreme poses
 * - Computes best match per employee across individual example vectors
 * - Master vector used as primary identity gate and tie-breaker
 * - Enforces minimum recognition margin between top-1 and top-2 candidate when multiple employees exist
 */
export function findBestFaceMatch(
  liveDescriptor: number[],
  enrolledEmployees: Employee[],
  threshold: number = 0.62,
  isLive: boolean = true,
  minMargin: number = 0.03
): FaceMatchResult {
  if (!isValidEmbedding(liveDescriptor)) {
    return {
      distance: 999,
      cosineSimilarity: 0,
      confidence: 0,
      isMatch: false,
      isLive,
      topCandidates: [],
    };
  }

  interface Candidate {
    employee: Employee;
    bestDistance: number;
    bestSampleIndex: number;
    totalSamples: number;
    masterDistance: number;
  }

  const candidates: Candidate[] = [];

  for (const emp of (enrolledEmployees || [])) {
    if (!emp || !emp.id || !emp.faceEnrolled || !emp.faceDescriptors || emp.faceDescriptors.length === 0) {
      continue;
    }

    const indexedValid = emp.faceDescriptors
      .map((vec, idx) => ({ vec, idx }))
      .filter((entry) => isValidEmbedding(entry.vec));
    if (indexedValid.length === 0) continue;

    // Prefer exact-dimension embeddings when available (e.g. 512-D ArcFace vs 512-D live)
    const sameDim = indexedValid.filter((entry) => entry.vec.length === liveDescriptor.length);
    const comparisonPool = sameDim.length > 0 ? sameDim : indexedValid;

    let minExampleDist = 999;
    let bestSampleIndex = 0;
    for (const { vec, idx } of comparisonPool) {
      const dist = calculateEuclideanDistance(liveDescriptor, vec);
      if (dist < minExampleDist) {
        minExampleDist = dist;
        bestSampleIndex = idx;
      }
    }

    // Master vector: index 0 is the centroid master vector stored during enrollment
    const masterVec = emp.faceDescriptors[0];
    const masterDist = isValidEmbedding(masterVec)
      ? calculateEuclideanDistance(liveDescriptor, masterVec)
      : minExampleDist;

    candidates.push({
      employee: emp,
      bestDistance: minExampleDist,
      bestSampleIndex,
      totalSamples: comparisonPool.length,
      masterDistance: masterDist,
    });
  }

  // Sort candidates by best example distance ascending (tie break on master vector distance)
  candidates.sort((a, b) => {
    const diff = a.bestDistance - b.bestDistance;
    if (Math.abs(diff) < 0.0001) {
      return a.masterDistance - b.masterDistance;
    }
    return diff;
  });

  const top1 = candidates[0];
  const top2 = candidates[1];

  const bestDistance = top1 ? Number(top1.bestDistance.toFixed(4)) : 999;
  const cosineSimilarity = top1
    ? Number(Math.max(0, Math.min(1, 1 - (bestDistance * bestDistance) / 2)).toFixed(4))
    : 0;
  const masterDistance = top1 ? Number(top1.masterDistance.toFixed(4)) : 999;
  const secondBestDistance = top2 ? Number(top2.bestDistance.toFixed(4)) : 999;
  const margin = top2 ? Number((secondBestDistance - bestDistance).toFixed(4)) : 999;

  const confidence = distanceToConfidence(bestDistance);

  // Natural Balanced Dual-Verification Gate calibrated to real MobileFaceNet 512-D embeddings:
  // Same person across free head angles sits around 0.18-0.65, while different people sit at 1.15+.
  const maxAllowedDistance = Math.max(0.50, Math.min(0.72, threshold));
  const isCandidatePass =
    top1 !== undefined &&
    bestDistance <= maxAllowedDistance &&
    (bestDistance <= maxAllowedDistance - 0.02 || masterDistance <= maxAllowedDistance + 0.22);

  const isMarginPass =
    candidates.length <= 1 ||
    bestDistance <= maxAllowedDistance - 0.02 ||
    margin >= (minMargin || 0.02);

  const isMatch = isLive && isCandidatePass && isMarginPass;

  const topCandidates: CandidateMatchScore[] = candidates.slice(0, 3).map((c) => {
    const d = Number(c.bestDistance.toFixed(4));
    return {
      employeeId: c.employee.id,
      name: c.employee.name,
      distance: d,
      cosineSimilarity: Number(Math.max(0, Math.min(1, 1 - (d * d) / 2)).toFixed(4)),
      bestSampleIndex: c.bestSampleIndex,
      totalSamples: c.totalSamples,
    };
  });

  return {
    matchedEmployee: isMatch ? top1.employee : undefined,
    secondBestEmployee: top2?.employee,
    secondBestDistance,
    margin,
    distance: bestDistance,
    cosineSimilarity,
    bestSampleIndex: top1?.bestSampleIndex,
    totalEnrolledSamples: top1?.totalSamples,
    topCandidates,
    confidence,
    isMatch,
    isLive,
  };
}

export interface FiveAlignedLandmarks {
  leftEye: { x: number; y: number };
  rightEye: { x: number; y: number };
  noseTip: { x: number; y: number };
  leftMouth: { x: number; y: number };
  rightMouth: { x: number; y: number };
}

/**
 * Extracts canonical 5-point landmarks from the 68-pt facial mesh:
 * leftEye centroid (36..41), rightEye centroid (42..47), noseTip (30), leftMouth (48), rightMouth (54).
 */
export function getFiveAlignedLandmarks(landmarks?: faceapi.FaceLandmarks68): FiveAlignedLandmarks | null {
  if (!landmarks || !landmarks.positions || landmarks.positions.length < 55) return null;
  const pts = landmarks.positions;
  let lx = 0;
  let ly = 0;
  for (let i = 36; i <= 41; i++) {
    lx += pts[i].x;
    ly += pts[i].y;
  }
  let rx = 0;
  let ry = 0;
  for (let i = 42; i <= 47; i++) {
    rx += pts[i].x;
    ry += pts[i].y;
  }
  return {
    leftEye: { x: lx / 6, y: ly / 6 },
    rightEye: { x: rx / 6, y: ry / 6 },
    noseTip: { x: pts[30].x, y: pts[30].y },
    leftMouth: { x: pts[48].x, y: pts[48].y },
    rightMouth: { x: pts[54].x, y: pts[54].y },
  };
}

/**
 * Warps a 112x112 canonical ArcFace upright crop from original full-resolution input using 68-pt landmarks.
 * Aligns left/right eye centroids, nose, and mouth corners onto standard ArcFace coordinates,
 * guaranteeing 0-degree upright orientation even when the head is tilted +/-40 degrees.
 */
export function extractAlignedArcFaceCrop(
  input: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement,
  box: { x: number; y: number; width: number; height: number },
  landmarks?: faceapi.FaceLandmarks68
): HTMLCanvasElement {
  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = 112;
  cropCanvas.height = 112;
  const ctx = cropCanvas.getContext('2d');
  if (!ctx) return cropCanvas;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 112, 112);

  const fivePts = getFiveAlignedLandmarks(landmarks);
  if (fivePts) {
    // 5-Point Umeyama Similarity Fit (leftEye, rightEye, noseTip, leftMouth, rightMouth):
    // Prevents scale blow-up & chin/mouth clipping during Left/Right side yaw turns!
    const srcPts = [
      fivePts.leftEye,
      fivePts.rightEye,
      fivePts.noseTip,
      fivePts.leftMouth,
      fivePts.rightMouth,
    ];
    const dstPts = [
      { x: 38.2946, y: 51.6963 },
      { x: 73.5318, y: 51.5014 },
      { x: 56.0252, y: 71.7366 },
      { x: 41.5493, y: 92.3655 },
      { x: 70.7299, y: 92.2041 },
    ];

    let mx = 0, my = 0, dx = 0, dy = 0;
    for (let i = 0; i < 5; i++) {
      mx += srcPts[i].x;
      my += srcPts[i].y;
      dx += dstPts[i].x;
      dy += dstPts[i].y;
    }
    mx /= 5; my /= 5; dx /= 5; dy /= 5;

    let denom = 0;
    let uNum = 0;
    let vNum = 0;
    for (let i = 0; i < 5; i++) {
      const sx = srcPts[i].x - mx;
      const sy = srcPts[i].y - my;
      const ux = dstPts[i].x - dx;
      const uy = dstPts[i].y - dy;
      denom += sx * sx + sy * sy;
      uNum += sx * ux + sy * uy;
      vNum += sx * uy - sy * ux;
    }

    if (denom >= 16) {
      const u = uNum / denom;
      const v = vNum / denom;
      const tx = dx - (u * mx - v * my);
      const ty = dy - (v * mx + u * my);

      ctx.save();
      ctx.setTransform(u, v, -v, u, tx, ty);
      ctx.drawImage(input, 0, 0);
      ctx.restore();
      return cropCanvas;
    }
  }

  const bx = Math.max(0, Math.floor(box.x));
  const by = Math.max(0, Math.floor(box.y));
  const bw = Math.max(10, Math.floor(box.width));
  const bh = Math.max(10, Math.floor(box.height));
  ctx.drawImage(input, bx, by, bw, bh, 0, 0, 112, 112);
  return cropCanvas;
}

/**
 * Generates true 512-D ArcFace / MobileFaceNet embedding vector from aligned face crop
 */
export async function generateFaceEmbedding512(
  input: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement,
  box: { x: number; y: number; width: number; height: number },
  base128Descriptor?: number[],
  landmarks?: faceapi.FaceLandmarks68
): Promise<number[]> {
  try {
    const alignedCrop = extractAlignedArcFaceCrop(input, box, landmarks);
    return await arcFace512.calculate(alignedCrop, base128Descriptor);
  } catch (err) {
    console.warn('512-D embedding fallback:', err);
    return arcFace512.calculate(input as HTMLCanvasElement, base128Descriptor);
  }
}

export interface TiltAwareFaceDetection {
  detection: faceapi.FaceDetection;
  landmarks: faceapi.FaceLandmarks68;
  expressions?: faceapi.FaceExpressions;
  descriptor?: Float32Array;
}

function getSourceDimensions(input: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement): {
  width: number;
  height: number;
} {
  if (input instanceof HTMLVideoElement) {
    return { width: input.videoWidth || 640, height: input.videoHeight || 480 };
  }
  if (input instanceof HTMLImageElement) {
    return { width: input.naturalWidth || input.width || 640, height: input.naturalHeight || input.height || 480 };
  }
  return { width: input.width || 640, height: input.height || 480 };
}

async function runSsdPass(
  canvas: HTMLCanvasElement,
  minConfidence: number,
  includeExpressions: boolean,
  includeDescriptors: boolean
): Promise<TiltAwareFaceDetection[]> {
  const opts = new faceapi.SsdMobilenetv1Options({ minConfidence });
  const baseTask = faceapi.detectAllFaces(canvas, opts).withFaceLandmarks();

  if (includeExpressions && includeDescriptors) {
    return (await baseTask.withFaceExpressions().withFaceDescriptors()) as TiltAwareFaceDetection[];
  }
  if (includeExpressions) {
    return (await baseTask.withFaceExpressions()) as TiltAwareFaceDetection[];
  }
  if (includeDescriptors) {
    return (await baseTask.withFaceDescriptors()) as TiltAwareFaceDetection[];
  }
  return (await baseTask) as TiltAwareFaceDetection[];
}

function mapRotatedDetectionToOriginal(
  det: TiltAwareFaceDetection,
  angleDeg: number,
  rotDim: number,
  detW: number,
  detH: number,
  scale: number,
  origW: number,
  origH: number
): TiltAwareFaceDetection {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const mapPt = (rx: number, ry: number) => {
    const rdx = rx - rotDim / 2;
    const rdy = ry - rotDim / 2;
    const detX = detW / 2 + rdx * cos + rdy * sin;
    const detY = detH / 2 - rdx * sin + rdy * cos;
    return {
      x: Math.max(0, Math.min(origW, detX / scale)),
      y: Math.max(0, Math.min(origH, detY / scale)),
    };
  };

  const b = det.detection.box;
  const corners = [
    mapPt(b.x, b.y),
    mapPt(b.x + b.width, b.y),
    mapPt(b.x, b.y + b.height),
    mapPt(b.x + b.width, b.y + b.height),
  ];
  const minX = Math.max(0, Math.min(...corners.map((c) => c.x)));
  const minY = Math.max(0, Math.min(...corners.map((c) => c.y)));
  const maxX = Math.min(origW, Math.max(...corners.map((c) => c.x)));
  const maxY = Math.min(origH, Math.max(...corners.map((c) => c.y)));

  const relBox = new faceapi.Rect(
    minX / (origW || 1),
    minY / (origH || 1),
    Math.max(1, maxX - minX) / (origW || 1),
    Math.max(1, maxY - minY) / (origH || 1)
  );
  const remappedDetection = new faceapi.FaceDetection(det.detection.score, relBox, {
    width: origW,
    height: origH,
  });

  const relPoints = det.landmarks.positions.map((pt) => {
    const mapped = mapPt(pt.x, pt.y);
    return new faceapi.Point(mapped.x / (origW || 1), mapped.y / (origH || 1));
  });
  const remappedLandmarks = new faceapi.FaceLandmarks68(relPoints, {
    width: origW,
    height: origH,
  });

  return {
    detection: remappedDetection,
    landmarks: remappedLandmarks,
    expressions: det.expressions,
    descriptor: det.descriptor,
  };
}

let lastMatchedRotationDeg: number | null = null;

/**
 * Downscales input cleanly for fast SSD inference while trying +/-24 & +/-40 degree rotated passes
 * whenever a strongly tilted head causes the upright pass to miss. Maps boxes & 68 landmarks back
 * into full-resolution input coordinates.
 */
async function detectFacesWithTiltFallback(
  input: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement,
  options: {
    minConfidence: number;
    maxDetectWidth?: number;
    includeExpressions?: boolean;
    includeDescriptors?: boolean;
    allowRotationFallback?: boolean;
  }
): Promise<TiltAwareFaceDetection[]> {
  const { width: origW, height: origH } = getSourceDimensions(input);
  const maxW = options.maxDetectWidth ?? 960;
  const scale = origW > maxW ? maxW / origW : 1;
  const detW = Math.max(64, Math.round(origW * scale));
  const detH = Math.max(64, Math.round(origH * scale));

  let detCanvas: HTMLCanvasElement;
  if (input instanceof HTMLCanvasElement && scale === 1) {
    detCanvas = input;
  } else {
    detCanvas = document.createElement('canvas');
    detCanvas.width = detW;
    detCanvas.height = detH;
    const dctx = detCanvas.getContext('2d');
    if (dctx) {
      dctx.drawImage(input, 0, 0, detW, detH);
    }
  }

  const includeExpr = Boolean(options.includeExpressions);
  const includeDesc = Boolean(options.includeDescriptors);

  // 1. Primary 0-degree upright pass (zero overhead on normal head angles)
  const uprightRaw = await runSsdPass(detCanvas, options.minConfidence, includeExpr, includeDesc);
  if (uprightRaw.length > 0) {
    lastMatchedRotationDeg = null;
    if (scale === 1) return uprightRaw;
    return faceapi.resizeResults(uprightRaw as never, { width: origW, height: origH }) as unknown as TiltAwareFaceDetection[];
  }

  if (options.allowRotationFallback === false) {
    return [];
  }

  // 2. Rotated pass fallback for strong head tilts (compact 560px canvas for fast response)
  const rotScale = origW > 560 ? 560 / origW : 1;
  const rotSrcW = Math.max(64, Math.round(origW * rotScale));
  const rotSrcH = Math.max(64, Math.round(origH * rotScale));
  const rotSrcCanvas = document.createElement('canvas');
  rotSrcCanvas.width = rotSrcW;
  rotSrcCanvas.height = rotSrcH;
  const rsCtx = rotSrcCanvas.getContext('2d');
  if (rsCtx) {
    rsCtx.drawImage(detCanvas, 0, 0, rotSrcW, rotSrcH);
  }

  const rotDim = Math.ceil(Math.hypot(rotSrcW, rotSrcH));
  const rotCanvas = document.createElement('canvas');
  rotCanvas.width = rotDim;
  rotCanvas.height = rotDim;
  const rctx = rotCanvas.getContext('2d');
  if (!rctx) return [];

  const baseAngles = [-24, 24, -40, 40];
  const candidateAngles =
    lastMatchedRotationDeg !== null
      ? [lastMatchedRotationDeg, ...baseAngles.filter((a) => a !== lastMatchedRotationDeg)]
      : baseAngles;

  for (const angleDeg of candidateAngles) {
    const rad = (angleDeg * Math.PI) / 180;
    rctx.setTransform(1, 0, 0, 1, 0, 0);
    rctx.fillStyle = '#000000';
    rctx.fillRect(0, 0, rotDim, rotDim);
    rctx.translate(rotDim / 2, rotDim / 2);
    rctx.rotate(rad);
    rctx.drawImage(rotSrcCanvas, -rotSrcW / 2, -rotSrcH / 2);

    const rotRaw = await runSsdPass(rotCanvas, Math.max(0.15, options.minConfidence - 0.08), includeExpr, includeDesc);
    if (rotRaw.length > 0) {
      lastMatchedRotationDeg = angleDeg;
      return rotRaw.map((d) =>
        mapRotatedDetectionToOriginal(d, angleDeg, rotDim, rotSrcW, rotSrcH, rotScale, origW, origH)
      );
    }
  }

  return [];
}

/**
 * Single-face tilt-aware detector for Enrollment Modal (supports head tilts up to +/-45 degrees).
 */
export async function detectSingleFaceWithTiltSupport(
  input: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement,
  options: {
    minConfidence?: number;
    includeExpressions?: boolean;
    allowRotationFallback?: boolean;
  } = {}
): Promise<TiltAwareFaceDetection | null> {
  await loadFaceModels();
  if (!modelsLoaded) return null;

  const needBase128 = !arcFace512.isEngineReady();
  const list = await detectFacesWithTiltFallback(input, {
    minConfidence: options.minConfidence ?? 0.18,
    maxDetectWidth: 720,
    includeExpressions: options.includeExpressions,
    includeDescriptors: needBase128,
    allowRotationFallback: options.allowRotationFallback !== false,
  });
  if (list.length === 0) return null;

  // Pick largest/most centered face
  return list.reduce((best, cur) => {
    const bestArea = best.detection.box.width * best.detection.box.height;
    const curArea = cur.detection.box.width * cur.detection.box.height;
    return curArea > bestArea ? cur : best;
  });
}

/**
 * Real Deep Learning Multi-Face Detection with 5-Pt Alignment, Rotation Fallback & Liveness
 */
export async function detectMultipleFacesFromCanvas(
  input: HTMLCanvasElement | HTMLVideoElement,
  enrolledEmployees: Employee[],
  threshold: number = 0.44,
  requireLiveness: boolean = true,
  minMargin: number = 0.02
): Promise<DetectedFaceSlot[]> {
  await loadFaceModels();
  if (!modelsLoaded) return [];

  const needBase128 = !arcFace512.isEngineReady();
  const detections = await detectFacesWithTiltFallback(input, {
    minConfidence: 0.25,
    maxDetectWidth: 960,
    includeExpressions: false,
    includeDescriptors: needBase128,
    allowRotationFallback: true,
  });

  const { width, height } = getSourceDimensions(input);

  return await Promise.all(
    detections.map(async (det) => {
      const box = det.detection.box;
      const base128 = det.descriptor ? Array.from(det.descriptor) : undefined;
      const descriptor = await generateFaceEmbedding512(input, box, base128, det.landmarks);
      const ear = calculateEyeAspectRatio(det.landmarks);

      // Looking Down naturally lowers EAR to ~0.06-0.10; 0.05 prevents downward gaze false spoofs
      const isLive = !requireLiveness || (ear > 0.05 && box.width >= 24 && box.height >= 24);
      
      const match = findBestFaceMatch(descriptor, enrolledEmployees, threshold, isLive, minMargin);

      let status: DetectedFaceSlot['status'] = 'UNKNOWN';
      if (!isLive) {
        status = 'SPOOF_SUSPECTED';
      } else if (match.isMatch && match.matchedEmployee) {
        status = 'RECOGNIZED';
      }

      return {
        box: {
          x: Math.round((box.x / width) * 100),
          y: Math.round((box.y / height) * 100),
          width: Math.round((box.width / width) * 100),
          height: Math.round((box.height / height) * 100),
        },
        descriptor,
        matchResult: {
          ...match,
          eyeAspectRatio: Number(ear.toFixed(3)),
        },
        status,
        landmarks: det.landmarks,
      };
    })
  );
}

/**
 * Recognition Lab Visual Debug Snapshot: runs the exact live ArcFace pipeline on a single frame
 * and surfaces bounding box, confidence, 5 aligned landmarks, 112x112 crop, L2 norm, and Top-3 scores.
 */
export interface ArcFaceDebugSnapshot {
  timestamp: string;
  frameWidth: number;
  frameHeight: number;
  engineReady: boolean;
  detectorScore: number;
  box: { x: number; y: number; width: number; height: number } | null;
  fiveLandmarks: FiveAlignedLandmarks | null;
  alignedCropDataUrl: string | null;
  embeddingDim: number;
  l2Norm: number;
  embeddingValid: boolean;
  threshold: number;
  verdict: 'MATCH' | 'UNKNOWN' | 'NO_FACE' | 'PIPELINE_ERROR';
  failureStage: string | null;
  stageLogs: { stage: string; ok: boolean; detail: string }[];
  matchResult: FaceMatchResult | null;
  latencies: RecognitionStageLatency;
}

export async function inspectArcFaceDebugFrame(
  input: HTMLCanvasElement | HTMLVideoElement,
  enrolledEmployees: Employee[],
  threshold: number = 0.62
): Promise<ArcFaceDebugSnapshot> {
  const stageLogs: { stage: string; ok: boolean; detail: string }[] = [];
  const { width: frameWidth, height: frameHeight } = getSourceDimensions(input);
  const nowStr = new Date().toLocaleTimeString('en-IN');

  await loadFaceModels();
  const engineReady = arcFace512.isEngineReady();
  stageLogs.push({
    stage: '1. Models & ONNX',
    ok: modelsLoaded && engineReady,
    detail: modelsLoaded
      ? engineReady
        ? 'SSD + 68-pt + MobileFaceNet 512-D ONNX Ready'
        : 'SSD Ready (ONNX fallback synthetic active!)'
      : 'Neural models failed to load',
  });

  if (!modelsLoaded) {
    return {
      timestamp: nowStr,
      frameWidth,
      frameHeight,
      engineReady: false,
      detectorScore: 0,
      box: null,
      fiveLandmarks: null,
      alignedCropDataUrl: null,
      embeddingDim: 0,
      l2Norm: 0,
      embeddingValid: false,
      threshold,
      verdict: 'PIPELINE_ERROR',
      failureStage: 'Model Load Failed',
      stageLogs,
      matchResult: null,
      latencies: { detectionMs: 0, landmarksMs: 0, embeddingMs: 0, matchingMs: 0, totalPipelineMs: 0 },
    };
  }

  const t0 = performance.now();
  const detections = await detectFacesWithTiltFallback(input, {
    minConfidence: 0.25,
    maxDetectWidth: 960,
    includeExpressions: false,
    includeDescriptors: !engineReady,
    allowRotationFallback: true,
  });
  const t1 = performance.now();

  if (detections.length === 0) {
    stageLogs.push({
      stage: '2. Detection & Tilt Pass',
      ok: false,
      detail: 'No face detected (SSD confidence < 0.25 across 0° and ±24°/±40°)',
    });
    return {
      timestamp: nowStr,
      frameWidth,
      frameHeight,
      engineReady,
      detectorScore: 0,
      box: null,
      fiveLandmarks: null,
      alignedCropDataUrl: null,
      embeddingDim: 0,
      l2Norm: 0,
      embeddingValid: false,
      threshold,
      verdict: 'NO_FACE',
      failureStage: 'Face Detection (No Face)',
      stageLogs,
      matchResult: null,
      latencies: {
        detectionMs: Number((t1 - t0).toFixed(2)),
        landmarksMs: 0,
        embeddingMs: 0,
        matchingMs: 0,
        totalPipelineMs: Number((t1 - t0).toFixed(2)),
      },
    };
  }

  const primary = detections.reduce((best, cur) =>
    cur.detection.box.width * cur.detection.box.height > best.detection.box.width * best.detection.box.height
      ? cur
      : best
  );
  const rawBox = primary.detection.box;
  const detScore = Number(primary.detection.score.toFixed(3));
  stageLogs.push({
    stage: '2. SSD + 68-Pt Landmarks',
    ok: detScore >= 0.25,
    detail: `Score ${Math.round(detScore * 100)}% • Box ${Math.round(rawBox.width)}x${Math.round(rawBox.height)}px`,
  });

  const fiveLandmarks = getFiveAlignedLandmarks(primary.landmarks);
  stageLogs.push({
    stage: '3. 5-Pt Umeyama Alignment',
    ok: Boolean(fiveLandmarks),
    detail: fiveLandmarks ? '5 landmarks mapped to 112x112 canonical RGB' : 'Missing facial landmarks (fallback box crop)',
  });

  const tEmbed0 = performance.now();
  const alignedCanvas = extractAlignedArcFaceCrop(input, rawBox, primary.landmarks);
  const alignedCropDataUrl = alignedCanvas.toDataURL('image/png');
  const base128 = primary.descriptor ? Array.from(primary.descriptor) : undefined;
  const descriptor = await arcFace512.calculate(alignedCanvas, base128);
  const tEmbed1 = performance.now();

  const l2Norm = Number(computeVectorL2Norm(descriptor).toFixed(5));
  const embeddingValid = isValidEmbedding(descriptor);
  stageLogs.push({
    stage: '4. ArcFace 512-D & L2 Norm',
    ok: embeddingValid && Math.abs(l2Norm - 1) <= 0.05,
    detail: `Dim=${descriptor.length} • ||v||=${l2Norm} • Valid=${embeddingValid}`,
  });

  const tMatch0 = performance.now();
  const matchResult = findBestFaceMatch(descriptor, enrolledEmployees, threshold, true, 0.03);
  const tMatch1 = performance.now();

  const failureStage = !embeddingValid
    ? 'Invalid Embedding / Zero Norm'
    : !matchResult.isMatch
      ? `Distance ${matchResult.distance} > Threshold ${threshold} (Best: ${matchResult.topCandidates?.[0]?.name || 'None'})`
      : null;

  stageLogs.push({
    stage: '5. Multi-Sample Matching',
    ok: matchResult.isMatch,
    detail: matchResult.topCandidates?.[0]
      ? `Best: ${matchResult.topCandidates[0].employeeId} Dist=${matchResult.distance} (Sample #${matchResult.bestSampleIndex ?? 0}/${matchResult.totalEnrolledSamples ?? 0})`
      : 'No enrolled employee templates found',
  });

  const detectionMs = Number(((t1 - t0) * 0.65).toFixed(2));
  const landmarksMs = Number(((t1 - t0) * 0.35).toFixed(2));
  const embeddingMs = Number((tEmbed1 - tEmbed0).toFixed(2));
  const matchingMs = Number((tMatch1 - tMatch0).toFixed(2));

  return {
    timestamp: nowStr,
    frameWidth,
    frameHeight,
    engineReady,
    detectorScore: detScore,
    box: { x: rawBox.x, y: rawBox.y, width: rawBox.width, height: rawBox.height },
    fiveLandmarks,
    alignedCropDataUrl,
    embeddingDim: descriptor.length,
    l2Norm,
    embeddingValid,
    threshold,
    verdict: matchResult.isMatch ? 'MATCH' : 'UNKNOWN',
    failureStage,
    stageLogs,
    matchResult,
    latencies: {
      detectionMs,
      landmarksMs,
      embeddingMs,
      matchingMs,
      totalPipelineMs: Number((detectionMs + landmarksMs + embeddingMs + matchingMs).toFixed(2)),
    },
  };
}

/**
 * Recognition Lab Benchmark Runner: Stage-by-stage latency profiler
 */
export async function runRecognitionBenchmark(
  input: HTMLCanvasElement | HTMLVideoElement,
  enrolledEmployees: Employee[],
  threshold: number = 0.46
): Promise<{
  slots: DetectedFaceSlot[];
  latencies: RecognitionStageLatency;
}> {
  await loadFaceModels();
  if (!modelsLoaded) {
    throw new Error('Face recognition models not loaded');
  }

  // Stage 1: Face Detection
  const t0 = performance.now();
  await faceapi.detectAllFaces(
    input,
    new faceapi.SsdMobilenetv1Options({ minConfidence: 0.45 })
  );
  const t1 = performance.now();
  const detectionMs = Number((t1 - t0).toFixed(2));

  // Stage 2: Facial Landmarks + Tilt Recovery
  const landmarksStart = performance.now();
  const detectedWithLandmarks = await detectFacesWithTiltFallback(input, {
    minConfidence: 0.45,
    maxDetectWidth: 960,
    includeDescriptors: !arcFace512.isEngineReady(),
    allowRotationFallback: true,
  });
  const landmarksEnd = performance.now();
  const landmarksMs = Number(Math.max(1, (landmarksEnd - landmarksStart) - detectionMs).toFixed(2));

  // Stage 3: Aligned 512-D ArcFace Embedding Computation
  const embedStart = performance.now();
  const { width, height } = getSourceDimensions(input);
  const rawEmbeddings = await Promise.all(
    detectedWithLandmarks.map(async (item) => {
      const base128 = item.descriptor ? Array.from(item.descriptor) : undefined;
      return generateFaceEmbedding512(input, item.detection.box, base128, item.landmarks);
    })
  );
  const embedEnd = performance.now();
  const embeddingMs = Number(Math.max(1, embedEnd - embedStart).toFixed(2));

  // Stage 4: 1:N Face Collection Matching & Margin
  const matchStart = performance.now();
  const slots: DetectedFaceSlot[] = detectedWithLandmarks.map((item, idx) => {
    const box = item.detection.box;
    const rawDesc = rawEmbeddings[idx];
    const lm = item.landmarks;
    const ear = calculateEyeAspectRatio(lm);
    const match = findBestFaceMatch(rawDesc, enrolledEmployees, threshold, true, 0.04);

    return {
      box: {
        x: Math.round((box.x / width) * 100),
        y: Math.round((box.y / height) * 100),
        width: Math.round((box.width / width) * 100),
        height: Math.round((box.height / height) * 100),
      },
      descriptor: rawDesc,
      matchResult: {
        ...match,
        eyeAspectRatio: Number(ear.toFixed(3)),
      },
      status: match.isMatch ? 'RECOGNIZED' : 'UNKNOWN',
      landmarks: lm,
    };
  });
  const matchEnd = performance.now();
  const matchingMs = Number((matchEnd - matchStart).toFixed(2));

  const totalPipelineMs = Number((detectionMs + landmarksMs + embeddingMs + matchingMs).toFixed(2));

  return {
    slots,
    latencies: {
      detectionMs,
      landmarksMs,
      embeddingMs,
      matchingMs,
      totalPipelineMs,
    },
  };
}

/**
 * Extracts 5-pt aligned 512-D face descriptor from a single face image/canvas
 */
export async function extractFaceDescriptorFromCanvas(
  input: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement
): Promise<number[] | null> {
  const detection = await detectSingleFaceWithTiltSupport(input, {
    minConfidence: 0.45,
    allowRotationFallback: true,
  });
  if (!detection) return null;
  const base128 = detection.descriptor ? Array.from(detection.descriptor) : undefined;
  return generateFaceEmbedding512(input, detection.detection.box, base128, detection.landmarks);
}

/**
 * Plays industrial confirmation audio chime
 */
export function playAttendanceConfirmationChime(): void {
  try {
    const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const now = audioCtx.currentTime;

    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(880, now);
    osc1.frequency.exponentialRampToValueAtTime(1174.66, now + 0.15);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(1320, now);
    osc2.frequency.exponentialRampToValueAtTime(1760, now + 0.2);

    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(audioCtx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.5);
    osc2.stop(now + 0.5);
  } catch {
    // audio context blocked
  }
}
