import React from 'react';
import { motion } from 'motion/react';
import { OFFICIAL_WESCORE_LOGO } from './CustomLogo';

interface GlobalLoaderProps {
  isLoading: boolean;
  message?: string;
}

export function GlobalLoader({ isLoading }: GlobalLoaderProps) {
  if (!isLoading) return null;

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-md z-50 flex flex-col items-center justify-center p-4">
      {/* WeScore sleek minimal sports loader without text and without card background */}
      <div className="relative w-28 h-28 flex items-center justify-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
          className="absolute inset-0 border-4 border-[#0EA5E9]/20 border-t-[#0284C7] border-r-[#38BDF8] rounded-full shadow-2xl shadow-[#0EA5E9]/40"
        />

        {/* Center WeScore logo pulsing */}
        <motion.div
          animate={{ scale: [0.95, 1.05, 0.95] }}
          transition={{ repeat: Infinity, duration: 1.2, ease: 'easeInOut' }}
          className="w-22 rounded-xl overflow-hidden border border-[#38BDF8]/60 shadow-lg bg-black/60 p-0.5 flex items-center justify-center"
        >
          <img
            src={OFFICIAL_WESCORE_LOGO}
            alt="WeScore"
            referrerPolicy="no-referrer"
            className="w-full h-auto object-contain rounded-lg"
          />
        </motion.div>
      </div>
    </div>
  );
}
