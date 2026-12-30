import React from 'react';

export const LotusMotif: React.FC<{ className?: string; size?: number }> = ({
  className = '',
  size = 24,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`inline-block shrink-0 ${className}`}
  >
    <path
      d="M12 2C10 6 9 9 9 13C9 17 12 19 12 19C12 19 15 17 15 13C15 9 14 6 12 2Z"
      fill="#D7191F"
      stroke="#2A0A08"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M10 8C7 9.5 4 12 5 15C5.8 17.5 9 18 10 18C9 16 9 12 10 8Z"
      fill="#F7D63C"
      stroke="#2A0A08"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M14 8C17 9.5 20 12 19 15C18.2 17.5 15 18 14 18C15 16 15 12 14 8Z"
      fill="#F7D63C"
      stroke="#2A0A08"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M6 19C9 22 15 22 18 19C15 20 9 20 6 19Z"
      fill="#2E8B3D"
      stroke="#2A0A08"
      strokeWidth="1.5"
    />
  </svg>
);

export const SparkleMotif: React.FC<{
  className?: string;
  size?: number;
  color?: string;
}> = ({ className = '', size = 18, color = '#F7D63C' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`inline-block shrink-0 ${className}`}
  >
    <path
      d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z"
      fill={color}
      stroke="#2A0A08"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);

export const ChevronMotif: React.FC<{ className?: string; size?: number }> = ({
  className = '',
  size = 18,
}) => (
  <svg
    width={size * 1.5}
    height={size}
    viewBox="0 0 28 18"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`inline-block shrink-0 ${className}`}
  >
    <path d="M2 2L10 9L2 16" stroke="#2A0A08" strokeWidth="2.5" strokeLinecap="square" />
    <path d="M10 2L18 9L10 16" stroke="#F2A33A" strokeWidth="2.5" strokeLinecap="square" />
    <path d="M18 2L26 9L18 16" stroke="#D7191F" strokeWidth="2.5" strokeLinecap="square" />
  </svg>
);

export const PersonaAvatar: React.FC<{
  motif: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
  online?: boolean;
}> = ({ motif, color, size = 'md', online }) => {
  const glyphMap: Record<string, string> = {
    lotus: '✿',
    chilli: '🌶',
    sparkle: '✦',
    moon: '☾',
    chai: '☕',
    vinyl: '◉',
    thunder: '⚡',
    heart: '♥',
  };
  const dim =
    size === 'sm' ? 'w-8 h-8 text-sm' : size === 'lg' ? 'w-14 h-14 text-2xl' : 'w-10 h-10 text-lg';

  return (
    <div className="relative inline-flex shrink-0">
      <div
        style={{ backgroundColor: color }}
        className={`${dim} border-2 border-poster-ink shadow-hard-sm rounded-[12px_4px_12px_4px] flex items-center justify-center font-bold text-poster-ink select-none`}
      >
        <span aria-hidden="true">{glyphMap[motif] ?? '✦'}</span>
      </div>
      {online !== undefined && (
        <span
          title={online ? 'Online now' : 'Recently active'}
          className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 border-2 border-poster-ink rounded-full ${
            online ? 'bg-poster-green' : 'bg-poster-cream'
          }`}
        />
      )}
    </div>
  );
};

export const GoogleIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);
