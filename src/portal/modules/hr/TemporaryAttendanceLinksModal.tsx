import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  MapPin,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { Employee, TemporaryAttendanceLink } from '../../types/hrAttendanceTypes';
import { PaintkingDateTimePicker } from '../../components/PaintkingDateTimePicker';

interface TemporaryAttendanceLinksModalProps {
  isOpen: boolean;
  onClose: () => void;
  links: TemporaryAttendanceLink[];
  onSaveLinks: (nextLinks: TemporaryAttendanceLink[]) => void;
  activePlant: string;
  createdBy: string;
  employees?: Employee[];
}

const PLANT_SCOPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'ALL', label: 'All Plants (Any Staff)' },
  { value: 'Mumbai', label: 'Mumbai HQ' },
  { value: 'Haridwar', label: 'Haridwar Unit' },
  { value: 'Vasai', label: 'Vasai Unit' },
  { value: 'Vapi', label: 'Vapi Unit' },
];

function plantScopeMatches(empPlant: string | undefined, targetPlant: string): boolean {
  const tp = (targetPlant || '').trim().toLowerCase();
  if (!tp || tp === 'all') return true;
  const ep = (empPlant || '').trim().toLowerCase();
  if (!ep || ep === 'all') return true;
  return ep === tp || ep.includes(tp) || tp.includes(ep);
}

interface DurationPreset {
  id: string;
  label: string;
  minutes: number;
}

const DURATION_PRESETS: DurationPreset[] = [
  { id: '5m', label: '5 Mins', minutes: 5 },
  { id: '15m', label: '15 Mins', minutes: 15 },
  { id: '30m', label: '30 Mins', minutes: 30 },
  { id: '1h', label: '1 Hour', minutes: 60 },
  { id: '4h', label: '4 Hours', minutes: 240 },
  { id: '1d', label: '1 Day (24h)', minutes: 1440 },
];

function generateUrlSafeToken(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `PKL-${hex.slice(0, 12).toUpperCase()}`;
}

function formatCustomDateTimeToDate(dateStr: string, timeStr: string): Date | null {
  if (!dateStr) return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => isNaN(n))) return null;
  const [y, m, d] = parts;

  let hh = 23;
  let mm = 59;
  const amPmMatch = (timeStr || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (amPmMatch) {
    let h = parseInt(amPmMatch[1], 10);
    mm = parseInt(amPmMatch[2], 10);
    const period = amPmMatch[3].toUpperCase();
    if (period === 'PM' && h < 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    hh = h;
  } else {
    const milMatch = (timeStr || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (milMatch) {
      hh = parseInt(milMatch[1], 10);
      mm = parseInt(milMatch[2], 10);
    }
  }

  const target = new Date(y, (m || 1) - 1, d || 1, hh, mm, 59, 0);
  return isNaN(target.getTime()) ? null : target;
}

function formatRemainingTime(expiresAtIso: string, nowMs: number): string {
  const diff = new Date(expiresAtIso).getTime() - nowMs;
  if (!Number.isFinite(diff) || diff <= 0) return 'Expired';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${mins}m left`;
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, '0')}s left`;
  return `${secs}s left`;
}

export function buildTemporaryAttendanceUrl(token: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/?attendance=1&token=${encodeURIComponent(token)}`;
}

export const TemporaryAttendanceLinksModal: React.FC<TemporaryAttendanceLinksModalProps> = ({
  isOpen,
  onClose,
  links,
  onSaveLinks,
  activePlant,
  createdBy,
  employees = [],
}) => {
  const [selectedPreset, setSelectedPreset] = useState<string>('1d');
  const [selectedPlant, setSelectedPlant] = useState<string>(() => activePlant || 'ALL');
  const [label, setLabel] = useState<string>('Late Shift Camera Punch');
  const [requireGps, setRequireGps] = useState<boolean>(true);
  const [customDate, setCustomDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [customTime, setCustomTime] = useState<string>('11:30 PM');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [latestCreatedUrl, setLatestCreatedUrl] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!isOpen) return;
    setSelectedPlant(activePlant || 'ALL');
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, activePlant]);

  if (!isOpen || typeof document === 'undefined') return null;

  const enrolledMatchCount = employees.filter(
    (e) =>
      e.faceEnrolled &&
      Array.isArray(e.faceDescriptors) &&
      e.faceDescriptors.length > 0 &&
      e.status !== 'INACTIVE' &&
      plantScopeMatches(e.plant, selectedPlant)
  ).length;

  const copyText = async (url: string, itemId: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(itemId);
      window.setTimeout(() => setCopiedId((prev) => (prev === itemId ? null : prev)), 2500);
    } catch {
      window.prompt('Copy Camera Attendance Link:', url);
    }
  };

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const createdAt = new Date();
    let expiresAt: Date;
    let durationLabel = '1 Day (24h)';

    if (selectedPreset === 'custom') {
      const parsed = formatCustomDateTimeToDate(customDate, customTime);
      if (!parsed) {
        setErrorMsg('Please choose a valid expiry date and time.');
        return;
      }
      if (parsed.getTime() <= createdAt.getTime() + 30000) {
        setErrorMsg('Expiry time must be in the future.');
        return;
      }
      expiresAt = parsed;
      durationLabel = 'Custom Expiry';
    } else {
      const preset = DURATION_PRESETS.find((p) => p.id === selectedPreset) || DURATION_PRESETS[5];
      expiresAt = new Date(createdAt.getTime() + preset.minutes * 60 * 1000);
      durationLabel = preset.label;
    }

    const token = generateUrlSafeToken();
    const newLink: TemporaryAttendanceLink = {
      id: `ALNK-${createdAt.getTime()}`,
      token,
      label: label.trim() || 'Late Work Attendance Camera',
      plant: selectedPlant || 'ALL',
      createdBy: createdBy || 'HR Admin',
      createdAt: createdAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      durationLabel,
      requireHeadOfficeGps: requireGps,
      revoked: false,
      punchCount: 0,
    };

    const prunedOld = links.slice(0, 29);
    const nextLinks = [newLink, ...prunedOld];
    onSaveLinks(nextLinks);

    const shareUrl = buildTemporaryAttendanceUrl(token);
    setLatestCreatedUrl(shareUrl);
    void copyText(shareUrl, newLink.id);
  };

  const handleRevoke = (id: string) => {
    const nextLinks = links.map((l) => (l.id === id ? { ...l, revoked: true } : l));
    onSaveLinks(nextLinks);
  };

  const handleDelete = (id: string) => {
    const nextLinks = links.filter((l) => l.id !== id);
    onSaveLinks(nextLinks);
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-[24px] max-w-2xl w-full shadow-2xl border border-[#ececec] flex flex-col max-h-[92dvh] overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-4 sm:px-6 pt-4 pb-3.5 border-b border-[#ececec] flex items-start justify-between gap-3">
          <div>
            <span className="px-2.5 py-0.5 rounded-full bg-[#faf3e0] text-[#8a6521] border border-[#f4e5be] text-[10px] font-mono font-bold uppercase tracking-wider">
              Camera-Only Attendance Link
            </span>
            <h3 className="text-lg sm:text-xl font-serif text-[#17191c] mt-1">
              Late-Work Expiring Face Camera Link
            </h3>
            <p className="text-xs text-[#777b86]">
              Share a temporary link with late-working staff — opens camera directly on phone with auto-expiry.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] flex items-center justify-center cursor-pointer shrink-0"
            title="Close"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-[14px] bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <ShieldAlert size={16} className="shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleGenerate} className="p-4 rounded-[20px] bg-[#fafafb] border border-[#ececec] space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#17191c] block">
                  Shift / Purpose Label
                </label>
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g. Late Overtime Shift"
                  className="w-full h-10 px-3 rounded-[14px] border border-[#dcdfe4] bg-white text-xs font-semibold text-[#17191c] focus:border-[#c09748] focus:outline-none"
                />
              </div>

              <div className="space-y-1 flex flex-col justify-end">
                <label className="flex items-center gap-2 h-10 px-3 rounded-[14px] border border-[#dcdfe4] bg-white cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={requireGps}
                    onChange={(e) => setRequireGps(e.target.checked)}
                    className="rounded border-[#dcdfe4] text-[#c09748] focus:ring-[#c09748]"
                  />
                  <MapPin size={14} className="text-[#c09748] shrink-0" />
                  <span className="font-semibold text-[#17191c] truncate">Enforce 20m Head Office GPS</span>
                </label>
              </div>
            </div>

            {/* Quick Validity Presets */}
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-[#17191c] block">
                Link Expiry Validity *
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {DURATION_PRESETS.map((p) => {
                  const active = selectedPreset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedPreset(p.id);
                        setErrorMsg(null);
                      }}
                      className={`h-9 px-2.5 rounded-full text-xs font-semibold transition cursor-pointer border ${
                        active
                          ? 'bg-[#faf3e0] text-[#8a6521] border-[#c09748] shadow-2xs'
                          : 'bg-white text-[#777b86] border-[#dcdfe4] hover:text-[#17191c]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPreset('custom');
                    setErrorMsg(null);
                  }}
                  className={`h-9 px-2.5 rounded-full text-xs font-semibold transition cursor-pointer border col-span-3 sm:col-span-2 ${
                    selectedPreset === 'custom'
                      ? 'bg-[#faf3e0] text-[#8a6521] border-[#c09748] shadow-2xs'
                      : 'bg-white text-[#777b86] border-[#dcdfe4] hover:text-[#17191c]'
                  }`}
                >
                  Custom Date & Time
                </button>
              </div>
            </div>

            {selectedPreset === 'custom' && (
              <div className="pt-1">
                <PaintkingDateTimePicker
                  dateValue={customDate}
                  timeValue={customTime}
                  onChange={(d, t) => {
                    setCustomDate(d);
                    setCustomTime(t);
                    setErrorMsg(null);
                  }}
                  label="Custom Expiry Date & Time"
                  placeholder="Select expiry date & time"
                />
              </div>
            )}

            {/* Location / Plant Face Match Selector */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] font-semibold text-[#17191c]">
                  Match Employees From Location *
                </label>
                {employees.length > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                      enrolledMatchCount > 0
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                  >
                    {enrolledMatchCount} Enrolled Face{enrolledMatchCount === 1 ? '' : 's'}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PLANT_SCOPE_OPTIONS.map((loc) => {
                  const active = selectedPlant.toLowerCase() === loc.value.toLowerCase();
                  return (
                    <button
                      key={loc.value}
                      type="button"
                      onClick={() => {
                        setSelectedPlant(loc.value);
                        setErrorMsg(null);
                      }}
                      className={`h-8 px-3 rounded-full text-xs font-semibold transition cursor-pointer border ${
                        active
                          ? 'bg-[#faf3e0] text-[#8a6521] border-[#c09748] shadow-2xs'
                          : 'bg-white text-[#777b86] border-[#dcdfe4] hover:text-[#17191c]'
                      }`}
                    >
                      {loc.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-[#777b86]">
                Selected Location:{' '}
                <strong className="text-[#17191c]">
                  {PLANT_SCOPE_OPTIONS.find((o) => o.value.toLowerCase() === selectedPlant.toLowerCase())?.label ||
                    selectedPlant}
                </strong>
              </span>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-full bg-[#faf3e0] hover:bg-[#f4e5be] text-[#8a6521] border border-[#f4e5be] text-xs font-bold shadow-2xs transition cursor-pointer flex items-center gap-1.5 active:scale-95"
              >
                <Camera size={14} className="text-[#c09748]" />
                <span>Generate & Copy Camera Link</span>
              </button>
            </div>
          </form>

          {latestCreatedUrl && (
            <div className="p-3.5 rounded-[18px] bg-[#faf3e0]/80 border border-[#f4e5be] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#8a6521] flex items-center gap-1.5">
                  <Check size={14} className="text-emerald-600" />
                  <span>Ready to Share on WhatsApp / SMS</span>
                </span>
                <a
                  href={latestCreatedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-bold text-[#8a6521] hover:underline flex items-center gap-1"
                >
                  <span>Test Camera</span>
                  <ExternalLink size={12} />
                </a>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={latestCreatedUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 h-9 px-3 rounded-[12px] bg-white border border-[#f4e5be] font-mono text-[11px] text-[#17191c]"
                />
                <button
                  type="button"
                  onClick={() => void copyText(latestCreatedUrl, 'latest')}
                  className="h-9 px-3.5 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-xs font-semibold cursor-pointer flex items-center gap-1.5 shrink-0"
                >
                  {copiedId === 'latest' ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                  <span>{copiedId === 'latest' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Active & Recent Links List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#777b86]">
                Generated Links ({links.length})
              </h4>
            </div>

            {links.length === 0 ? (
              <div className="p-6 text-center rounded-[18px] bg-[#fafafb] border border-[#ececec] text-xs text-[#777b86]">
                No temporary attendance links created yet. Choose a duration above to generate one.
              </div>
            ) : (
              <div className="space-y-2">
                {links.map((item) => {
                  const expMs = new Date(item.expiresAt).getTime();
                  const isExpired = !Number.isFinite(expMs) || nowMs >= expMs;
                  const isActive = !item.revoked && !isExpired;
                  const shareUrl = buildTemporaryAttendanceUrl(item.token);
                  const expLabel = new Date(item.expiresAt).toLocaleString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true,
                  });

                  return (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-[18px] bg-[#fafafb] border border-[#ececec] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-[#17191c] truncate">{item.label}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                              isActive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : item.revoked
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-[#f2f2f3] text-[#777b86] border-[#dcdfe4]'
                            }`}
                          >
                            {isActive
                              ? formatRemainingTime(item.expiresAt, nowMs)
                              : item.revoked
                                ? 'Revoked'
                                : 'Expired'}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-white border border-[#ececec] text-[10px] font-mono text-[#777b86]">
                            {item.punchCount || 0} Punch
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#777b86]">
                          <span className="flex items-center gap-1">
                            <Clock size={11} className="text-[#c09748]" />
                            <span>Expires: {expLabel}</span>
                          </span>
                          <span>{item.plant === 'ALL' ? 'All Units' : `${item.plant} Unit`}</span>
                          <span>{item.requireHeadOfficeGps ? '20m HQ GPS' : 'Any Location'}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isActive && (
                          <button
                            type="button"
                            onClick={() => void copyText(shareUrl, item.id)}
                            className="h-8 px-3 rounded-full bg-[#f2f2f3] hover:bg-[#e5e7eb] text-[#17191c] border border-[#dcdfe4] text-[11px] font-semibold cursor-pointer flex items-center gap-1"
                          >
                            {copiedId === item.id ? (
                              <Check size={12} className="text-emerald-600" />
                            ) : (
                              <Link2 size={12} className="text-[#c09748]" />
                            )}
                            <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                          </button>
                        )}
                        {isActive && (
                          <button
                            type="button"
                            onClick={() => handleRevoke(item.id)}
                            className="h-8 px-3 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-semibold cursor-pointer"
                          >
                            Stop
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="h-8 w-8 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 flex items-center justify-center cursor-pointer"
                          title="Delete Link"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
