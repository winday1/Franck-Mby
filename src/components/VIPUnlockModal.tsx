import React, { useEffect } from 'react';
import { Crown, CheckCircle2, ExternalLink } from 'lucide-react';
import { motion } from 'motion/react';
import { triggerConfetti } from './Confetti';
import { VIP_CHANNEL_URL } from '../utils/vipChannel';

interface VIPUnlockModalProps {
  isOpen: boolean;
  onClose: () => void;
  planName: string;
}

export function VIPUnlockModal({ isOpen, onClose, planName }: VIPUnlockModalProps) {
  useEffect(() => {
    if (isOpen) {
      triggerConfetti();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.8, opacity: 0 }}
        className="bg-gradient-to-b from-[#1C1615] to-[#0A0A0A] border-2 border-[#FF2D00] w-full max-w-sm rounded-3xl p-6 text-center shadow-2xl shadow-[#FF2D00]/50 relative overflow-hidden"
      >
        {/* Glow effect */}
        <div className="absolute -top-24 -left-24 w-48 h-48 bg-[#FF2D00]/30 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-[#FF7A00]/30 rounded-full blur-3xl pointer-events-none" />

        <motion.div
          animate={{ rotate: [0, 10, -10, 0] }}
          transition={{ repeat: Infinity, duration: 4 }}
          className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-[#FF2D00] to-[#FF7A00] flex items-center justify-center mx-auto mb-4 shadow-xl shadow-[#FF2D00]/40"
        >
          <Crown size={40} className="text-white fill-white" />
        </motion.div>

        <h2 className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] uppercase tracking-wide">
          Bienvenue VIP !
        </h2>
        <p className="text-xs text-[#A0A0A0] mt-1 mb-4">
          Votre abonnement <span className="text-white font-bold">{planName}</span> est approuvé et votre badge VIP est actif.
        </p>

        <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-3.5 mb-5 text-left space-y-2">
          <div className="flex items-center space-x-2 text-xs text-white">
            <CheckCircle2 size={16} className="text-[#00C853]" />
            <span>Badge VIP activé sur votre compte</span>
          </div>
          <div className="flex items-center space-x-2 text-xs text-white">
            <CheckCircle2 size={16} className="text-[#00C853]" />
            <span>Scores exacts & coupons VIP débloqués</span>
          </div>
          <div className="flex items-center space-x-2 text-xs text-white">
            <CheckCircle2 size={16} className="text-[#00C853]" />
            <span>Accès privé à la chaîne WhatsApp VIP</span>
          </div>
        </div>

        <div className="space-y-2.5">
          <a
            href={VIP_CHANNEL_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="w-full py-3.5 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold rounded-xl shadow-lg shadow-[#FF2D00]/40 hover:opacity-95 transition-all uppercase tracking-wider flex items-center justify-center space-x-2"
          >
            <ExternalLink size={15} />
            <span>Accéder à la chaîne VIP</span>
          </a>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white text-xs font-bold rounded-xl transition-all"
          >
            Rester dans l'application
          </button>
        </div>
      </motion.div>
    </div>
  );
}
