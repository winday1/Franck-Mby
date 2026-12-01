import React from 'react';
import { ArrowRight, X, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { UserProfile } from '../types';

interface WelcomeModalProps {
  isOpen: boolean;
  authType: 'signup' | 'login' | 'demo' | null;
  user: UserProfile;
  onClose: () => void;
}

export function WelcomeModal({ isOpen, authType, user, onClose }: WelcomeModalProps) {
  const shouldReduceMotion = useReducedMotion();
  const displayName = user.name?.trim() || 'Champion';

  const copy =
    authType === 'signup'
      ? {
          kicker: 'Inscription confirmée',
          title: `Bienvenue sur WinDay, ${displayName} !`,
          message:
            'Votre compte est prêt. Découvrez dès maintenant nos pronostics vérifiés, scores exacts et coupons du jour.',
          cta: 'Découvrir les pronostics',
        }
      : authType === 'demo'
      ? {
          kicker: 'Mode Démo',
          title: 'Bienvenue sur WinDay !',
          message:
            'Vous naviguez en aperçu démo. Créez un compte gratuitement à tout moment pour débloquer tous les pronostics.',
          cta: 'Explorer l’application',
        }
      : {
          kicker: 'Connexion réussie',
          title: `Bon retour, ${displayName} !`,
          message:
            'Ravi de vous retrouver sur WinDay. Vos pronostics, scores exacts et nouveautés du jour sont disponibles.',
          cta: 'Accéder aux pronostics',
        };

  return (
    <AnimatePresence>
      {isOpen && authType && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4"
        >
          <motion.div
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 10 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="bg-gradient-to-b from-[#1A1311] via-[#141414] to-[#0A0A0A] border border-[#FF2D00]/40 w-full max-w-sm rounded-3xl p-6 text-center shadow-2xl shadow-[#FF2D00]/25 relative overflow-hidden"
          >
            {/* Ambient glows */}
            <div className="absolute -top-24 -left-24 w-48 h-48 bg-[#FF2D00]/25 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-[#FF7A00]/20 rounded-full blur-3xl pointer-events-none" />

            {/* Close button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer le message de bienvenue"
              className="absolute top-3 right-3 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800/70 transition-colors z-10"
            >
              <X size={18} />
            </button>

            {/* Official WinDay Logo */}
            <div className="relative flex flex-col items-center pt-2 mb-5">
              <motion.div
                initial={shouldReduceMotion ? { scale: 1 } : { scale: 0.78, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.08, type: 'spring', stiffness: 260, damping: 18 }}
                className="relative"
              >
                {!shouldReduceMotion && (
                  <motion.div
                    initial={{ scale: 0.9, opacity: 0.6 }}
                    animate={{ scale: 1.25, opacity: 0 }}
                    transition={{ delay: 0.18, duration: 0.9, ease: 'easeOut' }}
                    className="absolute inset-0 rounded-3xl border border-[#FF7A00]"
                  />
                )}
                <div className="w-24 h-24 rounded-3xl overflow-hidden shadow-2xl shadow-[#FF2D00]/40 border border-[#FF2D00]/60 bg-[#0A0A0A] mx-auto">
                  <img
                    src="/assets/aistudio/IMG-20261130-WA1460_cdd03570.jpg"
                    alt="WinDay Logo"
                    className="w-full h-full object-cover"
                  />
                </div>
              </motion.div>

              <span className="mt-3 text-lg font-black tracking-tight text-white">
                WinDay
              </span>
            </div>

            {/* Welcome copy */}
            <div className="space-y-2 relative z-10">
              <p className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#FF7A00]">
                <CheckCircle2 size={14} className="text-[#00C853]" />
                <span>{copy.kicker}</span>
              </p>

              <h2 className="text-xl font-black text-white leading-snug text-balance">
                {copy.title}
              </h2>

              <p className="text-xs text-[#A0A0A0] leading-relaxed px-1">
                {copy.message}
              </p>

              {authType === 'signup' && user.country && (
                <p className="text-[11px] text-zinc-400 pt-1">
                  Pays enregistré : <span className="text-white font-semibold">{user.country}</span>
                </p>
              )}
            </div>

            {/* Action button */}
            <button
              type="button"
              onClick={onClose}
              className="mt-6 w-full min-h-[46px] py-3 px-4 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold rounded-xl shadow-lg shadow-[#FF2D00]/35 hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center space-x-2 relative z-10"
            >
              <span>{copy.cta}</span>
              <ArrowRight size={15} />
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
