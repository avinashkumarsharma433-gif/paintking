/**
 * Browser-native canvas image compression & organized Cloudinary upload utility for PaintKing PK-OS.
 * Compresses images proportionally (max 2000px) to JPEG (~0.85 quality) and uploads to structured folders:
 *   paintking/erp_portal/<plant>/<category>/<YYYY-MM>/<job_card_or_wo>/<proof_type>_<part>_<timestamp>.jpg
 */
export interface CompressImageOptions {
  maxDimension?: number;
  quality?: number;
}

export type CloudinaryProofCategory = 'fpa' | 'ipqc' | 'oqc' | 'pdi' | 'iqc' | 'portal' | 'hr_avatars' | 'hr_attendance';

export interface CloudinaryProofUploadOptions extends CompressImageOptions {
  plant?: string;
  category: CloudinaryProofCategory;
  referenceNo?: string;
  proofType: string;
  customer?: string;
  partCode?: string;
  woNo?: string;
  date?: string;
  tags?: string[];
}

const CLOUDINARY_CLOUD_NAME =
  (typeof import.meta !== 'undefined' &&
    (import.meta as { env?: Record<string, string> }).env?.VITE_CLOUDINARY_CLOUD_NAME) ||
  'lqmdr4jt';

const CLOUDINARY_UPLOAD_PRESET =
  (typeof import.meta !== 'undefined' &&
    (import.meta as { env?: Record<string, string> }).env?.VITE_CLOUDINARY_UPLOAD_PRESET) ||
  'paintking_qa_proofs';

const sanitizeSegment = (value: string | undefined, fallback: string, lowercase = false): string => {
  const cleaned = (value || '')
    .trim()
    .replace(/[/\\]+/g, '-')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 48);
  const resolved = cleaned || fallback;
  return lowercase ? resolved.toLowerCase() : resolved;
};

const sanitizeContextValue = (value: string | undefined): string =>
  (value || '-').replace(/[|=]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || '-';

export const buildCloudinaryProofTarget = (
  options: Pick<
    CloudinaryProofUploadOptions,
    'plant' | 'category' | 'referenceNo' | 'proofType' | 'partCode' | 'date'
  >
): { assetFolder: string; fileName: string; publicId: string } => {
  const rawPlant = options.plant && options.plant !== 'ALL' ? options.plant : 'general';
  const plantSlug = sanitizeSegment(rawPlant, 'general', true);
  const categorySlug = sanitizeSegment(options.category, 'portal', true);

  const parsedMonth = options.date && /^\d{4}-\d{2}/.test(options.date)
    ? options.date.slice(0, 7)
    : new Date().toISOString().slice(0, 7);

  const refFolder = sanitizeSegment(options.referenceNo, 'unassigned_lot');
  const assetFolder = `paintking/erp_portal/${plantSlug}/${categorySlug}/${parsedMonth}/${refFolder}`;

  const proofSlug = sanitizeSegment(options.proofType, 'proof', true);
  const partSlug = sanitizeSegment(options.partCode, '', true);
  const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
  const rand = Math.floor(100 + Math.random() * 900);

  const fileName = [proofSlug, partSlug, `${stamp}_${rand}`].filter(Boolean).join('_');
  return {
    assetFolder,
    fileName,
    publicId: `${assetFolder}/${fileName}`
  };
};

const renderCompressedCanvas = (
  file: File,
  options: CompressImageOptions = {}
): Promise<{ canvas: HTMLCanvasElement; quality: number }> => {
  const maxDimension = options.maxDimension ?? 2000;
  const quality = options.quality ?? 0.85;

  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (JPG, PNG, or WEBP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Empty image data.'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Failed to decode selected image.'));
      img.onload = () => {
        try {
          let targetWidth = img.naturalWidth || img.width;
          let targetHeight = img.naturalHeight || img.height;

          if (targetWidth <= 0 || targetHeight <= 0) {
            reject(new Error('Invalid image dimensions.'));
            return;
          }

          if (targetWidth > maxDimension || targetHeight > maxDimension) {
            if (targetWidth >= targetHeight) {
              targetHeight = Math.round((targetHeight * maxDimension) / targetWidth);
              targetWidth = maxDimension;
            } else {
              targetWidth = Math.round((targetWidth * maxDimension) / targetHeight);
              targetHeight = maxDimension;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = targetWidth;
          canvas.height = targetHeight;

          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas 2D context is unavailable in this browser.'));
            return;
          }

          // Fill white background before drawing so transparent PNGs convert cleanly to JPEG
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, targetWidth, targetHeight);
          ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

          resolve({ canvas, quality });
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Image compression failed.'));
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
};

export const compressImageToDataUrl = async (
  file: File,
  options: CompressImageOptions = {}
): Promise<string> => {
  const { canvas, quality } = await renderCompressedCanvas(file, options);
  return canvas.toDataURL('image/jpeg', quality);
};

export const compressImageToBlob = async (
  file: File,
  options: CompressImageOptions = {}
): Promise<Blob> => {
  const { canvas, quality } = await renderCompressedCanvas(file, options);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => {
        if (!blob) {
          reject(new Error('Failed to encode compressed JPEG blob.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
};

/**
 * Compresses the image in-browser (`max 2000px`, JPEG `0.85`) and uploads directly to an
 * organized Cloudinary folder (`paintking/erp_portal/<plant>/<category>/<YYYY-MM>/<ref>`),
 * returning the permanent public HTTPS `secure_url`.
 */
export const uploadCompressedProofToCloudinary = async (
  file: File,
  options: CloudinaryProofUploadOptions
): Promise<string> => {
  const compressedBlob = await compressImageToBlob(file, options);
  const { assetFolder, fileName, publicId } = buildCloudinaryProofTarget(options);

  const plantTag = sanitizeSegment(options.plant && options.plant !== 'ALL' ? options.plant : 'general', 'general', true);
  const refTag = sanitizeSegment(options.referenceNo, '', true);
  const mergedTags = Array.from(
    new Set(['paintking', 'erp_portal', plantTag, options.category, ...(refTag ? [refTag] : []), ...(options.tags || [])])
  );

  const contextPairs = [
    `plant=${sanitizeContextValue(options.plant || 'Haridwar')}`,
    `category=${sanitizeContextValue(options.category.toUpperCase())}`,
    `reference=${sanitizeContextValue(options.referenceNo)}`,
    `wo_no=${sanitizeContextValue(options.woNo)}`,
    `customer=${sanitizeContextValue(options.customer)}`,
    `part_code=${sanitizeContextValue(options.partCode)}`,
    `proof_type=${sanitizeContextValue(options.proofType)}`
  ].join('|');

  const formData = new FormData();
  formData.append('file', compressedBlob, `${fileName}.jpg`);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  formData.append('asset_folder', assetFolder);
  formData.append('public_id', publicId);
  formData.append('tags', mergedTags.join(','));
  formData.append('context', contextPairs);

  const endpoint = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;
  const response = await fetch(endpoint, {
    method: 'POST',
    body: formData
  });

  const payload = (await response.json().catch(() => null)) as
    | { secure_url?: string; error?: { message?: string } }
    | null;

  if (!response.ok || !payload?.secure_url) {
    const errMsg = payload?.error?.message || `Cloudinary upload failed (HTTP ${response.status}).`;
    throw new Error(errMsg);
  }

  return payload.secure_url;
};

/**
 * Converts a captured camera DataURL (e.g. from face attendance snapshots) to JPEG Blob
 * and uploads it directly to Cloudinary under `paintking/erp_portal/<plant>/hr_attendance/...`.
 * Returns permanent HTTPS `secure_url` (never stores raw base64 snapshots in Supabase).
 */
export const uploadDataUrlToCloudinary = async (
  dataUrl: string,
  options: CloudinaryProofUploadOptions
): Promise<string> => {
  if (!dataUrl || !dataUrl.startsWith('data:image')) {
    if (dataUrl && dataUrl.startsWith('https://')) return dataUrl;
    throw new Error('Invalid image data for Cloudinary snapshot upload.');
  }
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const safeName = `${sanitizeSegment(options.proofType, 'snapshot', true)}.jpg`;
  const file = new File([blob], safeName, { type: blob.type || 'image/jpeg' });
  return uploadCompressedProofToCloudinary(file, {
    ...options,
    maxDimension: options.maxDimension ?? 900,
    quality: options.quality ?? 0.88,
  });
};

/**
 * Center-crops and scales a File or image DataURL/URL to a crisp 500x500 square WebP DataURL
 * (with JPEG fallback) for standardized HR Employee & ERP User profile avatars.
 */
export const compressStaffAvatar = (
  source: File | string,
  size = 500,
  quality = 0.85
): Promise<string> =>
  new Promise((resolve, reject) => {
    const drawFromSrc = (imgSrc: string) => {
      const img = new Image();
      if (imgSrc.startsWith('http://') || imgSrc.startsWith('https://')) {
        img.crossOrigin = 'anonymous';
      }
      img.onerror = () => reject(new Error('Invalid or corrupted image file.'));
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const minSide = Math.min(w, h);
        if (minSide <= 0) {
          reject(new Error('Invalid image dimensions.'));
          return;
        }
        const sx = Math.max(0, Math.floor((w - minSide) / 2));
        const sy = Math.max(0, Math.floor((h - minSide) / 2));

        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas compression unavailable in this browser.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        const webpUrl = canvas.toDataURL('image/webp', quality);
        if (webpUrl.startsWith('data:image/webp')) {
          resolve(webpUrl);
          return;
        }
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.src = imgSrc;
    };

    if (typeof source === 'string') {
      if (!source.trim()) {
        reject(new Error('Empty profile photo source.'));
        return;
      }
      drawFromSrc(source.trim());
      return;
    }

    if (!source.type.startsWith('image/')) {
      reject(new Error('Please select a valid PNG, JPG, or WebP image file.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => drawFromSrc(String(reader.result || ''));
    reader.readAsDataURL(source);
  });
