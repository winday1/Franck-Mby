import React, { useMemo, useState } from 'react';
import {
  Ticket,
  Copy,
  Share2,
  Check,
  Link2,
  Lock,
  Award,
  Radio,
  Image as ImageIcon,
  PauseCircle,
} from 'lucide-react';
import { Coupon, Match, UserProfile, formatSportWithEmoji, getCouponNumber } from '../types';
import { TeamLogo } from '../components/TeamLogo';
import { LeagueLogo } from '../components/LeagueLogo';
import { MatchCountdown, useSharedNowMs } from '../components/MatchCountdown';
import { LiveFeedMatch, computeMatchTimingState } from '../utils/liveMatchSync';
import { CouponImageShareModal } from '../components/CouponImageShareModal';
import { buildCouponShareUrl, copyToClipboard } from '../utils/couponLink';
import {
  getDemoUnlockedMatchIds,
  getLocalTodayKey,
  isDemoAccount,
  isMatchDemoLocked,
} from '../utils/demo';
import { motion } from 'motion/react';
import { useToast } from '../components/ToastProvider';
import { PlayersBackdrop } from '../components/PlayersBackdrop';

interface CouponsTabProps {
  coupons: Coupon[];
  allMatches?: Match[];
  liveFeed?: LiveFeedMatch[];
  user: UserProfile;
  onGoToVip: () => void;
  onDemoLockedClick?: () => void;
}

export function CouponsTab({
  coupons,
  allMatches,
  liveFeed,
  user,
  onGoToVip,
  onDemoLockedClick,
}: CouponsTabProps) {
  const [copiedState, setCopiedState] = useState<{
    id: string;
    type: 'text' | 'link' | 'code';
  } | null>(null);
  const [imageShareCoupon, setImageShareCoupon] = useState<Coupon | null>(null);
  const { showToast } = useToast();
  const nowMs = useSharedNowMs(true);

  const todayStr = getLocalTodayKey();
  const isDemo = isDemoAccount(user);
  const demoUnlockedIds = useMemo(() => {
    if (!isDemo) return new Set<string>();
    const source = allMatches && allMatches.length > 0 ? allMatches : coupons.flatMap((c) => c.matches);
    return getDemoUnlockedMatchIds(source, todayStr);
  }, [isDemo, allMatches, coupons, todayStr]);

  const getCouponTotalPoints = (coupon: Coupon) =>
    coupon.totalPoints ?? coupon.matches.reduce((sum, m) => sum + (Number(m.points) || 0), 0);

  const handleCopyCode = async (coupon: Coupon) => {
    if (!coupon.bookingCode) return;
    await copyToClipboard(coupon.bookingCode);
    setCopiedState({ id: coupon.id, type: 'code' });
    showToast({
      title: 'Code de pari copié !',
      message: `${coupon.bookmaker ? `${coupon.bookmaker} · ` : ''}${coupon.bookingCode}`,
      type: 'success',
      duration: 2800,
    });
    setTimeout(() => setCopiedState(null), 2000);
  };

  const handleCopyCoupon = async (coupon: Coupon) => {
    const totalPts = getCouponTotalPoints(coupon);
    const couponNum = getCouponNumber(coupon);
    const hasVipLocked =
      (Boolean(coupon.isVip) || coupon.matches.some((m) => m.isVip)) && !user.isVip;

    const codeLine =
      coupon.bookingCode && !hasVipLocked && !isDemo
        ? `Code de pari (${coupon.bookmaker || 'Bookmaker'}) : ${coupon.bookingCode}\n`
        : '';

    const matchesBlock =
      coupon.matches.length > 0
        ? `Matchs :\n` +
          coupon.matches
            .map((m) => {
              const demoLocked = isMatchDemoLocked(m, isDemo, demoUnlockedIds, todayStr);
              if (demoLocked) {
                return `- Match verrouillé (Compte requis pour voir ce pronostic)`;
              }
              if (m.isVip && !user.isVip) {
                return `- ${m.team1} vs ${m.team2} (Pronostic VIP verrouillé)`;
              }
              const prono = m.prediction || m.score;
              const pts = m.points ? ` · ${m.points} pts` : '';
              const timing = computeMatchTimingState(m, nowMs, liveFeed);
              const liveTag = timing.isHalfTime
                ? ' [Half-time]'
                : timing.isLiveNow
                ? ` [EN DIRECT ${timing.displayClock}]`
                : m.isPreMatch
                ? ' [Avant-match]'
                : '';
              return `- ${m.team1} vs ${m.team2}${liveTag} (${prono}) - Cote : ${m.odds}${pts}`;
            })
            .join('\n')
        : coupon.description
        ? `Notes : ${coupon.description}`
        : '';

    const text =
      `WinDay Coupon : ${coupon.title}\nCoupon Nº${couponNum}\n${codeLine}` +
      `Total Points : ${totalPts} pts | Cote Totale : ${coupon.totalOdds}\n${matchesBlock}`;

    await copyToClipboard(text);
    setCopiedState({ id: coupon.id, type: 'text' });
    showToast({
      title: 'Coupon copié !',
      message: coupon.title,
      type: 'success',
      duration: 2800,
    });
    setTimeout(() => setCopiedState(null), 2000);
  };

  const handleCopyLink = async (coupon: Coupon) => {
    const shareUrl = buildCouponShareUrl(coupon);
    await copyToClipboard(shareUrl);
    setCopiedState({ id: coupon.id, type: 'link' });
    showToast({
      title: 'Lien du coupon copié !',
      message: 'Partagez ce lien avec vos amis.',
      type: 'success',
      duration: 2800,
    });
    setTimeout(() => setCopiedState(null), 2000);
  };

  const getWhatsAppShareUrl = (coupon: Coupon) => {
    const shareUrl = buildCouponShareUrl(coupon);
    const totalPts = getCouponTotalPoints(coupon);
    const couponNum = getCouponNumber(coupon);
    const text = encodeURIComponent(
      `WinDay Combiné : ${coupon.title}\nCoupon Nº${couponNum}\nTotal Points : ${totalPts} pts · Cote Totale : ${coupon.totalOdds}\n\nOuvrir le coupon : ${shareUrl}`
    );
    return `https://api.whatsapp.com/send?text=${text}`;
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      <PlayersBackdrop startIndex={3} />
      <div className="relative z-10 h-full w-full overflow-y-auto overscroll-y-contain scrollbar-none">
        <div className="pb-24 pt-3 px-4 sm:px-6 w-full space-y-4">
          <div className="flex justify-between items-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            <h2 className="text-lg font-bold text-white flex items-center space-x-2">
              <Ticket className="text-[#FF2D00]" size={22} />
              <span>Coupons & Codes Admin</span>
            </h2>
          </div>

          {coupons.length === 0 ? (
            <div className="bg-[#121212]/68 backdrop-blur-md border border-white/12 rounded-2xl p-8 text-center space-y-3">
              <Ticket size={36} className="mx-auto text-zinc-400" />
              <p className="text-sm font-bold text-white">Aucun coupon pour le moment</p>
              <p className="text-xs text-zinc-300">
                L'Admin publiera des coupons combinés et codes de pari très bientôt.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {coupons.map((coupon) => {
                const isTextCopied = copiedState?.id === coupon.id && copiedState.type === 'text';
                const isLinkCopied = copiedState?.id === coupon.id && copiedState.type === 'link';
                const isCodeCopied = copiedState?.id === coupon.id && copiedState.type === 'code';
                const isCodeLockedDemo = isDemo && coupon.matches.length === 0;
                const hasVipLocked =
                  (Boolean(coupon.isVip) || coupon.matches.some((m) => m.isVip)) && !user.isVip;
                const totalPts = getCouponTotalPoints(coupon);

                return (
                  <div
                    key={coupon.id}
                    className="bg-[#121212]/68 backdrop-blur-md border border-white/14 rounded-2xl p-4 space-y-3 shadow-xl relative overflow-hidden"
                  >
                    {/* Gradient top bar */}
                    <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00]" />

                    <div className="flex justify-between items-start gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center space-x-1.5 flex-wrap gap-y-1">
                          <span className="text-[10px] bg-zinc-950 text-[#FF7A00] font-black px-2 py-0.5 rounded-md border border-[#FF7A00]/35 tabular-nums">
                            Coupon Nº{getCouponNumber(coupon)}
                          </span>
                          {coupon.matches.length > 0 ? (
                            <span className="text-[10px] bg-zinc-900 text-zinc-200 font-bold px-2 py-0.5 rounded-md border border-zinc-800 tabular-nums">
                              {coupon.matches.length} Match{coupon.matches.length > 1 ? 's' : ''} combinés
                            </span>
                          ) : (
                            <span className="text-[10px] bg-[#FF7A00]/20 text-[#FF7A00] font-bold px-2 py-0.5 rounded-md border border-[#FF7A00]/40">
                              {coupon.bookmaker || 'Code de Pari'}
                            </span>
                          )}
                          {coupon.isVip && (
                            <span className="text-[10px] bg-amber-500/20 text-amber-400 font-bold px-2 py-0.5 rounded-md border border-amber-500/35">
                              VIP
                            </span>
                          )}
                          {totalPts > 0 && (
                            <span className="text-[10px] bg-[#FF7A00]/15 text-[#FF7A00] font-bold px-2 py-0.5 rounded-md border border-[#FF7A00]/30 inline-flex items-center space-x-1 tabular-nums">
                              <Award size={10} />
                              <span>{totalPts} pts</span>
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-white mt-1.5">{coupon.title}</h3>
                        {coupon.description && (
                          <p className="text-[11px] text-zinc-300 mt-0.5">{coupon.description}</p>
                        )}
                      </div>

                      <div className="text-right tabular-nums flex-shrink-0">
                        <span className="text-[10px] text-[#A0A0A0] block">Total Points / Cote</span>
                        <div className="flex items-baseline justify-end space-x-1.5">
                          {totalPts > 0 && (
                            <span className="text-sm font-black text-[#FF7A00]">{totalPts} pts</span>
                          )}
                          <span className="text-base font-black text-transparent bg-clip-text bg-gradient-to-r from-[#FF2D00] to-[#FF7A00]">
                            {coupon.totalOdds}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Direct Copyable Betting Code Box */}
                    {coupon.bookingCode && (
                      <div className="bg-zinc-950/90 border border-[#FF7A00]/45 rounded-xl p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold text-[#FF7A00] uppercase tracking-wider block">
                            Code de Pari · {coupon.bookmaker || 'Bookmaker'}
                          </span>
                          <span className="text-base font-mono font-black tracking-widest text-white">
                            {isCodeLockedDemo || hasVipLocked ? '••••••' : coupon.bookingCode}
                          </span>
                        </div>

                        {isCodeLockedDemo ? (
                          <button
                            type="button"
                            onClick={() => onDemoLockedClick?.()}
                            className="px-3 py-1.5 rounded-xl bg-zinc-800 border border-[#FF7A00]/50 text-[#FF7A00] text-[11px] font-bold flex items-center space-x-1"
                          >
                            <Lock size={12} />
                            <span>Compte requis</span>
                          </button>
                        ) : hasVipLocked ? (
                          <button
                            type="button"
                            onClick={onGoToVip}
                            className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[11px] font-bold flex items-center space-x-1"
                          >
                            <Lock size={12} />
                            <span>VIP</span>
                          </button>
                        ) : (
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.95 }}
                            onClick={() => handleCopyCode(coupon)}
                            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all flex-shrink-0 ${
                              isCodeCopied
                                ? 'bg-[#00C853] text-white'
                                : 'bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white shadow'
                            }`}
                          >
                            {isCodeCopied ? <Check size={14} /> : <Copy size={14} />}
                            <span>{isCodeCopied ? 'Copié !' : 'Copier code'}</span>
                          </motion.button>
                        )}
                      </div>
                    )}

                    {/* Matches list inside coupon */}
                    {coupon.matches.length > 0 && (
                      <div className="space-y-2 bg-zinc-900/50 rounded-xl p-2.5 border border-white/10">
                        {coupon.matches.map((m, idx) => {
                          const demoLocked = isMatchDemoLocked(m, isDemo, demoUnlockedIds, todayStr);
                          const isLocked = !demoLocked && m.isVip && !user.isVip;
                          const displayPick = m.prediction || m.score;
                          const timing = computeMatchTimingState(m, nowMs, liveFeed);
                          return (
                            <div
                              key={`${m.id}-${idx}`}
                              onClick={() => {
                                if (demoLocked) onDemoLockedClick?.();
                              }}
                              className={`relative py-1.5 border-b border-zinc-800/60 last:border-0 ${
                                demoLocked ? 'cursor-pointer rounded-lg overflow-hidden' : ''
                              }`}
                            >
                              <div
                                className={`flex justify-between items-center text-xs gap-2 ${
                                  demoLocked ? 'blur-[6px] select-none pointer-events-none opacity-45' : ''
                                }`}
                              >
                                <div className="flex items-center space-x-2 min-w-0 flex-1">
                                  <TeamLogo teamName={demoLocked ? 'WD' : m.team1} size="w-6 h-6" />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center space-x-1.5">
                                      {!demoLocked && (m.status === 'won' || m.status === 'lost') ? (
                                        <>
                                          <span className="text-[9px] bg-zinc-800 border border-zinc-600 text-white font-bold px-1.5 py-0.2 rounded uppercase flex-shrink-0">
                                            Fin
                                          </span>
                                          <span className="text-[10px] text-[#A0A0A0] tabular-nums flex-shrink-0">
                                            {m.resolvedDate && m.resolvedTime
                                              ? `${m.resolvedDate} • ${m.resolvedTime}`
                                              : m.time}
                                          </span>
                                        </>
                                      ) : !demoLocked && timing.isHalfTime ? (
                                        <span className="text-[9px] bg-amber-500/20 border border-amber-500/50 text-amber-300 font-black px-1.5 py-0.2 rounded inline-flex items-center space-x-1 flex-shrink-0">
                                          <PauseCircle size={8} />
                                          <span>Half-time</span>
                                        </span>
                                      ) : !demoLocked && timing.isLiveNow ? (
                                        <span className="text-[9px] bg-[#FF2D00]/20 text-[#FF2D00] font-bold px-1.5 py-0.2 rounded inline-flex items-center space-x-1 flex-shrink-0 tabular-nums">
                                          <Radio size={8} className="animate-pulse" />
                                          <span>{timing.displayClock}</span>
                                        </span>
                                      ) : (
                                        <MatchCountdown
                                          match={m}
                                          liveFeed={liveFeed}
                                          demoLocked={demoLocked}
                                          className="text-[10px] text-[#A0A0A0] flex-shrink-0"
                                        />
                                      )}
                                      {!demoLocked && (
                                        <LeagueLogo leagueName={m.league} sport={m.sport} size="w-4 h-4" />
                                      )}
                                      <span className="text-[9px] text-zinc-500 truncate">
                                        {formatSportWithEmoji(m.sport)}
                                      </span>
                                    </div>
                                    <span className="text-white font-medium truncate block">
                                      {demoLocked ? 'Équipe 1 - Équipe 2' : `${m.team1} - ${m.team2}`}
                                    </span>
                                  </div>
                                  <TeamLogo teamName={demoLocked ? 'WD' : m.team2} size="w-6 h-6" />
                                </div>
                                <div className="flex items-center space-x-1.5 flex-shrink-0 tabular-nums">
                                  {demoLocked ? (
                                    <span className="bg-zinc-800 text-zinc-400 px-2 py-0.5 rounded text-[10px] font-bold">
                                      ?-?
                                    </span>
                                  ) : isLocked ? (
                                    <button
                                      type="button"
                                      onClick={onGoToVip}
                                      className="bg-red-500/20 text-red-400 px-2 py-0.5 rounded text-[10px] font-bold flex items-center space-x-1"
                                    >
                                      <Lock size={10} />
                                      <span>VIP</span>
                                    </button>
                                  ) : (
                                    <span className="bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white px-2 py-0.5 rounded text-[10px] font-bold max-w-[85px] truncate">
                                      {displayPick}
                                    </span>
                                  )}
                                  <div className="text-right leading-tight">
                                    <span className="text-[#A0A0A0] text-[10px] block">
                                      ({demoLocked ? '?.??' : m.odds})
                                    </span>
                                    {!demoLocked && m.points !== undefined && m.points > 0 && (
                                      <span className="text-[#FF7A00] text-[10px] font-bold block">
                                        +{m.points} pts
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {demoLocked && (
                                <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/35 backdrop-blur-[1px]">
                                  <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-zinc-900/95 border border-[#FF7A00]/60 text-[10px] font-bold text-white shadow">
                                    <Lock size={11} className="text-[#FF7A00]" />
                                    <span>Verrouillé · Créer un compte</span>
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {hasVipLocked && (
                      <button
                        type="button"
                        onClick={() => (isDemo ? onDemoLockedClick?.() : onGoToVip())}
                        className="w-full py-2 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold rounded-xl shadow"
                      >
                        {isDemo ? 'Créer un compte pour débloquer' : 'Débloquer ce coupon VIP'}
                      </button>
                    )}

                    {/* Action buttons: Partager Image, Copier lien, Copier texte, WhatsApp */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setImageShareCoupon(coupon)}
                        className="py-2 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center space-x-1 transition-all whitespace-nowrap bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white shadow shadow-[#FF2D00]/25 hover:opacity-95"
                      >
                        <ImageIcon size={13} />
                        <span>Image PNG</span>
                      </motion.button>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={() => handleCopyLink(coupon)}
                        className={`py-2 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center space-x-1 transition-all whitespace-nowrap ${
                          isLinkCopied
                            ? 'bg-[#00C853] text-white'
                            : 'bg-zinc-900 border border-zinc-700 text-white hover:border-[#FF7A00]'
                        }`}
                      >
                        {isLinkCopied ? (
                          <>
                            <Check size={13} />
                            <span>Lien copié !</span>
                          </>
                        ) : (
                          <>
                            <Link2 size={13} />
                            <span>Copier lien</span>
                          </>
                        )}
                      </motion.button>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={() => handleCopyCoupon(coupon)}
                        className={`py-2 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center space-x-1 transition-all whitespace-nowrap ${
                          isTextCopied
                            ? 'bg-[#00C853] text-white'
                            : 'bg-zinc-900 border border-zinc-700 text-white hover:bg-zinc-800'
                        }`}
                      >
                        {isTextCopied ? (
                          <>
                            <Check size={13} />
                            <span>Copié !</span>
                          </>
                        ) : (
                          <>
                            <Copy size={13} />
                            <span>Copier</span>
                          </>
                        )}
                      </motion.button>

                      <a
                        href={getWhatsAppShareUrl(coupon)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2 px-2 rounded-xl text-[11px] font-bold bg-[#25D366] text-white flex items-center justify-center space-x-1 shadow-lg shadow-[#25D366]/20 hover:opacity-95 transition-all whitespace-nowrap"
                      >
                        <Share2 size={13} />
                        <span>WhatsApp</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <CouponImageShareModal
            coupon={imageShareCoupon}
            userIsVip={user.isVip}
            authorName={user.name}
            isDemo={isDemo}
            demoUnlockedIds={demoUnlockedIds}
            onClose={() => setImageShareCoupon(null)}
          />
        </div>
      </div>
    </div>
  );
}

