import React from 'react';
import { Camera, ImagePlus, Loader2, Trash2 } from 'lucide-react';

interface ProofPhotoUploadSlotProps {
  label: string;
  required?: boolean;
  optionalTag?: string;
  photoUrl: string;
  isUploading: boolean;
  uploadingText?: string;
  hintText?: string;
  previewAlt: string;
  previewHeightClass?: string;
  dashedAccent?: 'gold' | 'neutral';
  onFileSelected: (file: File) => void;
  onRemove: () => void;
}

/**
 * Reusable PK-OS proof photo upload card with side-by-side Gallery/Files picker
 * (opens native gallery/chooser on mobile & tablet) and direct Camera capture button.
 */
export const ProofPhotoUploadSlot: React.FC<ProofPhotoUploadSlotProps> = ({
  label,
  required = false,
  optionalTag,
  photoUrl,
  isUploading,
  uploadingText = 'Uploading to Cloudinary...',
  hintText = 'Choose from Gallery/Files or open Camera (max 2000px)',
  previewAlt,
  previewHeightClass = 'h-32',
  dashedAccent = 'gold',
  onFileSelected,
  onRemove
}) => {
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      onFileSelected(file);
    }
  };

  return (
    <div
      className={`rounded-[16px] border p-3 space-y-2.5 ${
        photoUrl
          ? 'bg-[#faf7ed]/50 border-[#f4e5be]'
          : dashedAccent === 'gold'
          ? 'bg-[#fafafb] border-dashed border-[#c09748]/60'
          : 'bg-[#fafafb] border-dashed border-[#dcdfe4]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[#17191c]">
          {label}{' '}
          {required && <span className="text-rose-600">*</span>}
          {!required && optionalTag && (
            <span className="text-[#777b86] font-normal">{optionalTag}</span>
          )}
        </span>

        {photoUrl && (
          <button
            type="button"
            onClick={onRemove}
            className="text-[10.5px] text-rose-600 hover:text-rose-800 font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Trash2 className="w-3 h-3" />
            <span>Remove</span>
          </button>
        )}
      </div>

      {photoUrl ? (
        <img
          src={photoUrl}
          alt={previewAlt}
          className={`w-full ${previewHeightClass} object-cover rounded-[12px] border border-[#ececec] bg-white`}
        />
      ) : isUploading ? (
        <div className="flex flex-col items-center justify-center min-h-[104px] rounded-[12px] bg-white border border-[#ececec] p-3 text-center gap-1.5">
          <Loader2 className="w-5 h-5 text-[#c09748] animate-spin" />
          <span className="text-[11px] font-semibold text-[#8a6521]">{uploadingText}</span>
        </div>
      ) : (
        <div className="rounded-[12px] bg-white border border-[#ececec] p-3 space-y-2.5 text-center">
          <p className="text-[10.5px] text-[#777b86] leading-snug lg:hidden">{hintText}</p>
          <p className="hidden lg:block text-[10.5px] text-[#777b86] leading-snug">
            Upload image file from computer (max 2000px crisp JPEG)
          </p>

          {/* Mobile & Tablet (<1024px): Side-by-side Gallery/File + Camera triggers */}
          <div className="grid grid-cols-2 gap-2 lg:hidden">
            {/* Gallery / File Picker (no capture attribute so mobile/tablet opens Gallery + chooser) */}
            <label className="px-2.5 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-2xs active:scale-95">
              <ImagePlus className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
              <span>Gallery / File</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {/* Direct Rear Camera Capture for Mobile & Tablet */}
            <label className="px-2.5 py-2 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-[11px] font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-2xs active:scale-95">
              <Camera className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
              <span>Camera</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          {/* Desktop (>=1024px): Single clean file upload button (no Camera option) */}
          <div className="hidden lg:flex justify-center">
            <label className="w-full px-3.5 py-2 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-2xs active:scale-95">
              <ImagePlus className="w-3.5 h-3.5 text-[#c09748] shrink-0" />
              <span>Choose Image File</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
