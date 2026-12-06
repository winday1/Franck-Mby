import React, { useState } from 'react';
import { BellRing, ShieldCheck, X, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import wescoreLogo from '../assets/images/wescore_pro_logo_1796545791626.jpg';

interface PushPermissionPromptModalProps {
  isOpen: boolean;
  favoriteClub?: string;
  onAccept: () => Promise<void>;
  onDecline: () => void;
}

export function PushPermissionPromptModal({
  isOpen,
  favoriteClub,
  onAccept,
  onDecline,
}: PushPermissionPromptModalProps) {
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    if (isLoading) return;
    setIsLoading(true);
    try {
      await onAccept();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
        <motion.div
          initial={{ y: 40, opacity: 0, scale: 0.96 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 40, opacity: 0, scale: 0.96 }}
          transition={{ type: 'spring', damping: 24, stiffness: 320 }}
          className="w-full sm:max-w-md bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4"
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-200 p-1 flex items-center justify-center shadow-sm">
                <img
                  src={wescoreLogo}
                  alt="WeScore"
                  className="w-full h-full object-contain rounded-xl"
                />
              </div>
              <div>
                {favoriteClub && (
                  <span className="inline-block text-[10px] font-black uppercase tracking-wider text-[#0284C7] bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full mb-1">
                    Club suivi : {favoriteClub}
                  </span>
                )}
                <h3 className="text-base font-black text-slate-900 leading-tight">
                  Autoriser WeScore à vous envoyer des notifications ?
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={onDecline}
              className="p-1.5 rounded-full bg-slate-100 text-slate-500 hover:text-slate-900"
              aria-label="Plus tard"
            >
              <X size={16} />
            </button>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Recevez vos alertes en direct même quand l&apos;application est fermée — sans aucun spam :
          </p>

          {/* Realistic preview of the 4 notification types */}
          <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-2xl p-3">
            <div className="bg-white border border-slate-200 rounded-xl p-2.5 shadow-sm">
              <p className="text-[11px] font-black text-slate-900">
                ⚽ BUT ! Real Madrid 1-0 Barça
              </p>
              <p className="text-[10px] text-slate-600 mt-0.5">
                Mbappé vient de marquer à la 67&apos; — Alerte en moins de 3 secondes
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-2.5 shadow-sm">
              <p className="text-[11px] font-black text-slate-900">
                ⭐ Ta note a bougé ! &nbsp;·&nbsp; 📈 Ton club monte !
              </p>
              <p className="text-[10px] text-slate-600 mt-0.5">
                {favoriteClub || 'Ton club'} et tes joueurs préférés notés par les fans en direct
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-2.5 shadow-sm">
              <p className="text-[11px] font-black text-slate-900">
                💬 Réponses &amp; 🔥 Défis Face-à-Face (style WhatsApp)
              </p>
              <p className="text-[10px] text-slate-600 mt-0.5">
                Avec la photo de profil de la personne + rappels 15 min avant le match
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-1.5 text-[11px] text-slate-500">
            <ShieldCheck size={14} className="text-emerald-600 flex-shrink-0" />
            <span>Vous choisissez exactement vos alertes dans Profil → Réglages.</span>
          </div>

          <div className="flex flex-col space-y-2 pt-1">
            <button
              type="button"
              onClick={() => void handleConfirm()}
              disabled={isLoading}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-sky-500/25 flex items-center justify-center space-x-2 hover:opacity-95 disabled:opacity-60 transition-all"
            >
              {isLoading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Activation en cours...</span>
                </>
              ) : (
                <>
                  <BellRing size={16} />
                  <span>OUI, Autoriser les notifications</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onDecline}
              disabled={isLoading}
              className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
            >
              Plus tard
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
