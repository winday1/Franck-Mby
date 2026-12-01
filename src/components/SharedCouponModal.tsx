import React, { useState } from 'react';
import { Ticket, Copy, Link2, Check, X, BookmarkPlus, Radio, Image as ImageIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Coupon, formatSportWithEmoji, getCouponNumber } from '../types';
import { TeamLogo } from './TeamLogo';
import { LeagueLogo } from './LeagueLogo';
import { CouponImageShareModal } from './CouponImageShareModal';
import { buildCouponShareUrl, copyToClipboard } from '../utils/couponLink';
import { useToast } from './ToastProvider';

interface SharedCouponModalProps {
  coupon: Coupon | null;
  onClose: () => void;
  onSaveToLocal: (coupon: Coupon) => void;
  alreadySaved: boolean;
  userIsVip?: boolean;
  authorName?: string;
}

export function SharedCouponModal({
  coupon,
  onClose,
  onSaveToLocal,
  alreadySaved,
  userIsVip = false,
  authorName,
}: SharedCouponModalProps) {
  const [copiedMode, setCopiedMode] = useState<'text' | 'link' | null>(null);
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const { showToast } = useToast();

  if (!coupon) return null;

  const totalPoints =
    coupon.totalPoints ?? coupon.matches.reduce((sum, m) => sum + (Number(m.points) || 0), 0);

  const couponNum = getCouponNumber(coupon);

  const handleCopyText = async () => {
    const text =
      `WinDay Combiné : ${coupon.title}\nCoupon Nº${couponNum}\nTotal Points : ${totalPoints} pts | Cote Totale : ${coupon.totalOdds}\nMatchs :\n` +
      coupon.matches
        .map(
          (m) =>
            `- ${m.team1} vs ${m.team2} (${m.prediction || m.score}) · Cote: ${m.odds}${
              m.points ? ` · ${m.points} pts` : ''
            }`
        )
        .join('\n');
    await copyToClipboard(text);
    setCopiedMode('text');
    showToast({
      title: 'Coupon copié !',
      message: coupon.title,
      type: 'success',
      duration: 2800,
    });
    setTimeout(() => setCopiedMode(null), 2000);
  };

  const handleCopyLink = async () => {
    const url = buildCouponShareUrl(coupon);
    await copyToClipboard(url);
    setCopiedMode('link');
    showToast({
      title: 'Lien du coupon copié !',
      type: 'success',
      duration: 2800,
    });
    setTimeout(() => setCopiedMode(null), 2000);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.92, opacity: 0 }}
          className="bg-[#161616] border border-zinc-800 w-full max-w-md rounded-3xl overflow-hidden shadow-2xl relative"
        >
          <div className="h-1 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00]" />

          <div className="p-4 border-b border-zinc-800 flex items-center justify-between bg-[#1A1A1A]">
            <div className="flex items-center space-x-2">
              <div className="p-2 rounded-xl bg-gradient-to-r from-[#FF2D00]/20 to-[#FF7A00]/20 text-[#FF7A00]">
                <Ticket size={18} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Coupon Partagé WinDay</h3>
                <p className="text-[10px] text-[#A0A0A0] tabular-nums">
                  <span className="text-[#FF7A00] font-bold">Coupon Nº{couponNum}</span> · {coupon.matches.length} Match{coupon.matches.length > 1 ? 's' : ''} · {coupon.createdAt}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="p-2 rounded-full bg-zinc-800 text-zinc-400 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>

          <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto">
            <div className="flex justify-between items-start">
              <div>
                <h4 className="text-base font-bold text-white">{coupon.title}</h4>
              </div>
              <div className="text-right tabular-nums">
                <span className="text-[10px] text-[#A0A0A0] block">Total Points / Cote</span>
                <div className="flex items-baseline justify-end space-x-1.5">
                  {totalPoints > 0 && (
                    <span className="text-sm font-black text-[#FF7A00]">{totalPoints} pts</span>
                  )}
                  <span className="text-lg font-black text-transparent bg-clip-text bg-gradient-to-r from-[#FF2D00] to-[#FF7A00]">
                    {coupon.totalOdds}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {coupon.matches.map((m, idx) => (
                <div
                  key={`${m.id}-${idx}`}
                  className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-3 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center space-x-2 min-w-0 flex-1">
                    <TeamLogo teamName={m.team1} size="w-7 h-7" />
                    <div className="min-w-0">
                      <div className="flex items-center space-x-1.5">
                        {(m.status === 'won' || m.status === 'lost') && (
                          <span className="text-[9px] bg-zinc-800 border border-zinc-600 text-white font-bold px-1.5 py-0.2 rounded uppercase flex-shrink-0">
                            Fin
                          </span>
                        )}
                        {m.isLive && m.status === 'pending' && (
                          <span className="text-[9px] bg-[#FF2D00]/20 text-[#FF2D00] font-bold px-1.5 py-0.2 rounded inline-flex items-center space-x-1">
                            <Radio size={8} className="animate-pulse" />
                            <span>EN DIRECT</span>
                          </span>
                        )}
                        <p className="text-xs font-bold text-white truncate">
                          {m.team1} vs {m.team2}
                        </p>
                      </div>
                      <div className="flex items-center space-x-1.5 mt-0.5">
                        <LeagueLogo leagueName={m.league} sport={m.sport} size="w-4 h-4" />
                        <p className="text-[10px] text-[#A0A0A0] truncate tabular-nums">
                          {formatSportWithEmoji(m.sport)} · {m.league} ·{' '}
                          {(m.status === 'won' || m.status === 'lost') && m.resolvedDate && m.resolvedTime
                            ? `${m.resolvedDate} • ${m.resolvedTime}`
                            : m.time}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2 flex-shrink-0 tabular-nums">
                    <span className="bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white px-2 py-0.5 rounded-lg text-xs font-black">
                      {m.prediction || m.score}
                    </span>
                    <div className="text-right leading-tight">
                      <span className="text-[11px] text-[#A0A0A0] font-semibold block">({m.odds})</span>
                      {m.points !== undefined && m.points > 0 && (
                        <span className="text-[10px] text-[#FF7A00] font-bold block">+{m.points} pts</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={handleCopyLink}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition-all ${
                  copiedMode === 'link'
                    ? 'bg-[#00C853] text-white'
                    : 'bg-zinc-900 border border-zinc-700 text-white hover:bg-zinc-800'
                }`}
              >
                {copiedMode === 'link' ? <Check size={14} /> : <Link2 size={14} />}
                <span>{copiedMode === 'link' ? 'Lien copié !' : 'Copier le lien'}</span>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={handleCopyText}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition-all ${
                  copiedMode === 'text'
                    ? 'bg-[#00C853] text-white'
                    : 'bg-zinc-900 border border-zinc-700 text-white hover:bg-zinc-800'
                }`}
              >
                {copiedMode === 'text' ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedMode === 'text' ? 'Copié !' : 'Copier le coupon'}</span>
              </motion.button>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setIsImageModalOpen(true)}
              className="w-full py-2.5 px-3 bg-zinc-900 border border-[#FF7A00]/60 hover:border-[#FF7A00] text-[#FF7A00] text-xs font-bold rounded-xl flex items-center justify-center space-x-2 transition-colors"
            >
              <ImageIcon size={15} />
              <span>Générer l'image de synthèse (PNG)</span>
            </motion.button>

            {!alreadySaved && (
              <button
                type="button"
                onClick={() => onSaveToLocal(coupon)}
                className="w-full py-3 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold rounded-xl shadow-lg flex items-center justify-center space-x-2"
              >
                <BookmarkPlus size={15} />
                <span>Sauvegarder dans mes coupons</span>
              </button>
            )}
          </div>
        </motion.div>

        <CouponImageShareModal
          coupon={isImageModalOpen ? coupon : null}
          userIsVip={userIsVip}
          authorName={authorName}
          onClose={() => setIsImageModalOpen(false)}
        />
      </div>
    </AnimatePresence>
  );
}
