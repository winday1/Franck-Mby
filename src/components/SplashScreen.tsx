import React, { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface SplashScreenProps {
  onComplete: () => void;
}

interface ShardConfig {
  id: string;
  d: string;
  fill: string;
  initial: { x: number; y: number; rotate: number; scale: number; opacity: number };
  delay: number;
}

// Pure transparent orange geometric shards forming the WinDay lightning-W emblem
const LOGO_SHARDS: ShardConfig[] = [
  {
    id: 'left-top-tip',
    d: 'M24 28 L57 70 L53 57 L68 78 L46 82 L36 81 L58 86 L24 28 Z',
    fill: 'url(#gradLeftWing)',
    initial: { x: -110, y: -95, rotate: -48, scale: 0.3, opacity: 0 },
    delay: 0.08,
  },
  {
    id: 'left-wing-body',
    d: 'M24 28 L58 86 L36 81 L89 174 L97 148 L80 105 L95 113 L53 57 L57 70 Z',
    fill: 'url(#gradLeftWing)',
    initial: { x: -120, y: 40, rotate: -32, scale: 0.35, opacity: 0 },
    delay: 0.16,
  },
  {
    id: 'left-v-vertex',
    d: 'M72 145 L89 174 L106 141 L97 148 L89 128 Z',
    fill: 'url(#gradCenter)',
    initial: { x: -65, y: 120, rotate: 45, scale: 0.25, opacity: 0 },
    delay: 0.24,
  },
  {
    id: 'center-peak-left',
    d: 'M89 174 L108 98 L110 109 L144 64 L128 112 L106 141 Z',
    fill: 'url(#gradCenter)',
    initial: { x: 16, y: -125, rotate: 28, scale: 0.3, opacity: 0 },
    delay: 0.3,
  },
  {
    id: 'center-valley-right',
    d: 'M128 96 L144 64 L158 118 L146 158 L131 124 Z',
    fill: 'url(#gradInnerOrange)',
    initial: { x: 40, y: 115, rotate: -38, scale: 0.3, opacity: 0 },
    delay: 0.36,
  },
  {
    id: 'right-top-tip',
    d: 'M216 28 L180 84 L185 71 L173 99 L154 106 L176 74 Z',
    fill: 'url(#gradRightWing)',
    initial: { x: 120, y: -105, rotate: 50, scale: 0.28, opacity: 0 },
    delay: 0.2,
  },
  {
    id: 'right-bolt-lower',
    d: 'M216 28 L154 106 L136 130 L162 126 L134 195 L204 94 L173 99 L185 71 L180 84 Z',
    fill: 'url(#gradRightWing)',
    initial: { x: 115, y: 80, rotate: 34, scale: 0.35, opacity: 0 },
    delay: 0.42,
  },
];

// Micro orange ember fragments converging inward during assembly
const MICRO_FRAGMENTS = [
  { id: 'f1', x: -120, y: -80, r: 45, size: 6, delay: 0.04 },
  { id: 'f2', x: 125, y: -75, r: -60, size: 5, delay: 0.1 },
  { id: 'f3', x: -95, y: 105, r: 90, size: 6, delay: 0.16 },
  { id: 'f4', x: 108, y: 115, r: -110, size: 5, delay: 0.22 },
  { id: 'f5', x: 0, y: -130, r: 30, size: 4, delay: 0.28 },
  { id: 'f6', x: -135, y: 10, r: -45, size: 6, delay: 0.14 },
  { id: 'f7', x: 135, y: 14, r: 75, size: 4, delay: 0.26 },
  { id: 'f8', x: -48, y: 130, r: -80, size: 5, delay: 0.32 },
  { id: 'f9', x: 56, y: -115, r: 120, size: 5, delay: 0.18 },
  { id: 'f10', x: -75, y: -120, r: -35, size: 4, delay: 0.36 },
];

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
      exit={{ opacity: 0, scale: shouldReduceMotion ? 1 : 1.04 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-50 bg-[#0A0A0A] flex items-center justify-center overflow-hidden select-none"
    >
      {/* Subtle orange top status-bar accent */}
      <div
        className="fixed top-0 left-0 right-0 w-full bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] z-20"
        style={{ height: 'max(env(safe-area-inset-top, 0px), 3px)' }}
      />

      {/* Soft orange ambient glow behind the logo (no black box/layer) */}
      <motion.div
        initial={{ scale: 0.35, opacity: 0 }}
        animate={{ scale: shouldReduceMotion ? 1 : [0.35, 1.1, 1], opacity: [0, 0.38, 0.24] }}
        transition={{ duration: 2, ease: 'easeOut' }}
        className="absolute w-64 h-64 rounded-full bg-gradient-to-tr from-[#FF2D00]/30 via-[#FF7A00]/25 to-transparent blur-3xl pointer-events-none"
      />

      {/* Compact Orange-Only Logo Stage */}
      <div className="relative w-36 h-32 sm:w-40 sm:h-36 flex items-center justify-center">
        {/* Converging orange micro fragments */}
        {!shouldReduceMotion &&
          MICRO_FRAGMENTS.map((frag) => (
            <motion.div
              key={frag.id}
              initial={{
                x: frag.x,
                y: frag.y,
                rotate: frag.r,
                scale: 1.25,
                opacity: 0,
              }}
              animate={{
                x: 0,
                y: 0,
                rotate: frag.r + 180,
                scale: 0,
                opacity: [0, 1, 1, 0],
              }}
              transition={{
                duration: 1.05,
                delay: frag.delay,
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{ width: frag.size, height: frag.size }}
              className="absolute bg-gradient-to-tr from-[#FF2D00] to-[#FF7A00] rotate-45 pointer-events-none"
            />
          ))}

        {/* Pure Transparent Vector Orange WinDay Emblem */}
        <motion.svg
          viewBox="0 0 240 220"
          initial={shouldReduceMotion ? { scale: 1 } : { scale: 0.96 }}
          animate={{ scale: shouldReduceMotion ? 1 : [0.96, 1.03, 1] }}
          transition={{
            scale: { delay: 1.15, duration: 0.55, ease: [0.16, 1, 0.3, 1] },
          }}
          className="w-full h-full overflow-visible drop-shadow-[0_0_22px_rgba(255,95,0,0.45)]"
          aria-label="WinDay"
        >
          <defs>
            <linearGradient id="gradLeftWing" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FF2D00" />
              <stop offset="100%" stopColor="#FF6A00" />
            </linearGradient>
            <linearGradient id="gradCenter" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FF4800" />
              <stop offset="100%" stopColor="#FF7A00" />
            </linearGradient>
            <linearGradient id="gradInnerOrange" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#E63B00" />
              <stop offset="100%" stopColor="#FF6D00" />
            </linearGradient>
            <linearGradient id="gradRightWing" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FF6200" />
              <stop offset="100%" stopColor="#FF9100" />
            </linearGradient>
            <linearGradient id="gradBall" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FF3D00" />
              <stop offset="100%" stopColor="#FF8800" />
            </linearGradient>
            {/* Transparent cutout mask for the soccer ball pattern (zero black fill) */}
            <mask id="soccerCutoutMask">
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

          {LOGO_SHARDS.map((shard) => (
            <motion.path
              key={shard.id}
              d={shard.d}
              fill={shard.fill}
              initial={
                shouldReduceMotion
                  ? { x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 }
                  : shard.initial
              }
              animate={{ x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 }}
              transition={{
                type: 'spring',
                stiffness: 155,
                damping: 16,
                mass: 0.85,
                delay: shard.delay,
              }}
            />
          ))}

          {/* Transparent-cutout orange soccer ball flying into place */}
          <motion.g
            initial={
              shouldReduceMotion
                ? { y: 0, x: 0, rotate: 0, scale: 1, opacity: 1 }
                : { y: -105, x: 20, rotate: -240, scale: 0.25, opacity: 0 }
            }
            animate={{ y: 0, x: 0, rotate: 0, scale: 1, opacity: 1 }}
            transition={{
              type: 'spring',
              stiffness: 165,
              damping: 15,
              delay: 0.55,
            }}
            style={{ transformOrigin: '120px 60px' }}
          >
            <circle
              cx="120"
              cy="60"
              r="15.5"
              fill="url(#gradBall)"
              mask="url(#soccerCutoutMask)"
            />
          </motion.g>
        </motion.svg>
      </div>
    </motion.div>
  );
}
