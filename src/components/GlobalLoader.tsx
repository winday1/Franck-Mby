import React from 'react';
import { motion } from 'motion/react';

interface GlobalLoaderProps {
  isLoading: boolean;
  message?: string;
}

export function GlobalLoader({ isLoading }: GlobalLoaderProps) {
  if (!isLoading) return null;

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-md z-50 flex flex-col items-center justify-center p-4">
      {/* 1xBet inspired sleek minimal sports loader without text and without card background */}
      <div className="relative w-20 h-20 flex items-center justify-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
          className="absolute inset-0 border-4 border-[#FF2D00]/20 border-t-[#FF2D00] border-r-[#FF7A00] rounded-full shadow-2xl shadow-[#FF2D00]/40"
        />

        {/* Center WinDay logo pulsing */}
        <motion.div
          animate={{ scale: [0.95, 1.05, 0.95] }}
          transition={{ repeat: Infinity, duration: 1.2, ease: 'easeInOut' }}
          className="w-10 h-10 rounded-xl overflow-hidden border border-[#FF2D00]/60 shadow-lg"
        >
          <img
            src="/assets/aistudio/IMG-20261130-WA1460_cdd03570.jpg"
            alt="WinDay"
            className="w-full h-full object-cover"
          />
        </motion.div>
      </div>
    </div>
  );
}
