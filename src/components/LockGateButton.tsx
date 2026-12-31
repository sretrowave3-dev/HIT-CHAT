'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock } from 'lucide-react';

export const LockGateButton: React.FC = () => {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const handleLock = async () => {
    setBusy(true);
    try {
      await fetch('/api/gate/lock', { method: 'POST' });
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleLock}
      disabled={busy}
      className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-poster-ink/65 hover:text-poster-deepred"
    >
      <Lock className="w-3 h-3" />
      {busy ? 'Locking...' : 'Re-lock construction gate'}
    </button>
  );
};
