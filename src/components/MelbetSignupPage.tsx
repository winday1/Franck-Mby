import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Gift,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { motion } from 'motion/react';
import { CustomLogo } from './CustomLogo';

export const MELBET_AFFILIATE_URL =
  'https://refpa3665.com/L?tag=d_6508293m_59731c_&site=6508293&ad=59731&r=registration';

export const WESCORE_LOCKED_PROMO_CODE = 'WE243';

interface MelbetSignupPageProps {
  isOpen: boolean;
  userName?: string;
  onBack: () => void;
  onContinue: () => void;
}

export function MelbetSignupPage({
  isOpen,
  userName,
  onBack,
  onContinue,
}: MelbetSignupPageProps) {
  const [copied, setCopied] = useState(false);
  const [openedLink, setOpenedLink] = useState(false);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleCopyPromo = async () => {
    try {
      await navigator.clipboard.writeText(WESCORE_LOCKED_PROMO_CODE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback for older webviews
      const textarea = document.createElement('textarea');
      textarea.value = WESCORE_LOCKED_PROMO_CODE;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      } catch {
        // Ignore
      }
      document.body.removeChild(textarea);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Créer mon compte MelBet"
      className="fixed inset-0 z-[90] bg-[#0B0F17] text-white flex flex-col overflow-y-auto overscroll-y-contain"
    >
      {/* Top WeScore / MelBet Accent Bar */}
      <div
        className="w-full shrink-0 bg-gradient-to-r from-[#009E40] via-[#FBBF24] to-[#0052A5]"
        style={{ height: 'max(env(safe-area-inset-top, 0px), 4px)' }}
      />

      {/* Top Navigation */}
      <header className="w-full max-w-md mx-auto px-4 pt-3 pb-1 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-2 -ml-2 rounded-lg text-slate-300 hover:text-white inline-flex items-center space-x-1.5 text-xs font-bold transition-colors"
        >
          <ArrowLeft size={16} />
          <span>Modifier infos</span>
        </button>

        <CustomLogo height="24px" className="rounded overflow-hidden opacity-90" />
      </header>

      {/* Main Centered Card */}
      <main className="flex-1 w-full max-w-md mx-auto px-5 py-6 flex flex-col justify-center">
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="bg-[#121826] border border-amber-400/35 rounded-2xl p-6 shadow-2xl space-y-6"
        >
          {/* Official MelBet Logo Showcase */}
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-56 h-16 bg-white rounded-xl shadow-lg flex items-center justify-center overflow-hidden px-3 border-2 border-amber-400/80">
              <img
                src="/assets/melbet-logo.png"
                alt="MelBet"
                className="w-[196px] h-[196px] object-contain shrink-0 select-none"
              />
            </div>

            <div className="space-y-1">
              <h1 className="text-xl font-black tracking-tight text-white">
                Créer mon compte MelBet
              </h1>
              <p className="text-xs text-slate-300 leading-relaxed max-w-xs mx-auto">
                {userName ? `Parfait ${userName} ! ` : ''}
                Finalisez votre inscription sur MelBet avec notre code promo officiel pour profiter des bonus.
              </p>
            </div>
          </div>

          {/* Locked Promo Code WE243 Box */}
          <div className="bg-black/40 border border-amber-400/40 rounded-xl p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-amber-400 shrink-0">
                <Gift size={18} />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center space-x-1">
                  <Lock size={10} className="text-amber-400" />
                  <span>Code promo officiel</span>
                </span>
                <p className="text-lg font-black tracking-widest text-amber-400 tabular-nums leading-tight">
                  {WESCORE_LOCKED_PROMO_CODE}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyPromo}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-extrabold inline-flex items-center space-x-1.5 transition-colors whitespace-nowrap shrink-0 ${
                copied
                  ? 'bg-[#009E40] text-white'
                  : 'bg-white/10 hover:bg-white/20 text-white border border-white/15'
              }`}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? 'Copié' : 'Copier'}</span>
            </button>
          </div>

          {/* Short Trust Highlights */}
          <ul className="space-y-2 text-xs text-slate-300">
            <li className="flex items-center space-x-2">
              <ShieldCheck size={15} className="text-[#00C853] shrink-0" />
              <span>Inscription rapide en moins d&apos;une minute</span>
            </li>
            <li className="flex items-center space-x-2">
              <ShieldCheck size={15} className="text-[#00C853] shrink-0" />
              <span>
                Entrez le code <strong className="text-amber-400">{WESCORE_LOCKED_PROMO_CODE}</strong> lors de la création
              </span>
            </li>
          </ul>

          {/* Primary CTA: Opens exact affiliate link */}
          <div className="space-y-3 pt-1">
            <a
              href={MELBET_AFFILIATE_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpenedLink(true)}
              className="w-full min-h-[50px] rounded-xl bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#F59E0B] hover:brightness-105 active:scale-[0.99] text-[#0B0F17] text-sm font-black uppercase tracking-wide shadow-lg shadow-amber-500/25 flex items-center justify-center space-x-2 transition-all"
            >
              <span>Créer mon compte</span>
              <ExternalLink size={16} strokeWidth={2.6} />
            </a>

            {openedLink && (
              <p className="text-[11px] text-center text-[#4ADE80] font-semibold">
                Lien ouvert dans un nouvel onglet. Vous pouvez maintenant continuer sur WeScore.
              </p>
            )}

            <button
              type="button"
              onClick={onContinue}
              className="w-full min-h-[46px] rounded-xl bg-[#009E40] hover:bg-[#008837] text-white text-xs font-extrabold uppercase tracking-wide flex items-center justify-center space-x-2 transition-colors"
            >
              <span>Continuer mon inscription WeScore</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </motion.div>

        <p className="text-center text-[10px] text-slate-500 mt-5 leading-relaxed">
          Partenaire officiel · 18+ · Jouez de manière responsable.
        </p>
      </main>
    </div>,
    document.body
  );
}
