import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Download,
  Share2,
  Copy,
  Check,
  Image as ImageIcon,
  UserCheck,
  Loader2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Coupon } from '../types';
import {
  copyCouponImageToClipboard,
  downloadCouponImage,
  GeneratedCouponImage,
  generateCouponImage,
  nativeShareCouponImage,
} from '../utils/couponCanvas';
import { useToast } from './ToastProvider';

interface CouponImageShareModalProps {
  coupon: Coupon | null;
  userIsVip: boolean;
  authorName?: string;
  isDemo?: boolean;
  demoUnlockedIds?: Set<string>;
  onClose: () => void;
}

export function CouponImageShareModal({
  coupon,
  userIsVip,
  authorName,
  isDemo = false,
  demoUnlockedIds,
  onClose,
}: CouponImageShareModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canShowAuthor = Boolean(authorName && authorName !== 'Utilisateur Démo');

  const [showAuthor, setShowAuthor] = useState(canShowAuthor);
  const [generated, setGenerated] = useState<GeneratedCouponImage | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<'downloaded' | 'copied' | 'shared' | 'fallback-dl' | 'copy-error' | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    setShowAuthor(Boolean(authorName && authorName !== 'Utilisateur Démo'));
  }, [authorName, coupon?.id]);

  useEffect(() => {
    if (!coupon) return;
    let cancelled = false;
    setIsRendering(true);
    setRenderError(null);
    setFeedback(null);

    generateCouponImage(
      coupon,
      {
        userIsVip,
        authorName,
        showAuthor: canShowAuthor && showAuthor,
        isDemo,
        demoUnlockedIds,
      },
      canvasRef.current
    )
      .then((result) => {
        if (!cancelled) {
          setGenerated(result);
          setIsRendering(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRenderError("Impossible de générer l'image du coupon.");
          setIsRendering(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [coupon, userIsVip, authorName, canShowAuthor, showAuthor, isDemo, demoUnlockedIds]);

  if (!coupon) return null;

  const setTransientFeedback = (
    type: 'downloaded' | 'copied' | 'shared' | 'fallback-dl' | 'copy-error'
  ) => {
    setFeedback(type);
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleDownload = () => {
    if (!generated) return;
    downloadCouponImage(generated.dataUrl, coupon.title);
    setTransientFeedback('downloaded');
    showToast({
      title: 'Image PNG téléchargée !',
      message: coupon.title,
      type: 'success',
    });
  };

  const handleCopyImage = async () => {
    if (!generated) return;
    const ok = await copyCouponImageToClipboard(generated.blob);
    setTransientFeedback(ok ? 'copied' : 'copy-error');
    showToast({
      title: ok ? 'Image copiée !' : 'Copie non supportée',
      message: ok
        ? 'Collez l’image directement dans WhatsApp ou Facebook.'
        : 'Utilisez le bouton Télécharger PNG sur cet appareil.',
      type: ok ? 'success' : 'warning',
    });
  };

  const handleSocialShare = async () => {
    if (!generated) return;
    const result = await nativeShareCouponImage(generated.blob, coupon);
    if (result === 'shared') {
      setTransientFeedback('shared');
      showToast({
        title: 'Coupon partagé !',
        type: 'success',
      });
    } else if (result === 'unsupported') {
      downloadCouponImage(generated.dataUrl, coupon.title);
      setTransientFeedback('fallback-dl');
      showToast({
        title: 'Image téléchargée',
        message: 'Partagez l’image depuis votre galerie.',
        type: 'info',
      });
    }
  };

  return createPortal(
    <AnimatePresence>
      <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-3 sm:p-4">
        <motion.div
          initial={{ scale: 0.94, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.94, opacity: 0 }}
          className="bg-[#141414] border border-zinc-800 w-full max-w-md rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]"
        >
          <div className="h-1 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] flex-shrink-0" />

          {/* Header */}
          <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between bg-[#1A1A1A] flex-shrink-0">
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-gradient-to-r from-[#FF2D00]/20 to-[#FF7A00]/20 text-[#FF7A00] flex-shrink-0">
                <ImageIcon size={18} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white truncate">Image du Coupon</h3>
                <p className="text-[10px] text-[#A0A0A0] truncate">
                  Prête pour WhatsApp, Instagram, Facebook & X
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="p-2 rounded-full bg-zinc-800 text-zinc-400 hover:text-white flex-shrink-0"
            >
              <X size={16} />
            </button>
          </div>

          {/* Canvas Preview Area */}
          <div className="p-4 overflow-y-auto space-y-3 flex-1">
            {canShowAuthor && (
              <div className="flex items-center justify-between bg-zinc-900/90 border border-zinc-800 rounded-xl px-3 py-2">
                <span className="text-[11px] text-zinc-300 font-medium flex items-center space-x-1.5">
                  <UserCheck size={13} className="text-[#FF7A00]" />
                  <span>Afficher mon nom ({authorName})</span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showAuthor}
                  onClick={() => setShowAuthor((prev) => !prev)}
                  className={`w-10 h-5 rounded-full transition-colors p-0.5 flex items-center ${
                    showAuthor ? 'bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] justify-end' : 'bg-zinc-700 justify-start'
                  }`}
                >
                  <span className="w-4 h-4 rounded-full bg-white shadow" />
                </button>
              </div>
            )}

            <div className="relative rounded-2xl bg-[#0A0A0A] border border-zinc-800 p-2 flex items-center justify-center">
              {isRendering && (
                <div className="absolute inset-0 bg-black/60 backdrop-blur-xs rounded-2xl flex flex-col items-center justify-center space-y-2 z-10">
                  <Loader2 size={24} className="text-[#FF7A00] animate-spin" />
                  <span className="text-xs text-zinc-300 font-medium">Génération de l'image...</span>
                </div>
              )}

              {renderError ? (
                <p className="text-xs text-red-400 py-8 text-center">{renderError}</p>
              ) : (
                <canvas
                  ref={canvasRef}
                  className="w-full h-auto rounded-xl shadow-lg block"
                />
              )}
            </div>

            {feedback && (
              <div
                className={`text-xs font-medium px-3 py-2 rounded-xl border text-center ${
                  feedback === 'copy-error'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                    : 'bg-[#00C853]/15 border-[#00C853]/40 text-[#00E676]'
                }`}
              >
                {feedback === 'downloaded' && 'Image PNG téléchargée sur votre appareil.'}
                {feedback === 'copied' && 'Image copiée dans le presse-papiers !'}
                {feedback === 'shared' && 'Coupon partagé avec succès !'}
                {feedback === 'fallback-dl' &&
                  'Image téléchargée ! Vous pouvez maintenant la publier sur vos réseaux sociaux.'}
                {feedback === 'copy-error' &&
                  'Copie directe non supportée par ce navigateur — utilisez Télécharger.'}
              </div>
            )}
          </div>

          {/* Action Buttons Footer */}
          <div className="p-4 border-t border-zinc-800 bg-[#1A1A1A] space-y-2 flex-shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={!generated || isRendering}
              onClick={handleSocialShare}
              className="w-full py-3 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold rounded-xl shadow-lg shadow-[#FF2D00]/25 flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              <Share2 size={15} />
              <span>Partager sur les réseaux sociaux</span>
            </motion.button>

            <div className="grid grid-cols-2 gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                disabled={!generated || isRendering}
                onClick={handleDownload}
                className="py-2.5 px-3 bg-zinc-900 border border-zinc-700 hover:border-[#FF7A00] text-white text-xs font-bold rounded-xl flex items-center justify-center space-x-1.5 transition-colors disabled:opacity-50"
              >
                {feedback === 'downloaded' ? <Check size={14} className="text-[#00C853]" /> : <Download size={14} />}
                <span>Télécharger PNG</span>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                disabled={!generated || isRendering}
                onClick={handleCopyImage}
                className="py-2.5 px-3 bg-zinc-900 border border-zinc-700 hover:border-[#FF7A00] text-white text-xs font-bold rounded-xl flex items-center justify-center space-x-1.5 transition-colors disabled:opacity-50"
              >
                {feedback === 'copied' ? <Check size={14} className="text-[#00C853]" /> : <Copy size={14} />}
                <span>{feedback === 'copied' ? 'Copiée !' : "Copier l'image"}</span>
              </motion.button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  );
}
