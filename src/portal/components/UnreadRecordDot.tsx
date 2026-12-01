import React, { useCallback, useEffect, useState } from 'react';

interface ScopedUser {
  id?: string;
  role?: string;
}

/**
 * Persists per-user "opened / seen" record keys in localStorage so unread rows
 * render a subtle PaintKing Gold indicator dot until clicked/acted upon.
 */
export const useSeenRecords = (scopeKey: string, user?: ScopedUser | null) => {
  const storageKey = `pk_seen_${scopeKey}_v1_${user?.id || user?.role || 'default'}`;

  const readIds = useCallback((key: string): string[] => {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, []);

  const [seenIds, setSeenIds] = useState<string[]>(() => readIds(storageKey));

  useEffect(() => {
    setSeenIds(readIds(storageKey));
  }, [storageKey, readIds]);

  const markSeen = useCallback(
    (recordKey?: string) => {
      if (!recordKey) return;
      setSeenIds(prev => {
        if (prev.includes(recordKey)) return prev;
        const next = [...prev, recordKey];
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    },
    [storageKey]
  );

  const isUnread = useCallback(
    (recordKey?: string) => Boolean(recordKey) && !seenIds.includes(String(recordKey)),
    [seenIds]
  );

  return { isUnread, markSeen };
};

export interface UnreadRecordDotProps {
  show: boolean;
  title?: string;
}

export const UnreadRecordDot: React.FC<UnreadRecordDotProps> = ({
  show,
  title = 'Unread entry — click View Details to mark opened'
}) => {
  if (!show) return null;
  return (
    <span
      className="w-2 h-2 rounded-full bg-[#c09748] shrink-0 inline-block"
      title={title}
      aria-label="Unread entry"
    />
  );
};
