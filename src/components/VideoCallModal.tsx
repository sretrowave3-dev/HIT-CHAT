'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Cpu,
  Mic,
  MicOff,
  PhoneOff,
  Video,
  VideoOff,
  Wifi,
  Zap,
} from 'lucide-react';
import {
  ActivitySample,
  BrowserActivityGate,
  DEFAULT_GATE_CONFIG,
  POTATO_GATE_CONFIG,
  shouldTransmitFullVideo,
} from '@/lib/video/activity-gate';

interface VideoCallModalProps {
  isOpen: boolean;
  onClose: () => void;
  threadId: string;
  peerUserId: string;
  peerName: string;
  myUserId?: string;
  role?: 'caller' | 'callee';
  initialOffer?: RTCSessionDescriptionInit | null;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export const VideoCallModal: React.FC<VideoCallModalProps> = ({
  isOpen,
  onClose,
  threadId,
  peerUserId,
  peerName,
  myUserId,
  role = 'caller',
  initialOffer = null,
}) => {
  const [status, setStatus] = useState<'idle' | 'ringing' | 'connecting' | 'connected' | 'error'>(
    'idle'
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [gateEnabled, setGateEnabled] = useState(true);
  const [potatoMode, setPotatoMode] = useState(false);

  // Activity telemetry
  const [localSample, setLocalSample] = useState<ActivitySample>({
    videoActive: false,
    audioActive: false,
    motionDelta: 0,
    audioRms: 0,
    computeMs: 0,
  });
  const [remoteActive, setRemoteActive] = useState(false);
  const [transmittingFull, setTransmittingFull] = useState(true);
  const [savedPct, setSavedPct] = useState(0);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const gateRef = useRef<BrowserActivityGate | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const answeredOfferRef = useRef(false);
  const lastBothActiveRef = useRef<number>(Date.now());
  const ticksRef = useRef({ total: 0, gated: 0 });
  const lastActivitySentRef = useRef<number>(0);

  const sendSignal = useCallback(
    async (type: 'offer' | 'answer' | 'ice' | 'activity' | 'hangup' | 'ring', payload: unknown) => {
      // Send instantly over WebSocket when available (laptop mode)
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'rtc:signal',
            toUserId: peerUserId,
            threadId,
            signalType: type,
            payload,
          })
        );
      }
      // Always persist critical handshake signals via durable Postgres route (reliable on Vercel serverless)
      if (type !== 'activity' || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        await fetch('/api/rtc/signal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ threadId, toUserId: peerUserId, type, payload }),
        }).catch(() => {});
      }
    },
    [peerUserId, threadId]
  );

  const flushPendingIce = useCallback(async (pc: RTCPeerConnection) => {
    if (!pc.remoteDescription) return;
    const queued = pendingIceRef.current.splice(0);
    for (const candidate of queued) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
    }
  }, []);

  const applyVideoGateBitrate = useCallback(
    async (sendFull: boolean) => {
      const pc = pcRef.current;
      if (!pc) return;
      const videoSender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
      if (!videoSender) return;
      try {
        const params = videoSender.getParameters();
        if (!params.encodings || params.encodings.length === 0) {
          params.encodings = [{}];
        }
        if (sendFull) {
          params.encodings[0].active = true;
          params.encodings[0].maxBitrate = potatoMode ? 180_000 : 650_000;
          params.encodings[0].maxFramerate = potatoMode ? 10 : 24;
        } else {
          params.encodings[0].active = true;
          params.encodings[0].maxBitrate = 25_000;
          params.encodings[0].maxFramerate = 1;
        }
        await videoSender.setParameters(params);
      } catch {
        // Some browsers restrict setParameters before negotiation finishes
      }
    },
    [potatoMode]
  );

  const cleanup = useCallback(() => {
    gateRef.current?.stop();
    gateRef.current = null;
    pendingIceRef.current = [];
    answeredOfferRef.current = false;

    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  const acceptOffer = useCallback(
    async (pc: RTCPeerConnection, offerInit: RTCSessionDescriptionInit) => {
      if (answeredOfferRef.current) return;
      answeredOfferRef.current = true;
      await pc.setRemoteDescription(new RTCSessionDescription(offerInit));
      await flushPendingIce(pc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await sendSignal('answer', { type: answer.type, sdp: answer.sdp });
      setStatus('connecting');
    },
    [flushPendingIce, sendSignal]
  );

  const handleIncomingSignal = useCallback(
    async (signalType: string, payload: unknown) => {
      const pc = pcRef.current;
      if (signalType === 'activity') {
        const p = payload as { videoActive?: boolean; audioActive?: boolean };
        setRemoteActive(Boolean(p?.videoActive || p?.audioActive));
        return;
      }
      if (signalType === 'hangup') {
        cleanup();
        onClose();
        return;
      }
      if (!pc) return;

      if (signalType === 'offer' && payload && role === 'callee') {
        await acceptOffer(pc, payload as RTCSessionDescriptionInit);
      } else if (signalType === 'answer' && payload && role === 'caller') {
        if (!pc.currentRemoteDescription) {
          await pc.setRemoteDescription(
            new RTCSessionDescription(payload as RTCSessionDescriptionInit)
          );
          await flushPendingIce(pc);
          setStatus('connecting');
        }
      } else if (signalType === 'ice' && payload) {
        const ice = payload as RTCIceCandidateInit;
        if (pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(ice)).catch(() => {});
        } else {
          pendingIceRef.current.push(ice);
        }
      }
    },
    [acceptOffer, cleanup, flushPendingIce, onClose, role]
  );

  // Boot call session once per modal open (no teardown when toggling potatoMode)
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    ticksRef.current = { total: 0, gated: 0 };
    answeredOfferRef.current = false;
    pendingIceRef.current = [];

    async function boot() {
      setStatus(role === 'caller' ? 'ringing' : 'connecting');
      setErrorMsg(null);

      // Connect local laptop WebSocket if available (gracefully skipped on Vercel serverless)
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(
          `${proto}//${window.location.host}/ws/realtime${myUserId ? `?userId=${encodeURIComponent(myUserId)}` : ''}`
        );
        ws.onmessage = (evt) => {
          try {
            const msg = JSON.parse(evt.data);
            if (msg.type === 'rtc:signal' && msg.threadId === threadId) {
              handleIncomingSignal(msg.signalType, msg.payload);
            }
          } catch {
            // Ignore malformed frame
          }
        };
        wsRef.current = ws;
      } catch {
        // Durable HTTP polling runs below regardless
      }

      try {
        const constraints: MediaStreamConstraints = {
          audio: { echoCancellation: true, noiseSuppression: true },
          video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 20, max: 24 } },
        };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }

        const pc = new RTCPeerConnection(RTC_CONFIG);
        pcRef.current = pc;

        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        pc.ontrack = (evt) => {
          if (remoteVideoRef.current && evt.streams[0]) {
            remoteVideoRef.current.srcObject = evt.streams[0];
          }
          setStatus('connected');
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') {
            setStatus('connected');
          }
        };

        pc.onicecandidate = (evt) => {
          if (evt.candidate) {
            sendSignal('ice', evt.candidate.toJSON());
          }
        };

        // Start ultra-lightweight motion + voice activity detector
        const gate = new BrowserActivityGate(DEFAULT_GATE_CONFIG);
        gateRef.current = gate;
        if (localVideoRef.current) {
          gate.start(localVideoRef.current, stream, (sample) => {
            setLocalSample(sample);
            const now = Date.now();
            // Throttle activity signal writes to max 1 per 900ms over HTTP (instant over WS)
            if (now - lastActivitySentRef.current > 900) {
              lastActivitySentRef.current = now;
              sendSignal('activity', {
                videoActive: sample.videoActive,
                audioActive: sample.audioActive,
              });
            }
          });
        }

        if (role === 'caller') {
          // Notify callee immediately with an explicit ring + SDP offer
          await sendSignal('ring', { startedAt: Date.now() });
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          await sendSignal('offer', { type: offer.type, sdp: offer.sdp });
        } else if (initialOffer) {
          await acceptOffer(pc, initialOffer);
        }
      } catch (err) {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Camera/microphone permission required for video calls.'
          );
        }
      }
    }

    boot();

    // Durable HTTP polling keeps signaling working reliably on Vercel serverless
    const pollTimer = setInterval(async () => {
      try {
        const res = await fetch(`/api/rtc/signal?threadId=${encodeURIComponent(threadId)}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        for (const sig of data.signals ?? []) {
          await handleIncomingSignal(sig.type, sig.payload);
        }
      } catch {
        // Ignore transient poll error
      }
    }, 1200);

    return () => {
      cancelled = true;
      clearInterval(pollTimer);
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, threadId, role]);

  // Adjust detector cadence dynamically when Potato PC Mode is toggled (no call drop!)
  useEffect(() => {
    gateRef.current?.updateConfig(potatoMode ? POTATO_GATE_CONFIG : DEFAULT_GATE_CONFIG);
  }, [potatoMode]);

  // Dual-end activity gate decision
  useEffect(() => {
    if (!isOpen) return;
    const now = Date.now();
    const localActive = localSample.videoActive || localSample.audioActive;
    if (localActive && remoteActive) {
      lastBothActiveRef.current = now;
    }

    const sendFull = shouldTransmitFullVideo({
      gateEnabled,
      localActive,
      remoteActive,
      lastBothActiveAt: lastBothActiveRef.current,
      now,
      holdMs: potatoMode ? POTATO_GATE_CONFIG.holdMs : DEFAULT_GATE_CONFIG.holdMs,
    });

    setTransmittingFull(sendFull);
    applyVideoGateBitrate(sendFull);

    ticksRef.current.total += 1;
    if (!sendFull) ticksRef.current.gated += 1;
    setSavedPct(
      ticksRef.current.total === 0
        ? 0
        : Math.round((ticksRef.current.gated / ticksRef.current.total) * 100)
    );
  }, [localSample, remoteActive, gateEnabled, potatoMode, isOpen, applyVideoGateBitrate]);

  if (!isOpen) return null;

  const toggleMic = () => {
    const next = !micOn;
    setMicOn(next);
    streamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
  };

  const toggleCam = () => {
    const next = !camOn;
    setCamOn(next);
    streamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
  };

  const hangUp = () => {
    sendSignal('hangup', {});
    cleanup();
    onClose();
  };

  const statusLabel =
    status === 'ringing'
      ? 'RINGING PEER...'
      : status === 'connecting'
      ? 'CONNECTING...'
      : status === 'connected'
      ? 'LIVE CONNECTED'
      : status.toUpperCase();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-poster-ink/85 p-3 sm:p-5">
      <div
        className={`w-full max-w-3xl paper-surface border-2 border-poster-ink rounded-[26px_8px_26px_8px] p-4 sm:p-5 space-y-3 ${
          potatoMode ? '' : 'shadow-hard-xl'
        }`}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-poster-ink pb-2.5">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase text-poster-deepred flex items-center gap-1">
              <Wifi className="w-3.5 h-3.5" /> P2P Video Call · {statusLabel}
            </p>
            <h3 className="font-bungee text-lg">{peerName}</h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setGateEnabled((v) => !v)}
              className={`poster-btn px-2.5 py-1.5 rounded-[8px_2px_8px_2px] font-mono text-[10px] font-bold flex items-center gap-1 ${
                gateEnabled ? 'bg-poster-green text-white' : 'bg-white'
              }`}
              title="Only transmit full video when both ends show movement or voice"
            >
              <Activity className="w-3.5 h-3.5" />
              {gateEnabled ? 'GATE ON' : 'GATE OFF'}
            </button>
            <button
              type="button"
              onClick={() => setPotatoMode((v) => !v)}
              className={`poster-btn px-2.5 py-1.5 rounded-[8px_2px_8px_2px] font-mono text-[10px] font-bold flex items-center gap-1 ${
                potatoMode ? 'bg-poster-yellow text-poster-ink' : 'bg-white'
              }`}
              title="Low bitrate + low-CPU sampling for older PCs"
            >
              <Cpu className="w-3.5 h-3.5" />
              {potatoMode ? 'POTATO ON' : 'POTATO MODE'}
            </button>
          </div>
        </div>

        {/* Video Grid */}
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="relative border-2 border-poster-ink rounded-[16px_4px_16px_4px] overflow-hidden bg-poster-ink aspect-video">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="w-full h-full object-cover"
            />
            {status !== 'connected' && (
              <div className="absolute inset-0 flex items-center justify-center bg-poster-ink/70 text-poster-yellow font-mono text-xs font-bold px-4 text-center">
                {status === 'ringing'
                  ? `Waiting for ${peerName} to answer...`
                  : `Connecting to ${peerName}...`}
              </div>
            )}
            <span className="absolute top-2 left-2 bg-poster-ink/80 text-poster-yellow font-mono text-[10px] font-bold px-2 py-0.5 rounded-sm border border-poster-yellow">
              {peerName} · {remoteActive ? 'ACTIVE' : 'IDLE'}
            </span>
          </div>

          <div className="relative border-2 border-poster-ink rounded-[16px_4px_16px_4px] overflow-hidden bg-poster-ink aspect-video">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover scale-x-[-1]"
            />
            <span className="absolute top-2 left-2 bg-poster-ink/80 text-white font-mono text-[10px] font-bold px-2 py-0.5 rounded-sm border border-white">
              YOU · {localSample.videoActive || localSample.audioActive ? 'ACTIVE' : 'IDLE'}
            </span>
          </div>
        </div>

        {/* Activity-Gate Telemetry Strip */}
        <div className="paper-card px-3 py-2 rounded-[12px_4px_12px_4px] flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] font-bold">
          <span className="flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 text-poster-deepred" />
            TX:{' '}
            <strong className={transmittingFull ? 'text-poster-green' : 'text-poster-cobalt'}>
              {transmittingFull ? 'FULL STREAM' : 'THROTTLED (25 kbps)'}
            </strong>
          </span>
          <span>Motion Δ: {localSample.motionDelta}</span>
          <span>Voice RMS: {localSample.audioRms}</span>
          <span>Gate CPU: {localSample.computeMs} ms</span>
          <span className="text-poster-green">Est. Saved: {savedPct}%</span>
        </div>

        {errorMsg && (
          <p className="font-mono text-xs bg-poster-red text-white px-3 py-2 border-2 border-poster-ink rounded-[10px_3px_10px_3px]">
            {errorMsg}
          </p>
        )}

        {/* Controls */}
        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={toggleMic}
            className={`poster-btn p-3 rounded-full ${
              micOn ? 'bg-white text-poster-ink' : 'bg-poster-red text-white'
            }`}
            aria-label="Toggle microphone"
          >
            {micOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={toggleCam}
            className={`poster-btn p-3 rounded-full ${
              camOn ? 'bg-white text-poster-ink' : 'bg-poster-red text-white'
            }`}
            aria-label="Toggle camera"
          >
            {camOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={hangUp}
            className="poster-btn px-6 py-3 bg-poster-red text-white font-bungee text-xs rounded-full flex items-center gap-2"
          >
            <PhoneOff className="w-4 h-4" />
            END CALL
          </button>
        </div>
      </div>
    </div>
  );
};
