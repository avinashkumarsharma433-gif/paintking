import React, { useState } from 'react';
import { AlertTriangle, Camera, ImagePlus, Loader2, X } from 'lucide-react';
import {
  CloudinaryProofCategory,
  CloudinaryProofUploadOptions,
  uploadCompressedProofToCloudinary
} from '../utils/imageCompression';

export interface DefectEvidenceItem {
  key: string;
  label: string;
  statusLabel?: string;
  reason?: string;
  photoUrl: string;
}

interface DefectPhotoReasonRowProps {
  reason?: string;
  onReasonChange?: (value: string) => void;
  reasonPlaceholder?: string;
  hideReasonInput?: boolean;
  photoUrl?: string;
  altText?: string;
  uploadOptions: Omit<CloudinaryProofUploadOptions, 'category'> & {
    category: CloudinaryProofCategory;
  };
  onPhotoUploaded: (url: string) => void;
  onPhotoRemoved: () => void;
  onUploadingChange?: (isUploading: boolean) => void;
  compact?: boolean;
}

/**
 * Shared PK-OS inline defect reason & proof photo upload row:
 * - Mobile / Tablet (<1024px): Direct rear Camera icon (`capture="environment"`) + Gallery picker
 * - Desktop (>=1024px): Clean computer file upload pill (`Upload Photo`)
 * Compresses & uploads directly to Cloudinary via `uploadCompressedProofToCloudinary`.
 */
export const DefectPhotoReasonRow: React.FC<DefectPhotoReasonRowProps> = ({
  reason = '',
  onReasonChange,
  reasonPlaceholder = 'Fail / Defect reason likhein...',
  hideReasonInput = false,
  photoUrl,
  altText = 'Defect proof photo',
  uploadOptions,
  onPhotoUploaded,
  onPhotoRemoved,
  onUploadingChange,
  compact = false
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError(null);
    setIsUploading(true);
    onUploadingChange?.(true);
    try {
      const cloudinaryUrl = await uploadCompressedProofToCloudinary(file, uploadOptions);
      onPhotoUploaded(cloudinaryUrl);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setIsUploading(false);
      onUploadingChange?.(false);
    }
  };

  const photoButtons = (
    <>
      {/* Mobile & Tablet (<1024px): Camera capture icon + Gallery file picker */}
      <div className="flex items-center gap-1 lg:hidden shrink-0">
        <label
          title="Camera se photo click karein"
          className={`h-8 w-8 rounded-full border inline-flex items-center justify-center transition cursor-pointer active:scale-95 ${
            isUploading
              ? 'bg-[#faf3e0] border-[#f4e5be] text-[#8a6521] pointer-events-none'
              : 'bg-[#faf3e0] hover:bg-[#f4e5be] border-[#f4e5be] text-[#8a6521]'
          }`}
        >
          {isUploading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#c09748]" />
          ) : (
            <Camera className="w-3.5 h-3.5 text-[#8a6521]" />
          )}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            disabled={isUploading}
            onChange={handleFilePicked}
            className="hidden"
          />
        </label>
        <label
          title="Gallery se photo select karein"
          className={`h-8 w-8 rounded-full border inline-flex items-center justify-center transition cursor-pointer active:scale-95 ${
            isUploading
              ? 'bg-[#f2f2f3] border-[#dcdfe4] text-[#777b86] pointer-events-none opacity-60'
              : 'bg-[#f2f2f3] hover:bg-[#e5e7eb] border-[#dcdfe4] text-[#17191c]'
          }`}
        >
          <ImagePlus className="w-3.5 h-3.5 text-[#c09748]" />
          <input
            type="file"
            accept="image/*"
            disabled={isUploading}
            onChange={handleFilePicked}
            className="hidden"
          />
        </label>
      </div>

      {/* Desktop (>=1024px): Clean file upload button */}
      <label
        title="Computer se defect photo upload karein"
        className={`hidden lg:inline-flex h-8 px-3 rounded-full border text-[11px] font-semibold items-center gap-1.5 shrink-0 transition cursor-pointer active:scale-95 ${
          isUploading
            ? 'bg-[#faf3e0] border-[#f4e5be] text-[#8a6521] pointer-events-none'
            : 'bg-[#f2f2f3] hover:bg-[#e5e7eb] border-[#dcdfe4] text-[#17191c]'
        }`}
      >
        {isUploading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#c09748]" />
            <span>Uploading...</span>
          </>
        ) : (
          <>
            <ImagePlus className="w-3.5 h-3.5 text-[#c09748]" />
            <span>{photoUrl ? 'Change Photo' : 'Upload Photo'}</span>
          </>
        )}
        <input
          type="file"
          accept="image/*"
          disabled={isUploading}
          onChange={handleFilePicked}
          className="hidden"
        />
      </label>
    </>
  );

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      {hideReasonInput ? (
        <div className="flex items-center justify-between gap-2 p-2 rounded-[12px] bg-rose-50/50 border border-rose-200">
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
            <span className="text-[11px] font-semibold text-rose-900 truncate">
              Defect Photo Proof (Optional)
            </span>
          </div>
          {photoButtons}
        </div>
      ) : (
        <div className="flex items-center gap-1.5 sm:gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          <input
            type="text"
            value={reason}
            onChange={e => onReasonChange?.(e.target.value)}
            placeholder={reasonPlaceholder}
            className="flex-1 min-w-0 h-8 px-2.5 text-xs rounded-[10px] border border-rose-200 bg-white text-rose-900 placeholder:text-rose-300 focus:outline-none focus:border-rose-400"
          />
          {photoButtons}
        </div>
      )}

      {uploadError && (
        <p className="text-[11px] text-rose-700 font-medium pl-1">{uploadError}</p>
      )}

      {photoUrl && (
        <div className="flex items-center justify-between gap-2.5 p-2 rounded-[12px] bg-white border border-rose-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <a
              href={photoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 block rounded-[8px] overflow-hidden border border-[#ececec]"
              title="View full defect photo"
            >
              <img
                src={photoUrl}
                alt={altText}
                className="w-14 h-11 object-cover bg-[#fafafb]"
              />
            </a>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#17191c] truncate">
                Defect Proof Photo Uploaded
              </div>
              <a
                href={photoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[10.5px] font-semibold text-[#8a6521] hover:underline"
              >
                View Full Image
              </a>
            </div>
          </div>
          <button
            type="button"
            onClick={onPhotoRemoved}
            className="h-7 px-2.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 transition active:scale-95"
          >
            <X className="w-3 h-3" />
            <span>Remove</span>
          </button>
        </div>
      )}
    </div>
  );
};

export const defectPhotoMapToItems = (
  record?: Record<string, { reason?: string; photoUrl?: string }>,
  options?: { statusLabel?: string; labelMap?: Record<string, string> }
): DefectEvidenceItem[] => {
  if (!record) return [];
  return Object.keys(record).reduce<DefectEvidenceItem[]>((acc, key) => {
    const entry = record[key];
    if (entry && entry.photoUrl) {
      acc.push({
        key,
        label: options?.labelMap?.[key] || key,
        statusLabel: options?.statusLabel,
        reason: entry.reason,
        photoUrl: entry.photoUrl
      });
    }
    return acc;
  }, []);
};

interface DefectEvidenceGalleryProps {
  title?: string;
  items: DefectEvidenceItem[];
}

export const DefectEvidenceGallery: React.FC<DefectEvidenceGalleryProps> = ({
  title = 'Defect Proof Photos',
  items
}) => {
  const validItems = items.filter(it => Boolean(it.photoUrl));
  if (validItems.length === 0) return null;

  return (
    <div className="p-3.5 rounded-[16px] bg-rose-50/40 border border-rose-200 space-y-2.5 text-xs">
      <span className="text-[11px] font-bold text-rose-800 uppercase tracking-wider block">
        {title}
      </span>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {validItems.map(item => (
          <div key={item.key} className="rounded-[12px] border border-rose-200 overflow-hidden bg-white">
            <div className="px-2.5 py-1.5 border-b border-rose-100 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#17191c] truncate">
                {item.label}
              </span>
              {item.statusLabel && (
                <span className="text-[10px] font-bold text-rose-700 shrink-0">
                  {item.statusLabel}
                </span>
              )}
            </div>
            <a href={item.photoUrl} target="_blank" rel="noopener noreferrer" className="block">
              <img
                src={item.photoUrl}
                alt={`${item.label} defect proof`}
                className="w-full max-h-44 object-contain bg-white"
              />
            </a>
            {item.reason && (
              <div className="px-2.5 py-1.5 text-[11px] text-[#777b86] border-t border-[#f2f2f3]">
                {item.reason}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
