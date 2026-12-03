/**
 * Browser-native canvas image compression utility for PaintKing PK-OS QA/QC proofs.
 * Zero external dependencies — scales down images proportionally (max 1200px) and
 * exports compressed JPEG (~0.75 quality) data URLs for lightweight localStorage & Supabase sync.
 */
export interface CompressImageOptions {
  maxDimension?: number;
  quality?: number;
}

export const compressImageToDataUrl = (
  file: File,
  options: CompressImageOptions = {}
): Promise<string> => {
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

          const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(compressedDataUrl);
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Image compression failed.'));
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
};
