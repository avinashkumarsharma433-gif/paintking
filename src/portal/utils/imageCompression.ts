/**
 * Browser-native canvas image compression & Cloudinary upload utility for PaintKing PK-OS QA/QC proofs.
 * Zero external dependencies — scales down images proportionally (max 1200px) to JPEG (~0.75 quality)
 * and uploads directly to Cloudinary (`lqmdr4jt` / `paintking_qa_proofs`), returning public HTTPS `secure_url`.
 */
export interface CompressImageOptions {
  maxDimension?: number;
  quality?: number;
}

const CLOUDINARY_CLOUD_NAME =
  (typeof import.meta !== 'undefined' &&
    (import.meta as { env?: Record<string, string> }).env?.VITE_CLOUDINARY_CLOUD_NAME) ||
  'lqmdr4jt';

const CLOUDINARY_UPLOAD_PRESET =
  (typeof import.meta !== 'undefined' &&
    (import.meta as { env?: Record<string, string> }).env?.VITE_CLOUDINARY_UPLOAD_PRESET) ||
  'paintking_qa_proofs';

const renderCompressedCanvas = (
  file: File,
  options: CompressImageOptions = {}
): Promise<{ canvas: HTMLCanvasElement; quality: number }> => {
  const maxDimension = options.maxDimension ?? 1200;
  const quality = options.quality ?? 0.75;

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
 * Compresses the image in-browser (`max 1200px`, JPEG `0.75`) and uploads directly to Cloudinary,
 * returning the permanent public `secure_url` (never stores raw base64 inside localStorage).
 */
export const uploadCompressedProofToCloudinary = async (
  file: File,
  options: CompressImageOptions & { filePrefix?: string; tags?: string[] } = {}
): Promise<string> => {
  const compressedBlob = await compressImageToBlob(file, options);
  const safePrefix = (options.filePrefix || 'qa_proof').replace(/[^a-zA-Z0-9_-]/g, '_');

  const formData = new FormData();
  formData.append('file', compressedBlob, `${safePrefix}_${Date.now()}.jpg`);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  if (options.tags && options.tags.length > 0) {
    formData.append('tags', options.tags.join(','));
  }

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
