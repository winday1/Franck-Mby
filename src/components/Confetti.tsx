import React from 'react';
import confetti from 'canvas-confetti';
import { AnimatePresence, motion } from 'motion/react';

const WESCORE_CONFETTI_COLORS = ['#0EA5E9', '#38BDF8', '#FFFFFF', '#00C853'];

let activeRafId: number | null = null;

export function triggerHapticFeedback(durationMs = 100) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(durationMs);
    }
  } catch {
    // Ignore unsupported or blocked vibration API
  }
}

export function triggerConfetti() {
  if (activeRafId !== null) {
    cancelAnimationFrame(activeRafId);
    activeRafId = null;
  }

  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  if (reducedMotion) {
    confetti({
      particleCount: 35,
      angle: 270,
      spread: 70,
      origin: { x: 0.5, y: 0 },
      colors: WESCORE_CONFETTI_COLORS,
      zIndex: 130,
      disableForReducedMotion: true,
    });
    return;
  }

  const duration = 2000;
  const end = Date.now() + duration;
  let lastEmit = 0;

  // Initial curtain drop from top of the screen
  [0.15, 0.35, 0.5, 0.65, 0.85].forEach((xPos) => {
    confetti({
      particleCount: 12,
      angle: 270,
      spread: 55,
      startVelocity: 24,
      gravity: 1.05,
      ticks: 210,
      scalar: 0.95,
      origin: { x: xPos, y: -0.02 },
      colors: WESCORE_CONFETTI_COLORS,
      zIndex: 130,
    });
  });

  const frame = (now: number) => {
    if (Date.now() >= end) {
      activeRafId = null;
      return;
    }

    if (now - lastEmit >= 55) {
      lastEmit = now;
      confetti({
        particleCount: 5,
        angle: 270,
        spread: 70,
        startVelocity: 22 + Math.random() * 14,
        gravity: 1.05,
        drift: (Math.random() - 0.5) * 1.1,
        ticks: 210,
        scalar: 0.9 + Math.random() * 0.2,
        origin: { x: Math.random(), y: -0.04 },
        colors: WESCORE_CONFETTI_COLORS,
        zIndex: 130,
      });
    }

    activeRafId = requestAnimationFrame(frame);
  };

  activeRafId = requestAnimationFrame(frame);
}

interface WonCelebrationBannerProps {
  visible: boolean;
}

export function WonCelebrationBanner({ visible }: WonCelebrationBannerProps) {
  return (
    <AnimatePresence>
      {visible && (
        <div className="fixed inset-0 z-[135] pointer-events-none flex items-center justify-center px-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.78, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 24 }}
            className="relative overflow-hidden bg-[#141414]/92 backdrop-blur-xl border border-[#00C853]/70 rounded-2xl px-7 py-3.5 shadow-2xl shadow-[#00C853]/30 text-center"
          >
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0284C7] via-[#38BDF8] to-[#00C853]" />
            <p className="text-xl font-black text-white tracking-tight drop-shadow">
              Gagné 🎉
            </p>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
