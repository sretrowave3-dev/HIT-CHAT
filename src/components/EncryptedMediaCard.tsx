'use client';

import React, { useState } from 'react';
import { Download, Eye, Lock, Trash2, ShieldCheck } from 'lucide-react';
import {
  decryptMediaBytes,
  EncryptedMediaEnvelope,
  formatBytes,
} from '@/lib/crypto/media-e2ee';

interface EncryptedMediaCardProps {
  envelope: EncryptedMediaEnvelope;
  isMine: boolean;
}

export const EncryptedMediaCard: React.FC<EncryptedMediaCardProps> = ({ envelope, isMine }) => {
  const [busy, setBusy] = useState(false);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shredded, setShredded] = useState(false);

  const decryptAndOpen = async (autoDownload: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/media/${encodeURIComponent(envelope.id)}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Could not fetch encrypted file.');
      }
      const ciphertext = await res.arrayBuffer();
      const plainBytes = await decryptMediaBytes({
        ciphertext,
        iv: envelope.iv,
        key: envelope.key,
        expectedSha256: envelope.sha256,
      });

      const blob = new Blob([plainBytes], {
        type: envelope.mimeType || 'application/octet-stream',
      });
      const url = URL.createObjectURL(blob);
      setObjectUrl(url);

      if (autoDownload) {
        const a = document.createElement('a');
        a.href = url;
        a.download = envelope.name || 'meetiour-file';
        a.click();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Decryption failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleShred = async () => {
    if (!confirm('Permanently delete this encrypted file from the server?')) return;
    const res = await fetch(`/api/media/${encodeURIComponent(envelope.id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setObjectUrl(null);
      setShredded(true);
    }
  };

  if (shredded) {
    return (
      <div className="font-mono text-[11px] italic text-poster-ink/60">
        🗑 Encrypted media shredded.
      </div>
    );
  }

  const isImage = envelope.mimeType.startsWith('image/');
  const isAudio = envelope.mimeType.startsWith('audio/');
  const isVideo = envelope.mimeType.startsWith('video/');

  return (
    <div className={`space-y-2 min-w-[200px] ${isMine ? 'text-poster-ink' : ''}`}>
      <div className="flex items-start gap-2">
        <div className="bg-poster-ink text-poster-yellow p-1.5 rounded-[8px_2px_8px_2px] shrink-0">
          <Lock className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-bungee text-xs truncate">{envelope.name}</p>
          <p className="font-mono text-[10px] text-poster-ink/70 flex items-center gap-1 flex-wrap">
            <span>{formatBytes(envelope.sizeBytes)}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-0.5 text-poster-green font-bold">
              <ShieldCheck className="w-3 h-3" /> AES-256-GCM
            </span>
          </p>
        </div>
      </div>

      {objectUrl && (
        <div className="border-2 border-poster-ink rounded-[10px_3px_10px_3px] overflow-hidden bg-poster-cream">
          {isImage && (
            <img
              src={objectUrl}
              alt={envelope.name}
              className="max-h-60 w-full object-contain block"
            />
          )}
          {isAudio && <audio src={objectUrl} controls className="w-full p-1" />}
          {isVideo && <video src={objectUrl} controls className="max-h-60 w-full block" />}
          {!isImage && !isAudio && !isVideo && (
            <div className="p-2 text-[11px] font-mono">
              Decrypted & verified (SHA-256: {envelope.sha256.slice(0, 10)}…).
            </div>
          )}
        </div>
      )}

      <div className="flex items-center gap-1.5 flex-wrap">
        {!objectUrl && (
          <button
            type="button"
            disabled={busy}
            onClick={() => decryptAndOpen(false)}
            className="poster-btn px-2.5 py-1 bg-poster-cobalt text-white font-mono text-[10px] font-bold rounded-[8px_2px_8px_2px] inline-flex items-center gap-1"
          >
            <Eye className="w-3 h-3" />
            {busy ? 'DECRYPTING...' : 'DECRYPT & VIEW'}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => decryptAndOpen(true)}
          className="poster-btn px-2.5 py-1 bg-white text-poster-ink font-mono text-[10px] font-bold rounded-[8px_2px_8px_2px] inline-flex items-center gap-1"
        >
          <Download className="w-3 h-3" /> SAVE
        </button>
        <button
          type="button"
          onClick={handleShred}
          className="poster-btn p-1 bg-poster-red text-white rounded-[8px_2px_8px_2px]"
          title="Shred encrypted file"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>

      {error && (
        <p className="font-mono text-[10px] bg-poster-red text-white px-2 py-1 rounded-sm">
          {error}
        </p>
      )}
    </div>
  );
};
