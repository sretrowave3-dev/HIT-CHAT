'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, KeyRound, Lock, Unlock } from 'lucide-react';

export const UnderConstructionGate: React.FC = () => {
  const router = useRouter();
  const [showKeyForm, setShowKeyForm] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/gate/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Wrong password.');
        setBusy(false);
        return;
      }
      router.refresh();
    } catch {
      setError('Network hiccup. Try again.');
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col">
      {/* Hazard Tape Poster Marquee */}
      <div className="bg-poster-yellow text-poster-ink border-b-2 border-poster-ink py-2 marquee-container">
        <div className="marquee-content font-bungee text-xs tracking-widest uppercase">
          {Array.from({ length: 10 }).map((_, i) => (
            <span key={i} className="mx-5 inline-flex items-center gap-3">
              <span className="inline-block w-3 h-3 bg-poster-ink rotate-45" aria-hidden="true" />
              UNDER CONSTRUCTION · HARD HATS OPTIONAL · EMOTIONAL SCAFFOLDING IN PROGRESS
            </span>
          ))}
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-4 py-8">
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
          className="w-full max-w-xl paper-surface border-2 border-poster-ink shadow-hard-xl rounded-[28px_8px_28px_8px] p-5 sm:p-8 relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-32 h-32 poster-halftone-pattern" />

          <div className="flex items-center justify-between gap-3 mb-4 relative z-10">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase text-poster-deepred hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Preview
            </Link>
            <span className="bg-poster-ink text-poster-yellow font-mono text-[10px] font-bold px-2.5 py-1 border border-poster-ink rounded-[8px_2px_8px_2px] uppercase tracking-wider">
              Doors Bolted
            </span>
          </div>

          {/* Animated Risograph Cartoon Construction Scene */}
          <div className="relative bg-poster-cream border-2 border-poster-ink shadow-hard rounded-[22px_6px_22px_6px] p-3 mb-5 overflow-hidden">
            <svg
              viewBox="0 0 460 215"
              className="w-full h-auto block"
              role="img"
              aria-label="Cartoon construction crew rigging up Meetiour"
            >
              {/* Subtle poster sky stripes */}
              <rect x="0" y="0" width="460" height="215" fill="#FFFDF8" />
              <circle cx="84" cy="48" r="24" fill="#F7D63C" stroke="#2A0A08" strokeWidth="2.5" />
              <circle cx="84" cy="48" r="17" fill="#F2A33A" />

              {/* Spinning Gear */}
              <motion.g
                style={{ originX: '378px', originY: '62px' }}
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 10, ease: 'linear' }}
              >
                <circle cx="378" cy="62" r="22" fill="#F2A33A" stroke="#2A0A08" strokeWidth="2.5" />
                {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
                  <rect
                    key={angle}
                    x="373"
                    y="33"
                    width="10"
                    height="12"
                    rx="2"
                    fill="#F2A33A"
                    stroke="#2A0A08"
                    strokeWidth="2"
                    transform={`rotate(${angle} 378 62)`}
                  />
                ))}
                <circle cx="378" cy="62" r="8" fill="#FFFDF8" stroke="#2A0A08" strokeWidth="2.5" />
              </motion.g>

              {/* Crane arm across the top */}
              <rect x="195" y="14" width="210" height="10" rx="2" fill="#D7191F" stroke="#2A0A08" strokeWidth="2.5" />
              <rect x="335" y="24" width="12" height="145" fill="#D7191F" stroke="#2A0A08" strokeWidth="2.5" />
              <path d="M335 45 L347 65 M335 75 L347 95 M335 105 L347 125 M335 135 L347 155" stroke="#2A0A08" strokeWidth="2" />

              {/* Swinging Crane Cable + Chat Bubble Block */}
              <motion.g
                style={{ originX: '245px', originY: '24px' }}
                animate={{ rotate: [-5, 5, -5] }}
                transition={{ repeat: Infinity, duration: 3.6, ease: 'easeInOut' }}
              >
                <line x1="245" y1="24" x2="245" y2="70" stroke="#2A0A08" strokeWidth="3" strokeDasharray="5 3" />
                <path d="M240 70 Q245 81 250 70" fill="none" stroke="#2A0A08" strokeWidth="3" />
                <g transform="translate(208, 76)">
                  <rect x="4" y="4" width="76" height="44" rx="10" fill="#2A0A08" />
                  <rect x="0" y="0" width="76" height="44" rx="10" fill="#2457E0" stroke="#2A0A08" strokeWidth="2.5" />
                  <circle cx="22" cy="22" r="5" fill="#F7D63C" stroke="#2A0A08" strokeWidth="2" />
                  <circle cx="38" cy="22" r="5" fill="#F7D63C" stroke="#2A0A08" strokeWidth="2" />
                  <circle cx="54" cy="22" r="5" fill="#F7D63C" stroke="#2A0A08" strokeWidth="2" />
                </g>
              </motion.g>

              {/* Sparkle pops */}
              <motion.path
                d="M155 44 L158 52 L166 55 L158 58 L155 66 L152 58 L144 55 L152 52 Z"
                fill="#D7191F"
                stroke="#2A0A08"
                strokeWidth="1.5"
                animate={{ scale: [0.85, 1.18, 0.85], opacity: [0.7, 1, 0.7] }}
                transition={{ repeat: Infinity, duration: 1.9, ease: 'easeInOut' }}
                style={{ originX: '155px', originY: '55px' }}
              />
              <motion.path
                d="M300 96 L302 102 L308 104 L302 106 L300 112 L298 106 L292 104 L298 102 Z"
                fill="#F7D63C"
                stroke="#2A0A08"
                strokeWidth="1.5"
                animate={{ scale: [1.1, 0.75, 1.1], opacity: [1, 0.5, 1] }}
                transition={{ repeat: Infinity, duration: 2.3, ease: 'easeInOut' }}
                style={{ originX: '300px', originY: '104px' }}
              />

              {/* Ground line */}
              <line x1="12" y1="176" x2="448" y2="176" stroke="#2A0A08" strokeWidth="3" />

              {/* Cartoon Hard-Hat Mascot */}
              <motion.g
                animate={{ y: [0, -4, 0] }}
                transition={{ repeat: Infinity, duration: 2.1, ease: 'easeInOut' }}
              >
                {/* Body */}
                <rect x="106" y="132" width="54" height="44" rx="14" fill="#F2A33A" stroke="#2A0A08" strokeWidth="2.5" />
                {/* Overalls strap */}
                <rect x="115" y="148" width="36" height="28" rx="6" fill="#2457E0" stroke="#2A0A08" strokeWidth="2.5" />
                <circle cx="122" cy="154" r="3" fill="#F7D63C" stroke="#2A0A08" strokeWidth="1.5" />
                <circle cx="144" cy="154" r="3" fill="#F7D63C" stroke="#2A0A08" strokeWidth="1.5" />

                {/* Head */}
                <circle cx="133" cy="112" r="24" fill="#F6EACB" stroke="#2A0A08" strokeWidth="2.5" />
                {/* Eyes looking around */}
                <motion.g
                  animate={{ x: [-2, 2, -2] }}
                  transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }}
                >
                  <circle cx="125" cy="112" r="3.5" fill="#2A0A08" />
                  <circle cx="141" cy="112" r="3.5" fill="#2A0A08" />
                  <circle cx="126.2" cy="110.8" r="1.2" fill="#FFFDF8" />
                  <circle cx="142.2" cy="110.8" r="1.2" fill="#FFFDF8" />
                </motion.g>
                {/* Slightly deadpan smirk */}
                <path d="M124 123 Q133 127 142 121" fill="none" stroke="#2A0A08" strokeWidth="2.5" strokeLinecap="round" />

                {/* Hard Hat */}
                <path d="M107 103 C107 82 159 82 159 103 Z" fill="#F7D63C" stroke="#2A0A08" strokeWidth="2.5" />
                <rect x="103" y="100" width="60" height="7" rx="3.5" fill="#F2A33A" stroke="#2A0A08" strokeWidth="2.5" />
                <rect x="129" y="84" width="8" height="16" rx="2" fill="#D7191F" stroke="#2A0A08" strokeWidth="1.8" />

                {/* Waving Wrench Arm */}
                <motion.g
                  style={{ originX: '158px', originY: '142px' }}
                  animate={{ rotate: [-14, 18, -14] }}
                  transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
                >
                  <line x1="158" y1="142" x2="180" y2="122" stroke="#2A0A08" strokeWidth="7" strokeLinecap="round" />
                  <line x1="158" y1="142" x2="180" y2="122" stroke="#F6EACB" strokeWidth="3" strokeLinecap="round" />
                  <path
                    d="M178 112 L191 100 L195 104 L182 116 Z"
                    fill="#F6EACB"
                    stroke="#2A0A08"
                    strokeWidth="2"
                  />
                  <circle cx="195" cy="100" r="6" fill="#F6EACB" stroke="#2A0A08" strokeWidth="2" />
                </motion.g>
              </motion.g>

              {/* Striped Construction Barricade */}
              <g transform="translate(212, 140)">
                <rect x="8" y="20" width="8" height="26" fill="#2A0A08" />
                <rect x="114" y="20" width="8" height="26" fill="#2A0A08" />
                <rect x="0" y="0" width="130" height="26" rx="4" fill="#F7D63C" stroke="#2A0A08" strokeWidth="2.5" />
                <path d="M10 26 L26 0 H42 L26 26 Z M46 26 L62 0 H78 L62 26 Z M82 26 L98 0 H114 L98 26 Z" fill="#2A0A08" />
                {/* Pulsing amber beacon */}
                <motion.circle
                  cx="18"
                  cy="-8"
                  r="7"
                  fill="#D7191F"
                  stroke="#2A0A08"
                  strokeWidth="2"
                  animate={{ fill: ['#D7191F', '#F7D63C', '#D7191F'] }}
                  transition={{ repeat: Infinity, duration: 1.1 }}
                />
                <motion.circle
                  cx="112"
                  cy="-8"
                  r="7"
                  fill="#F7D63C"
                  stroke="#2A0A08"
                  strokeWidth="2"
                  animate={{ fill: ['#F7D63C', '#D7191F', '#F7D63C'] }}
                  transition={{ repeat: Infinity, duration: 1.1 }}
                />
              </g>

              {/* Traffic Cone */}
              <g transform="translate(46, 142)">
                <polygon points="18,0 32,34 4,34" fill="#D7191F" stroke="#2A0A08" strokeWidth="2.5" strokeLinejoin="round" />
                <polygon points="12,14 24,14 27,21 9,21" fill="#FFFDF8" stroke="#2A0A08" strokeWidth="1.5" />
                <rect x="0" y="32" width="36" height="6" rx="2" fill="#2A0A08" />
              </g>

              {/* Caption stamp on SVG floor */}
              <text
                x="230"
                y="200"
                textAnchor="middle"
                fill="#2A0A08"
                fontFamily="monospace"
                fontSize="11"
                fontWeight="700"
                letterSpacing="1.4"
              >
                NO BUGS WERE PROMOTED TO SENIOR DEVELOPER
              </text>
            </svg>
          </div>

          {/* Title & Non-Cliché Mature Funny Sentence */}
          <div className="space-y-3 text-center relative z-10">
            <span className="inline-block bg-poster-yellow border-2 border-poster-ink shadow-hard-sm px-3 py-1 rounded-[10px_3px_10px_3px] font-mono text-[11px] font-bold uppercase tracking-widest">
              Private Build · Access Paused
            </span>

            <h1 className="font-bungee text-3xl sm:text-4xl text-poster-ink leading-tight tracking-wide">
              SITE IS UNDER
              <span className="block text-poster-red">CONSTRUCTION</span>
            </h1>

            <p className="font-body text-base text-poster-ink/90 max-w-md mx-auto leading-relaxed">
              We&apos;re still bolting down the doors so your 2AM oversharing stays between you, a
              stranger, and the void — not the entire internet. Think of it as{' '}
              <strong className="bg-poster-yellow/70 px-1">emotional scaffolding</strong>.
            </p>
          </div>

          {/* Subtle Owner Password Door */}
          <div className="mt-6 pt-4 border-t-2 border-poster-ink/20 relative z-10">
            <div className="flex flex-col items-center gap-3">
              <Link
                href="/"
                className="poster-btn px-5 py-2.5 bg-poster-yellow hover:bg-poster-mustard text-poster-ink font-bungee text-xs rounded-[12px_4px_12px_4px]"
              >
                BACK TO DASHBOARD PREVIEW
              </Link>

              <button
                type="button"
                onClick={() => {
                  setShowKeyForm((v) => !v);
                  setError(null);
                }}
                className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-poster-ink/60 hover:text-poster-deepred transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {showKeyForm ? 'Hide owner key' : 'Builder with a key?'}
              </button>
            </div>

            <AnimatePresence>
              {showKeyForm && (
                <motion.form
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  onSubmit={handleUnlock}
                  className="overflow-hidden"
                >
                  <div className="mt-3 p-3 paper-card rounded-[14px_4px_14px_4px] flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <Lock className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-poster-ink/50" />
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Owner password"
                        autoComplete="current-password"
                        required
                        className="poster-input w-full pl-8 pr-3 py-2 rounded-[10px_3px_10px_3px] font-mono text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="poster-btn px-4 py-2 bg-poster-ink text-poster-yellow font-bungee text-xs rounded-[10px_3px_10px_3px] inline-flex items-center justify-center gap-1.5"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      {busy ? 'CHECKING...' : 'UNLOCK'}
                    </button>
                  </div>
                  {error && (
                    <p className="mt-2 font-mono text-xs bg-poster-red text-white px-3 py-1.5 border-2 border-poster-ink rounded-[8px_2px_8px_2px] text-center">
                      {error}
                    </p>
                  )}
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </div>
    </main>
  );
};
