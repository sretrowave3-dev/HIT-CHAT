'use client';

import React from 'react';
import { PhoneIncoming, PhoneOff, Video } from 'lucide-react';
import { PersonaAvatar } from './PosterMotifs';
import type { PersonaDTO } from './types';

export interface IncomingCallDTO {
  threadId: string;
  fromUserId: string;
  caller: PersonaDTO | null;
  offer: RTCSessionDescriptionInit | null;
  createdAt: number;
}

interface IncomingCallBannerProps {
  call: IncomingCallDTO | null;
  onAccept: (call: IncomingCallDTO) => void;
  onDecline: (call: IncomingCallDTO) => void;
}

export const IncomingCallBanner: React.FC<IncomingCallBannerProps> = ({
  call,
  onAccept,
  onDecline,
}) => {
  if (!call) return null;

  const callerName = call.caller?.displayName ?? 'Someone on Meetiour';
  const callerHandle = call.caller?.handle ?? 'stranger';

  return (
    <div
      role="alertdialog"
      aria-live="assertive"
      className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-50 bg-poster-yellow border-3 border-poster-ink shadow-hard-xl rounded-[22px_6px_22px_6px] p-4 space-y-3"
    >
      <div className="flex items-center gap-3">
        <div className="relative shrink-0">
          <PersonaAvatar
            motif={call.caller?.avatarMotif ?? 'sparkle'}
            color={call.caller?.avatarColor ?? '#2457E0'}
            size="md"
            online
          />
          <span className="absolute -top-1 -right-1 bg-poster-red text-white border border-poster-ink rounded-full p-1 animate-bounce">
            <PhoneIncoming className="w-3 h-3" />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-poster-deepred">
            Incoming Video Call
          </p>
          <p className="font-bungee text-base text-poster-ink truncate">{callerName}</p>
          <p className="font-mono text-[10px] text-poster-ink/75 truncate">@{callerHandle}</p>
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onAccept(call)}
          className="poster-btn flex-1 py-2.5 bg-poster-green text-white font-bungee text-xs rounded-[12px_4px_12px_4px] flex items-center justify-center gap-1.5"
        >
          <Video className="w-4 h-4" />
          ANSWER CALL
        </button>
        <button
          type="button"
          onClick={() => onDecline(call)}
          className="poster-btn px-4 py-2.5 bg-poster-red text-white font-bungee text-xs rounded-[12px_4px_12px_4px] flex items-center justify-center gap-1.5"
        >
          <PhoneOff className="w-4 h-4" />
          DECLINE
        </button>
      </div>
    </div>
  );
};
