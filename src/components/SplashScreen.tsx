import React, { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface SplashScreenProps {
  onComplete: () => void;
}

type SportBallKind =
  | 'soccer'
  | 'basketball'
  | 'tennis'
  | 'baseball'
  | 'volleyball'
  | 'rugby'
  | 'bowling'
  | 'championship';

interface SportDotConfig {
  id: string;
  kind: SportBallKind;
  label: string;
  revealDelay: number;
}

const SPORT_DOTS: SportDotConfig[] = [
  { id: 'slot-0', kind: 'soccer', label: 'Football', revealDelay: 0.26 },
  { id: 'slot-1', kind: 'basketball', label: 'Basketball', revealDelay: 0.56 },
  { id: 'slot-2', kind: 'tennis', label: 'Tennis', revealDelay: 0.86 },
  { id: 'slot-3', kind: 'baseball', label: 'Baseball', revealDelay: 1.16 },
  { id: 'slot-4', kind: 'volleyball', label: 'Volleyball', revealDelay: 1.46 },
  { id: 'slot-5', kind: 'rugby', label: 'Rugby', revealDelay: 1.76 },
  { id: 'slot-6', kind: 'bowling', label: 'Bowling', revealDelay: 2.06 },
  { id: 'slot-7', kind: 'championship', label: 'WinDay', revealDelay: 2.36 },
];

function SportBallIcon({ kind }: { kind: SportBallKind }) {
  const maskId = `winday-ball-mask-${kind}`;
  const isFinale = kind === 'championship';

  return (
    <svg
      viewBox="0 0 24 24"
      className={`w-full h-full overflow-visible ${
        isFinale
          ? 'drop-shadow-[0_0_10px_rgba(255,122,0,0.85)]'
          : 'drop-shadow-[0_0_6px_rgba(255,69,0,0.45)]'
      }`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${maskId}-grad`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FF2D00" />
          <stop offset="100%" stopColor="#FF8800" />
        </linearGradient>

        <mask id={maskId}>
          <rect x="0" y="0" width="24" height="24" fill="white" />

          {kind === 'soccer' && (
            <g>
              <polygon
                points="12,7.6 16.2,10.6 14.6,15.5 9.4,15.5 7.8,10.6"
                fill="black"
              />
              <path
                d="M12 7.6 L12 2.2 M16.2 10.6 L21.4 8.9 M14.6 15.5 L17.9 20 M9.4 15.5 L6.1 20 M7.8 10.6 L2.6 8.9"
                stroke="black"
                strokeWidth="1.65"
                strokeLinecap="round"
              />
              <polygon points="12,1 9.5,3.1 14.5,3.1" fill="black" />
              <polygon points="22.8,8.5 19.8,7.3 21.1,10.5" fill="black" />
              <polygon points="18.6,21.2 19,18.2 16.1,19.7" fill="black" />
              <polygon points="5.4,21.2 7.9,19.7 5,18.2" fill="black" />
              <polygon points="1.2,8.5 2.9,10.5 4.2,7.3" fill="black" />
            </g>
          )}

          {kind === 'basketball' && (
            <g fill="none" stroke="black" strokeWidth="1.65" strokeLinecap="round">
              <line x1="12" y1="1" x2="12" y2="23" />
              <line x1="1" y1="12" x2="23" y2="12" />
              <path d="M4.6 4.2 C9.2 8.2 9.2 15.8 4.6 19.8" />
              <path d="M19.4 4.2 C14.8 8.2 14.8 15.8 19.4 19.8" />
            </g>
          )}

          {kind === 'tennis' && (
            <g fill="none" stroke="black" strokeWidth="1.8" strokeLinecap="round">
              <path d="M5.2 3.2 C9.6 7.4 9.6 16.6 5.2 20.8" />
              <path d="M18.8 3.2 C14.4 7.4 14.4 16.6 18.8 20.8" />
            </g>
          )}

          {kind === 'baseball' && (
            <g fill="none" stroke="black" strokeWidth="1.5" strokeLinecap="round">
              <path d="M6.2 3.2 C10.4 7.8 10.4 16.2 6.2 20.8" />
              <path d="M17.8 3.2 C13.6 7.8 13.6 16.2 17.8 20.8" />
              <path d="M6.4 6.7 L8.7 5.8 M7.9 10.1 L10.3 9.7 M7.9 13.9 L10.3 14.3 M6.4 17.3 L8.7 18.2" />
              <path d="M17.6 6.7 L15.3 5.8 M16.1 10.1 L13.7 9.7 M16.1 13.9 L13.7 14.3 M17.6 17.3 L15.3 18.2" />
            </g>
          )}

          {kind === 'volleyball' && (
            <g fill="none" stroke="black" strokeWidth="1.6" strokeLinecap="round">
              <path d="M12 12 C12 7.5 14.5 3.8 17.8 2.2" />
              <path d="M12 12 C15.8 14.2 18.5 17.6 18.8 21.2" />
              <path d="M12 12 C8.2 14.2 5.4 14.4 1.8 12.6" />
              <path d="M7.2 2.4 C9.6 6.2 13.2 8.2 21.6 7.8" />
              <path d="M5.4 20.2 C8.8 18.4 10.8 15.8 10.6 12.2" />
            </g>
          )}

          {kind === 'rugby' && (
            <g fill="none" stroke="black" strokeWidth="1.65" strokeLinecap="round">
              <path d="M4.2 19.8 L19.8 4.2" />
              <path d="M8.4 12.8 L11.2 15.6" />
              <path d="M10.6 10.6 L13.4 13.4" />
              <path d="M12.8 8.4 L15.6 11.2" />
              <path d="M3.2 14.2 C6.2 15.2 8.8 17.8 9.8 20.8" />
              <path d="M14.2 3.2 C15.2 6.2 17.8 8.8 20.8 9.8" />
            </g>
          )}

          {kind === 'bowling' && (
            <g fill="black">
              <circle cx="14.5" cy="7.5" r="1.85" />
              <circle cx="18.2" cy="10.4" r="1.85" />
              <circle cx="13.6" cy="11.8" r="1.85" />
            </g>
          )}

          {kind === 'championship' && (
            <polygon
              points="12,5.6 13.9,9.6 18.3,10.2 15.1,13.3 15.9,17.7 12,15.6 8.1,17.7 8.9,13.3 5.7,10.2 10.1,9.6"
              fill="black"
            />
          )}
        </mask>
      </defs>

      <circle
        cx="12"
        cy="12"
        r="11"
        fill={isFinale ? `url(#${maskId}-grad)` : '#FFFFFF'}
        mask={`url(#${maskId})`}
      />
    </svg>
  );
}

export function SplashScreen({ onComplete }: SplashScreenProps) {
  const shouldReduceMotion = useReducedMotion();
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const timer = setTimeout(() => {
      onCompleteRef.current();
    }, 3000);

    return () => clearTimeout(timer);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: shouldReduceMotion ? 1 : 1.03 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-50 bg-[#0A0A0A] flex flex-col items-center justify-center overflow-hidden select-none px-6"
    >
      {/* WinDay top fiery accent bar */}
      <div
        className="fixed top-0 left-0 right-0 w-full bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] z-20"
        style={{ height: 'max(env(safe-area-inset-top, 0px), 3px)' }}
      />

      {/* Subtle WinDay warm radial glow */}
      <motion.div
        initial={{ opacity: 0.12, scale: 0.9 }}
        animate={
          shouldReduceMotion
            ? { opacity: 0.25, scale: 1 }
            : { opacity: [0.15, 0.34, 0.24], scale: [0.92, 1.08, 1] }
        }
        transition={{ duration: 2.6, ease: 'easeOut' }}
        className="absolute w-80 h-80 sm:w-96 sm:h-96 rounded-full bg-gradient-to-tr from-[#FF2D00]/25 via-[#FF6A00]/15 to-transparent blur-3xl pointer-events-none"
      />

      {/* Centered WinDay Lockup + 8-Ball Sequence */}
      <div className="relative z-10 flex flex-col items-center justify-center w-full max-w-[340px]">
        {/* Compact WinDay Lightning-W Emblem */}
        <motion.div
          initial={shouldReduceMotion ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 10, scale: 0.88 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="w-14 h-12 sm:w-16 sm:h-14 mb-2.5 drop-shadow-[0_0_18px_rgba(255,75,0,0.45)]"
        >
          <svg viewBox="0 0 240 220" className="w-full h-full overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id="splashEmblemGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FF2D00" />
                <stop offset="55%" stopColor="#FF5E00" />
                <stop offset="100%" stopColor="#FF8800" />
              </linearGradient>
              <mask id="splashEmblemBallCutout">
                <rect x="96" y="36" width="48" height="48" fill="white" />
                <polygon
                  points="120,53 126.5,57.7 124,65.3 116,65.3 113.5,57.7"
                  fill="black"
                />
                <path
                  d="M120 53 L120 44.5 M126.5 57.7 L134.5 54.5 M124 65.3 L129 72 M116 65.3 L111 72 M113.5 57.7 L105.5 54.5"
                  stroke="black"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
              </mask>
            </defs>
            <path
              d="M24 28 L57 70 L53 57 L68 78 L46 82 L36 81 L58 86 L24 28 Z M24 28 L58 86 L36 81 L89 174 L97 148 L80 105 L95 113 L53 57 L57 70 Z M72 145 L89 174 L106 141 L97 148 L89 128 Z M89 174 L108 98 L110 109 L144 64 L128 112 L106 141 Z M128 96 L144 64 L158 118 L146 158 L131 124 Z M216 28 L180 84 L185 71 L173 99 L154 106 L176 74 Z M216 28 L154 106 L136 130 L162 126 L134 195 L204 94 L173 99 L185 71 L180 84 Z"
              fill="url(#splashEmblemGrad)"
            />
            <circle
              cx="120"
              cy="60"
              r="15.5"
              fill="url(#splashEmblemGrad)"
              mask="url(#splashEmblemBallCutout)"
            />
          </svg>
        </motion.div>

        {/* Bold Athletic Slanted WINDAY Wordmark */}
        <motion.div
          initial={shouldReduceMotion ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 8, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
          className="w-[248px] sm:w-[290px] mb-6"
        >
          <svg
            viewBox="0 0 320 60"
            className="w-full h-auto overflow-visible"
            role="img"
            aria-label="WinDay"
          >
            <defs>
              <linearGradient id="windayOrangeWord" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FF2D00" />
                <stop offset="55%" stopColor="#FF5500" />
                <stop offset="100%" stopColor="#FF8400" />
              </linearGradient>
              <mask id="windaySpeedCutMask">
                <rect x="0" y="0" width="320" height="60" fill="white" />
                {/* Subtle athletic speed-slice matching sporty broadcast typography */}
                <path d="M 10 34.5 L 315 34.5 L 315 36.7 L 10 36.7 Z" fill="black" />
              </mask>
            </defs>

            <g transform="translate(18, 0) skewX(-12)" mask="url(#windaySpeedCutMask)">
              {/* WIN (Crisp White) */}
              <g fill="#FFFFFF">
                {/* W */}
                <path d="M0 8 H10 L18 37 L24 18 H32 L38 37 L46 8 H56 L43 52 H34 L28 31 L22 52 H13 Z" />
                {/* I */}
                <rect x="68" y="8" width="10" height="44" />
                {/* N */}
                <path d="M92 8 H102 L120 37 V8 H130 V52 H120 L102 23 V52 H92 Z" />
              </g>

              {/* DAY (WinDay Fiery Gradient) */}
              <g fill="url(#windayOrangeWord)">
                {/* D */}
                <path
                  fillRule="evenodd"
                  d="M146 8 H165 C178 8 185 16 185 30 C185 44 178 52 165 52 H146 Z M156 17 V43 H164 C171 43 175 39 175 30 C175 21 171 17 164 17 Z"
                />
                {/* A */}
                <path
                  fillRule="evenodd"
                  d="M209 8 H221 L237 52 H226 L222 41 H208 L204 52 H193 Z M215 17 L209 33 H221 Z"
                />
                {/* Y */}
                <path d="M244 8 H255 L264 25 L273 8 H284 L269 34 V52 H259 V34 Z" />
              </g>
            </g>
          </svg>
        </motion.div>

        {/* 8-Slot Progressive Sports-Ball Loader Animation */}
        <div
          className="flex items-center justify-center gap-2.5 sm:gap-3"
          role="progressbar"
          aria-label="Chargement de WinDay"
        >
          {SPORT_DOTS.map((dot) => (
            <div
              key={dot.id}
              className="relative w-[22px] h-[22px] sm:w-[24px] sm:h-[24px] flex items-center justify-center flex-shrink-0"
              title={dot.label}
            >
              {/* Muted unlit base circle (always visible before & under pop-in) */}
              <div className="absolute inset-0 rounded-full bg-[#FF5500]/22 border border-[#FF7A00]/20" />

              {/* Soft fiery pulse ring on reveal */}
              {!shouldReduceMotion && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: [0, 0.75, 0], scale: [0.7, 1.55, 1.75] }}
                  transition={{
                    duration: 0.48,
                    delay: dot.revealDelay,
                    ease: 'easeOut',
                  }}
                  className="absolute inset-0 rounded-full bg-[#FF5500]/45 pointer-events-none"
                />
              )}

              {/* Crisp Sports Ball morphing into place */}
              <motion.div
                initial={
                  shouldReduceMotion
                    ? { opacity: 1, scale: 1, rotate: 0 }
                    : { opacity: 0, scale: 0.35, rotate: -45 }
                }
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                transition={{
                  type: 'spring',
                  stiffness: 340,
                  damping: 19,
                  mass: 0.75,
                  delay: shouldReduceMotion ? 0 : dot.revealDelay,
                }}
                className="relative w-full h-full"
              >
                <SportBallIcon kind={dot.kind} />
              </motion.div>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
