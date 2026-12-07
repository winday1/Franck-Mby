import React from 'react';

export const OFFICIAL_WESCORE_LOGO = '/assets/aistudio/IMG-20261207-WA6567_bbc78773.jpg';

interface CustomLogoProps {
  className?: string;
  imgClassName?: string;
  width?: string | number;
  height?: string | number;
  showSantaHat?: boolean;
}

export function CustomLogo({
  className = '',
  imgClassName = 'object-contain',
  width = 'auto',
  height = '36px',
  showSantaHat = false,
}: CustomLogoProps) {
  return (
    <div
      className={`relative inline-flex items-center justify-center overflow-visible ${className}`}
      style={{ width, height }}
    >
      <div className="relative inline-flex items-center justify-center h-full max-w-full overflow-visible">
        <img
          src={OFFICIAL_WESCORE_LOGO}
          alt="WeScore Logo"
          referrerPolicy="no-referrer"
          className={`h-full w-auto max-w-full block rounded-[inherit] ${imgClassName}`}
        />

        {showSantaHat && (
          <svg
            viewBox="0 0 64 52"
            aria-hidden="true"
            className="pointer-events-none absolute z-20 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]"
            style={{
              left: '44%',
              top: '-24%',
              width: '19%',
              height: 'auto',
              transform: 'translateX(-50%) rotate(-12deg)',
            }}
          >
            <defs>
              <linearGradient id="wescoreSantaRed" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#EF4444" />
                <stop offset="55%" stopColor="#DC2626" />
                <stop offset="100%" stopColor="#991B1B" />
              </linearGradient>
              <linearGradient id="wescoreSantaFur" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#E2E8F0" />
              </linearGradient>
            </defs>

            {/* Red velvet hat body curving down to the right */}
            <path
              d="M11 33 C12 14, 27 4, 42 8 C50 10, 56 17, 56 26 C50 22, 45 20, 40 23 C36 25, 36 30, 39 33 Z"
              fill="url(#wescoreSantaRed)"
              stroke="#7F1D1D"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {/* Soft highlight fold on hat */}
            <path
              d="M17 28 C19 16, 29 10, 40 12"
              fill="none"
              stroke="#FCA5A5"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.55"
            />

            {/* Fluffy white fur brim */}
            <rect
              x="7"
              y="30"
              width="36"
              height="10.5"
              rx="5.25"
              fill="url(#wescoreSantaFur)"
              stroke="#CBD5E1"
              strokeWidth="1"
            />
            <circle cx="11" cy="35" r="4.8" fill="url(#wescoreSantaFur)" />
            <circle cx="20" cy="34.5" r="5" fill="#FFFFFF" />
            <circle cx="30" cy="34.5" r="5" fill="#FFFFFF" />
            <circle cx="39" cy="35" r="4.6" fill="url(#wescoreSantaFur)" />

            {/* White fluffy pom-pom */}
            <circle
              cx="55.5"
              cy="26"
              r="5.8"
              fill="url(#wescoreSantaFur)"
              stroke="#CBD5E1"
              strokeWidth="0.9"
            />
          </svg>
        )}
      </div>
    </div>
  );
}
