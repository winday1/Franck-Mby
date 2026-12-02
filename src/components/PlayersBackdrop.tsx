import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';

export const FAMOUS_PLAYER_BACKDROPS = [
  {
    src: '/src/assets/images/player_star_10_celebration_1796222117137.jpg',
    alt: 'Célébration de star numéro 10 sous les projecteurs du stade',
  },
  {
    src: '/src/assets/images/player_star_7_leap_1796222116952.jpg',
    alt: 'But et saut spectaculaire d’attaquant numéro 7',
  },
  {
    src: '/src/assets/images/player_sprint_striker_1796222116996.jpg',
    alt: 'Ailier en pleine accélération sur la pelouse',
  },
  {
    src: '/src/assets/images/player_young_winger_1796222118818.jpg',
    alt: 'Frappe enroulée d’ailier sous les projecteurs',
  },
  {
    src: '/src/assets/images/player_bicycle_volley_1796222118698.jpg',
    alt: 'Reprise acrobatique de volée en Ligue des Champions',
  },
  {
    src: '/src/assets/images/player_basketball_mvp_1796222117767.jpg',
    alt: 'Dunk puissant de superstar de basketball',
  },
];

interface PlayersBackdropProps {
  startIndex?: number;
}

export function PlayersBackdrop({ startIndex = 0 }: PlayersBackdropProps) {
  const shouldReduceMotion = useReducedMotion();
  const [index, setIndex] = useState(startIndex % FAMOUS_PLAYER_BACKDROPS.length);

  useEffect(() => {
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % FAMOUS_PLAYER_BACKDROPS.length);
    }, 6500);
    return () => clearInterval(timer);
  }, []);

  const current = FAMOUS_PLAYER_BACKDROPS[index];

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none z-0 overflow-hidden bg-[#0A0A0A]"
    >
      <AnimatePresence mode="sync">
        <motion.img
          key={current.src}
          src={current.src}
          alt={current.alt}
          referrerPolicy="no-referrer"
          initial={shouldReduceMotion ? { opacity: 0.95 } : { opacity: 0, scale: 1.05 }}
          animate={{ opacity: 0.95, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0.2 : 1.4, ease: 'easeInOut' }}
          className="absolute inset-0 w-full h-full object-cover object-top"
        />
      </AnimatePresence>

      {/* Light scrim keeping famous players prominently visible while preserving text legibility */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0A0A0A]/45 via-[#0A0A0A]/15 to-[#0A0A0A]/65" />
    </div>
  );
}
