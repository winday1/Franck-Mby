import React from 'react';
import { Lock, UserPlus, LogIn, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface DemoAuthPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRequestAuth: (mode: 'login' | 'signup') => void;
}

export function DemoAuthPromptModal({
  isOpen,
  onClose,
  onRequestAuth,
}: DemoAuthPromptModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.92, opacity: 0 }}
            className="bg-[#161616] border border-zinc-800 w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl relative"
          >
            <div className="h-1 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00]" />

            <div className="p-5 text-center space-y-4">
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="absolute top-4 right-4 p-1.5 rounded-full bg-zinc-800 text-zinc-400 hover:text-white"
              >
                <X size={16} />
              </button>

              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#FF2D00]/20 to-[#FF7A00]/20 border border-[#FF7A00]/40 flex items-center justify-center mx-auto text-[#FF7A00]">
                <Lock size={26} />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-base font-black text-white">
                  Pronostic verrouillé (Mode Démo)
                </h3>
                <p className="text-xs text-[#A0A0A0] leading-relaxed">
                  Le compte démo est limité à <span className="text-white font-bold">2 pronostics ou scores exacts actifs</span> et aux matchs déjà validés. Créez un compte ou connectez-vous pour tout débloquer !
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestAuth('signup');
                  }}
                  className="w-full py-3 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold rounded-xl shadow-lg shadow-[#FF2D00]/30 hover:opacity-95 transition-all flex items-center justify-center space-x-2 uppercase tracking-wider"
                >
                  <UserPlus size={15} />
                  <span>Créer un compte</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestAuth('login');
                  }}
                  className="w-full py-2.5 bg-zinc-900 border border-zinc-700 hover:border-[#FF7A00] text-white text-xs font-bold rounded-xl transition-all flex items-center justify-center space-x-2"
                >
                  <LogIn size={15} className="text-[#FF7A00]" />
                  <span>Se connecter</span>
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
