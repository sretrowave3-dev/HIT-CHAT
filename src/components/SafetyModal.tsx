'use client';

import React, { useState } from 'react';
import { ShieldAlert, Ban, X } from 'lucide-react';
import { REPORT_REASONS } from '@/lib/constants';

interface SafetyModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetType: 'user' | 'group' | 'message';
  targetId: string;
  targetLabel: string;
  blockableUserId?: string;
  onBlocked?: () => void;
}

export const SafetyModal: React.FC<SafetyModalProps> = ({
  isOpen,
  onClose,
  targetType,
  targetId,
  targetLabel,
  blockableUserId,
  onBlocked,
}) => {
  const [reason, setReason] = useState<string>(REPORT_REASONS[0].id);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  if (!isOpen) return null;

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch('/api/safety/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetType, targetId, reason, details }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data.error ?? 'Could not submit report.');
      } else {
        setStatus('Report sent confidentially. Thank you for keeping Meetiour safe.');
        setDetails('');
      }
    } catch {
      setStatus('Network error while reporting.');
    } finally {
      setBusy(false);
    }
  };

  const handleBlock = async () => {
    if (!blockableUserId) return;
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch('/api/safety/block', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUserId: blockableUserId }),
      });
      if (res.ok) {
        onBlocked?.();
        onClose();
      } else {
        const data = await res.json();
        setStatus(data.error ?? 'Could not block user.');
      }
    } catch {
      setStatus('Network error while blocking.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-poster-ink/75 p-4">
      <div className="w-full max-w-md paper-surface border-2 border-poster-ink shadow-hard-xl rounded-[24px_8px_24px_8px] p-5 relative">
        <button
          type="button"
          onClick={onClose}
          className="poster-btn absolute top-3.5 right-3.5 p-1.5 bg-white hover:bg-poster-red hover:text-white rounded-[8px_2px_8px_2px]"
          aria-label="Close safety dialog"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 border-b-2 border-poster-ink pb-3 mb-4 pr-8">
          <ShieldAlert className="w-5 h-5 text-poster-deepred" />
          <div>
            <p className="font-mono text-[10px] font-bold uppercase text-poster-deepred">
              Safety Center
            </p>
            <h3 className="font-bungee text-base truncate">{targetLabel}</h3>
          </div>
        </div>

        <form onSubmit={submitReport} className="space-y-3">
          <div>
            <label className="block font-mono text-[11px] font-bold uppercase mb-1">
              Report Reason
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="poster-input w-full px-3 py-2 rounded-[10px_3px_10px_3px] text-sm"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-mono text-[11px] font-bold uppercase mb-1">
              Extra Context (Optional)
            </label>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder="What happened?"
              className="poster-input w-full px-3 py-2 rounded-[10px_3px_10px_3px] text-sm resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="poster-btn w-full py-2.5 bg-poster-mustard text-poster-ink font-bungee text-xs rounded-[12px_4px_12px_4px]"
          >
            {busy ? 'SUBMITTING...' : 'SUBMIT REPORT'}
          </button>
        </form>

        {blockableUserId && (
          <div className="mt-4 pt-3 border-t-2 border-poster-ink">
            <button
              type="button"
              onClick={handleBlock}
              disabled={busy}
              className="poster-btn w-full py-2.5 bg-poster-red text-white font-bungee text-xs rounded-[12px_4px_12px_4px] flex items-center justify-center gap-2"
            >
              <Ban className="w-4 h-4" />
              BLOCK THIS STRANGER
            </button>
          </div>
        )}

        {status && (
          <p className="mt-3 font-mono text-xs bg-poster-ink text-poster-yellow px-3 py-2 rounded-[8px_2px_8px_2px]">
            {status}
          </p>
        )}
      </div>
    </div>
  );
};
