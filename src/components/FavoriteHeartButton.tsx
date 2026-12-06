import React, { useEffect, useRef, useState } from 'react';
import { Heart } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface FavoriteHeartButtonProps {
  isFavorite: boolean;
  onToggle: () => void;
  size?: number;
  className?: string;
}

export function FavoriteHeartButton({
  isFavorite,
  onToggle,
  size = 15,
  className = 'p-1.5 -m-1 rounded-full hover:bg-zinc-800/80 transition-colors',
}: FavoriteHeartButtonProps) {
  const prevFavoriteRef = useRef(isFavorite);
  const [animState, setAnimState] = useState<'idle' | 'added' | 'removed'>('idle');
  const [burstKey, setBurstKey] = useState(0);

  useEffect(() => {
    if (prevFavoriteRef.current === isFavorite) return;
    prevFavoriteRef.current = isFavorite;

    setAnimState(isFavorite ? 'added' : 'removed');
    if (isFavorite) {
      setBurstKey((prev) => prev + 1);
    }

    const timer = setTimeout(() => {
      setAnimState('idle');
    }, 450);

    return () => clearTimeout(timer);
  }, [isFavorite]);

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.78 }}
      transition={{ type: 'spring', stiffness: 500, damping: 20 }}
      onClick={(e) => {
        e.stopPropagation();
        try {
          navigator.vibrate?.(12);
        } catch {
          // Ignore unsupported vibration
        }
        onToggle();
      }}
      aria-label={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
      aria-pressed={isFavorite}
      className={`relative inline-flex items-center justify-center ${className}`}
    >
      <AnimatePresence>
        {animState === 'added' && (
          <motion.span
            key={burstKey}
            initial={{ scale: 0.55, opacity: 0.75 }}
            animate={{ scale: 1.75, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.42, ease: 'easeOut' }}
            className="absolute inset-0 rounded-full border border-[#38BDF8] pointer-events-none"
          />
        )}
      </AnimatePresence>

      <motion.span
        className="inline-flex items-center justify-center"
        animate={
          animState === 'added'
            ? { scale: [1, 1.38, 0.88, 1.1, 1] }
            : animState === 'removed'
            ? { scale: [1, 0.78, 1.14, 1] }
            : { scale: 1 }
        }
        transition={{
          duration: animState === 'added' ? 0.42 : 0.32,
          ease: 'easeOut',
        }}
      >
        <Heart
          size={size}
          className={`transition-colors duration-200 ${
            isFavorite ? 'text-[#38BDF8] fill-[#38BDF8]' : 'text-[#A0A0A0] hover:text-white'
          }`}
        />
      </motion.span>
    </motion.button>
  );
}
