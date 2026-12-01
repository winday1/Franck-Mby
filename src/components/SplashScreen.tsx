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
  filter?: string;
}

// Geometric shards decomposing the official WinDay lightning-W emblem
const LOGO_SHARDS: ShardConfig[] = [
  {
    id: 'left-top-tip',
    d: 'M24 28 L57 70 L53 57 L68 78 L46 82 L36 81 L58 86 L24 28 Z',
    fill: 'url(#gradLeftWing)',
    initial: { x: -130, y: -115, rotate: -52, scale: 0.28, opacity: 0 },
    delay: 0.08,
  },
  {
    id: 'left-wing-body',
    d: 'M24 28 L58 86 L36 81 L89 174 L97 148 L80 105 L95 113 L53 57 L57 70 Z',
    fill: 'url(#gradLeftWing)',
    initial: { x: -145, y: 45, rotate: -34, scale: 0.35, opacity: 0 },
    delay: 0.16,
  },
  {
    id: 'left-v-vertex',
    d: 'M72 145 L89 174 L106 141 L97 148 L89 128 Z',
    fill: 'url(#gradCenter)',
    initial: { x: -75, y: 145, rotate: 48, scale: 0.25, opacity: 0 },
    delay: 0.24,
  },
  {
    id: 'center-peak-left',
    d: 'M89 174 L108 98 L110 109 L144 64 L128 112 L106 141 Z',
    fill: 'url(#gradCenter)',
    initial: { x: 18, y: -155, rotate: 30, scale: 0.3, opacity: 0 },
    delay: 0.3,
  },
  {
    id: 'center-valley-right',
    d: 'M128 96 L144 64 L158 118 L146 158 L131 124 Z',
    fill: 'url(#gradInnerDark)',
    initial: { x: 45, y: 135, rotate: -42, scale: 0.3, opacity: 0 },
    delay: 0.36,
  },
  {
    id: 'right-top-tip',
    d: 'M216 28 L180 84 L185 71 L173 99 L154 106 L176 74 Z',
    fill: 'url(#gradRightWing)',
    initial: { x: 145, y: -125, rotate: 54, scale: 0.28, opacity: 0 },
    delay: 0.2,
  },
  {
    id: 'right-bolt-lower',
    d: 'M216 28 L154 106 L136 130 L162 126 L134 195 L204 94 L173 99 L185 71 L180 84 Z',
    fill: 'url(#gradRightWing)',
    initial: { x: 135, y: 95, rotate: 36, scale: 0.35, opacity: 0 },
    delay: 0.42,
    filter: 'url(#boltShadow)',
  },
];

// Micro ember fragments converging inward during assembly
const MICRO_FRAGMENTS = [
  { id: 'f1', x: -145, y: -95, r: 45, size: 7, delay: 0.04 },
  { id: 'f2', x: 155, y: -88, r: -60, size: 6, delay: 0.1 },
  { id: 'f3', x: -115, y: 125, r: 90, size: 8, delay: 0.16 },
  { id: 'f4', x: 130, y: 140, r: -110, size: 6, delay: 0.22 },
  { id: 'f5', x: 0, y: -160, r: 30, size: 5, delay: 0.28 },
  { id: 'f6', x: -170, y: 12, r: -45, size: 7, delay: 0.14 },
  { id: 'f7', x: 170, y: 16, r: 75, size: 5, delay: 0.26 },
  { id: 'f8', x: -58, y: 162, r: -80, size: 6, delay: 0.32 },
  { id: 'f9', x: 68, y: -140, r: 120, size: 6, delay: 0.18 },
  { id: 'f10', x: -88, y: -148, r: -35, size: 5, delay: 0.36 },
  { id: 'f11', x: 95, y: 150, r: 50, size: 5, delay: 0.25 },
  { id: 'f12', x: -135, y: -35, r: -95, size: 6, delay: 0.12 },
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
      className="fixed inset-0 z-50 bg-[#0A0A0A] flex flex-col items-center justify-center overflow-hidden select-none"
    >
      {/* Orange Top Status-Bar Accent */}
      <div
        className="fixed top-0 left-0 right-0 w-full bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] z-20"
        style={{ height: 'max(env(safe-area-inset-top, 0px), 3px)' }}
      />
      {/* Ambient radial energy core */}
      <motion.div
        initial={{ scale: 0.2, opacity: 0 }}
        animate={{ scale: shouldReduceMotion ? 1 : [0.2, 1.15, 1], opacity: [0, 0.45, 0.3] }}
        transition={{ duration: 2.2, ease: 'easeOut' }}
        className="absolute w-80 h-80 rounded-full bg-gradient-to-tr from-[#FF2D00]/35 via-[#FF7A00]/25 to-transparent blur-3xl pointer-events-none"
      />

      {/* Lock-in shockwave rings */}
      {!shouldReduceMotion && (
        <>
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: [0.6, 1.1, 1.3], opacity: [0, 0.55, 0] }}
            transition={{ delay: 1.35, duration: 0.9, ease: 'easeOut' }}
            className="absolute w-56 h-56 rounded-full border border-[#FF7A00]/45 pointer-events-none"
          />
          <motion.div
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: [0.5, 1.4], opacity: [0, 0.75, 0] }}
            transition={{ delay: 1.42, duration: 0.75, ease: 'easeOut' }}
            className="absolute w-44 h-44 rounded-full border-2 border-[#FF2D00]/60 pointer-events-none"
          />
        </>
      )}

      {/* Main Logo Assembly Stage */}
      <div className="relative flex flex-col items-center justify-center">
        <div className="relative w-56 h-52 flex items-center justify-center">
          {/* Converging micro triangular fragments */}
          {!shouldReduceMotion &&
            MICRO_FRAGMENTS.map((frag) => (
              <motion.div
                key={frag.id}
                initial={{
                  x: frag.x,
                  y: frag.y,
                  rotate: frag.r,
                  scale: 1.35,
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
                  duration: 1.1,
                  delay: frag.delay,
                  ease: [0.22, 1, 0.36, 1],
                }}
                style={{ width: frag.size, height: frag.size }}
                className="absolute bg-gradient-to-tr from-[#FF2D00] to-[#FF7A00] rotate-45 pointer-events-none"
              />
            ))}

          {/* Precision SVG Shards assembling */}
          <motion.svg
            viewBox="0 0 240 220"
            animate={{ opacity: shouldReduceMotion ? 0 : [1, 1, 0] }}
            transition={{ delay: 1.45, duration: 0.35, times: [0, 0.2, 1] }}
            className="w-full h-full overflow-visible drop-shadow-[0_0_24px_rgba(255,60,0,0.35)]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="gradLeftWing" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FF1E00" />
                <stop offset="100%" stopColor="#FF5500" />
              </linearGradient>
              <linearGradient id="gradCenter" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#FF3B00" />
                <stop offset="100%" stopColor="#FF7A00" />
              </linearGradient>
              <linearGradient id="gradInnerDark" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#D92600" />
                <stop offset="100%" stopColor="#FF5900" />
              </linearGradient>
              <linearGradient id="gradRightWing" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#FF5E00" />
                <stop offset="100%" stopColor="#FF8800" />
              </linearGradient>
              <linearGradient id="gradBall" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FF2D00" />
                <stop offset="100%" stopColor="#FF8000" />
              </linearGradient>
              <filter id="boltShadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="-2" dy="2" stdDeviation="2.5" floodColor="#000000" floodOpacity="0.65" />
              </filter>
            </defs>

            {LOGO_SHARDS.map((shard) => (
              <motion.path
                key={shard.id}
                d={shard.d}
                fill={shard.fill}
                filter={shard.filter}
                initial={shouldReduceMotion ? { x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 } : shard.initial}
                animate={{ x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 }}
                transition={{
                  type: 'spring',
                  stiffness: 150,
                  damping: 16,
                  mass: 0.85,
                  delay: shard.delay,
                }}
              />
            ))}

            {/* Soccer ball flying down & spinning into place above center peak */}
            <motion.g
              initial={
                shouldReduceMotion
                  ? { y: 0, x: 0, rotate: 0, scale: 1, opacity: 1 }
                  : { y: -130, x: 25, rotate: -260, scale: 0.2, opacity: 0 }
              }
              animate={{ y: 0, x: 0, rotate: 0, scale: 1, opacity: 1 }}
              transition={{
                type: 'spring',
                stiffness: 160,
                damping: 15,
                delay: 0.58,
              }}
              style={{ transformOrigin: '120px 60px' }}
            >
              <circle cx="120" cy="60" r="15.5" fill="url(#gradBall)" />
              <circle cx="120" cy="60" r="15.5" fill="none" stroke="#0A0A0A" strokeWidth="1.5" />
              <polygon
                points="120,53 126.5,57.7 124,65.3 116,65.3 113.5,57.7"
                fill="#0A0A0A"
              />
              <path
                d="M120 53 L120 45.5 M126.5 57.7 L133.5 55 M124 65.3 L128.5 71.5 M116 65.3 L111.5 71.5 M113.5 57.7 L106.5 55"
                stroke="#0A0A0A"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </motion.g>
          </motion.svg>

          {/* Official high-resolution WinDay emblem locking in seamlessly */}
          <motion.div
            initial={{ opacity: shouldReduceMotion ? 1 : 0, scale: shouldReduceMotion ? 1 : 0.94 }}
            animate={{ opacity: 1, scale: [0.96, 1.03, 1] }}
            transition={{
              opacity: { delay: shouldReduceMotion ? 0 : 1.3, duration: 0.35 },
              scale: { delay: shouldReduceMotion ? 0 : 1.35, duration: 0.5, ease: [0.16, 1, 0.3, 1] },
            }}
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
          >
            <img
              src="/assets/aistudio/IMG-20261130-WA1460_cdd03570.jpg"
              alt="WinDay"
              className="w-48 h-48 object-contain mix-blend-lighten drop-shadow-[0_0_26px_rgba(255,70,0,0.45)]"
            />
          </motion.div>
        </div>

        {/* White Animated WinDay Wordmark */}
        <div className="overflow-hidden mt-1 px-4">
          <motion.h1
            initial={shouldReduceMotion ? { opacity: 1 } : { y: 26, opacity: 0, letterSpacing: '0.22em' }}
            animate={{ y: 0, opacity: 1, letterSpacing: '0.02em' }}
            transition={{
              delay: shouldReduceMotion ? 0 : 1.5,
              duration: 0.65,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="text-4xl font-black tracking-tight text-white font-sans text-center"
          >
            WinDay
          </motion.h1>
        </div>

        {/* Sleek minimal 3-second progress line */}
        <div className="w-36 h-[2px] bg-zinc-800/90 rounded-full overflow-hidden mt-6">
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 2.85, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: 'left' }}
            className="h-full w-full bg-gradient-to-r from-[#FF2D00] to-[#FF7A00]"
          />
        </div>
      </div>
    </motion.div>
  );
}
