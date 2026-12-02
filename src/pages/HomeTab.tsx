import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  Trophy,
  Lock,
  Target,
  Flame,
  Heart,
  Radio,
  History,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Ticket,
  X,
  PauseCircle,
  Copy,
  Check,
} from 'lucide-react';
import {
  Match,
  Coupon,
  UserProfile,
  formatSportWithEmoji,
  getSportEmoji,
  getMatchBetNumber,
  getCouponNumber,
  isExactScoreMatch,
} from '../types';
import { TeamLogo } from '../components/TeamLogo';
import { LeagueLogo } from '../components/LeagueLogo';
import { MatchCountdown, useSharedNowMs } from '../components/MatchCountdown';
import { LiveFeedMatch, computeMatchTimingState } from '../utils/liveMatchSync';
import { copyToClipboard } from '../utils/couponLink';
import { useToast } from '../components/ToastProvider';
import { FavoriteHeartButton } from '../components/FavoriteHeartButton';
import {
  getDemoUnlockedMatchIds,
  isDemoAccount,
  isMatchDemoLocked,
} from '../utils/demo';
import { motion, AnimatePresence } from 'motion/react';

interface HomeTabProps {
  matches: Match[];
  coupons: Coupon[];
  liveFeed?: LiveFeedMatch[];
  user: UserProfile;
  favoriteMatchIds: string[];
  onToggleFavorite: (matchId: string) => void;
  onSelectMatch: (match: Match) => void;
  onGoToVip: () => void;
  onDemoLockedClick?: () => void;
  onOpenBeSoccerLive?: () => void;
}

const STADIUM_BACKDROPS = [
  {
    src: '/src/assets/images/football_stadium_night_1796045728846.jpg',
    alt: 'Stade de football de nuit',
  },
  {
    src: '/src/assets/images/basketball_arena_night_1796045728588.jpg',
    alt: 'Arène de basketball illuminée',
  },
  {
    src: '/src/assets/images/tennis_court_night_1796047034613.jpg',
    alt: 'Court de tennis de nuit',
  },
  {
    src: '/src/assets/images/boxing_mma_arena_1796047032540.jpg',
    alt: 'Arène de boxe et MMA',
  },
  {
    src: '/src/assets/images/motorsport_f1_night_1796047033125.jpg',
    alt: 'Circuit de Formule 1 de nuit',
  },
  {
    src: '/src/assets/images/ice_hockey_arena_1796047033670.jpg',
    alt: 'Patinoire de hockey sur glace',
  },
  {
    src: '/src/assets/images/rugby_stadium_lights_1796047035359.jpg',
    alt: 'Stade de rugby et football américain',
  },
  {
    src: '/src/assets/images/athletics_track_night_1796047034813.jpg',
    alt: 'Stade d\'athlétisme de nuit',
  },
];

export function HomeTab({
  matches,
  coupons,
  liveFeed,
  user,
  favoriteMatchIds,
  onToggleFavorite,
  onSelectMatch,
  onGoToVip,
  onDemoLockedClick,
  onOpenBeSoccerLive,
}: HomeTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [backdropIndex, setBackdropIndex] = useState(0);
  const [selectedCouponId, setSelectedCouponId] = useState<string | null>(null);
  const [copiedCodeCouponId, setCopiedCodeCouponId] = useState<string | null>(null);
  const exactScoresTrackRef = React.useRef<HTMLDivElement | null>(null);
  const nowMs = useSharedNowMs(true);
  const { showToast } = useToast();

  const getLocalTodayStr = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const todayStr = getLocalTodayStr();
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  const isDemo = isDemoAccount(user);
  const demoUnlockedIds = useMemo(
    () => (isDemo ? getDemoUnlockedMatchIds(matches, todayStr) : new Set<string>()),
    [isDemo, matches, todayStr]
  );

  const shiftDateStr = (baseDateStr: string, offsetDays: number): string => {
    const [y, m, d] = baseDateStr.split('-').map(Number);
    const dateObj = new Date(y, (m || 1) - 1, d || 1);
    dateObj.setDate(dateObj.getDate() + offsetDays);
    const yy = dateObj.getFullYear();
    const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
    const dd = String(dateObj.getDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  };

  const formatShortDayParts = (dateStr: string) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dateObj = new Date(y, (m || 1) - 1, d || 1);
    const weekdays = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
    const months = ['jan.', 'fév.', 'mar.', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
    return {
      weekday: weekdays[dateObj.getDay()],
      dayNum: String(dateObj.getDate()),
      monthShort: months[dateObj.getMonth()],
      year: String(dateObj.getFullYear()),
    };
  };

  const formatDisplayDate = (dateStr: string) => {
    const parts = formatShortDayParts(dateStr);
    if (dateStr === todayStr) return `Aujourd'hui · ${parts.dayNum} ${parts.monthShort}`;
    if (dateStr === shiftDateStr(todayStr, -1)) return `Hier · ${parts.dayNum} ${parts.monthShort}`;
    if (dateStr === shiftDateStr(todayStr, 1)) return `Demain · ${parts.dayNum} ${parts.monthShort}`;
    return `${parts.weekday} ${parts.dayNum} ${parts.monthShort} ${parts.year}`;
  };

  const rollingDays = useMemo(() => {
    return [-3, -2, -1, 0, 1, 2, 3].map((offset) => shiftDateStr(selectedDate, offset));
  }, [selectedDate]);

  const matchDatesSet = useMemo(() => {
    return new Set(matches.map((m) => m.date));
  }, [matches]);

  // Only show today's pending classic matches in "À la Une / Top Matchs" (won/lost, future days & exact-score-only excluded)
  const carouselMatches = matches.filter(
    (m) => m.isCarousel && !isExactScoreMatch(m) && m.status === 'pending' && m.date === todayStr
  );
  const activeCarouselIndex =
    carouselMatches.length > 0 ? carouselIndex % carouselMatches.length : 0;

  useEffect(() => {
    if (carouselMatches.length <= 1) return;
    const interval = setInterval(() => {
      setCarouselIndex((prev) => (prev + 1) % carouselMatches.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [carouselMatches.length]);

  useEffect(() => {
    const bgInterval = setInterval(() => {
      setBackdropIndex((prev) => (prev + 1) % STADIUM_BACKDROPS.length);
    }, 6000);
    return () => clearInterval(bgInterval);
  }, []);

  // Resolve each combiné's matches with latest live statuses/scores from matches
  const resolvedCoupons = useMemo(() => {
    const matchMap = new Map(matches.map((m) => [m.id, m]));
    return coupons.map((c) => ({
      ...c,
      matches: c.matches.map((cm) => matchMap.get(cm.id) || cm),
    }));
  }, [coupons, matches]);

  const selectedCoupon = useMemo(
    () => resolvedCoupons.find((c) => c.id === selectedCouponId) || null,
    [resolvedCoupons, selectedCouponId]
  );

  // Exclude matches that belong to a combiné from individual HomeTab match lists
  const couponMatchIds = useMemo(
    () => new Set(resolvedCoupons.flatMap((c) => c.matches.map((m) => m.id))),
    [resolvedCoupons]
  );

  const matchesSearch = (m: Match) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    if (isMatchDemoLocked(m, isDemo, demoUnlockedIds, todayStr)) return false;
    return (
      m.team1.toLowerCase().includes(q) ||
      m.team2.toLowerCase().includes(q) ||
      m.league.toLowerCase().includes(q) ||
      m.sport.toLowerCase().includes(q) ||
      getMatchBetNumber(m).toLowerCase().includes(q)
    );
  };

  const couponMatchesSearch = (c: Coupon) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    if (c.title.toLowerCase().includes(q)) return true;
    if (c.bookingCode?.toLowerCase().includes(q)) return true;
    if (c.bookmaker?.toLowerCase().includes(q)) return true;
    if (getCouponNumber(c).toLowerCase().includes(q)) return true;
    return c.matches.some((m) => matchesSearch(m));
  };

  const isCouponFinished = (c: Coupon) =>
    c.matches.length > 0 &&
    c.matches.every((m) => m.status === 'won' || m.status === 'lost' || m.date < todayStr);

  const isViewingToday = selectedDate === todayStr;

  // Dedicated Exact Scores Carousel (Scores Exacts uniquement)
  const exactScoreMatches = matches.filter((m) => {
    if (couponMatchIds.has(m.id)) return false;
    if (!isExactScoreMatch(m)) return false;
    if (!matchesSearch(m)) return false;
    if (isViewingToday) {
      return m.date === todayStr && m.status === 'pending';
    }
    return m.date === selectedDate && m.status === 'pending';
  });

  // Standalone classic matches (excluding combiné matches & exact-score-only matches)
  const filteredMatches = matches.filter((m) => {
    if (couponMatchIds.has(m.id)) return false;
    if (isExactScoreMatch(m)) return false;
    if (!matchesSearch(m)) return false;
    if (isViewingToday) {
      return m.date === todayStr && m.status === 'pending';
    }
    return m.date === selectedDate;
  });

  const filteredCoupons = resolvedCoupons.filter((c) => {
    if (!couponMatchesSearch(c)) return false;
    if (c.matches.length === 0) {
      return !c.date || c.date === selectedDate;
    }
    if (isViewingToday) {
      return !isCouponFinished(c) && c.matches.some((m) => m.date === todayStr);
    }
    return c.matches.some((m) => m.date === selectedDate);
  });

  // Matchs Passés: standalone finished/past matches + finished combinés
  const pastMatches = matches.filter(
    (m) =>
      !couponMatchIds.has(m.id) &&
      (m.status === 'won' || m.status === 'lost' || m.date < todayStr) &&
      matchesSearch(m)
  );

  const pastCoupons = resolvedCoupons.filter(
    (c) => couponMatchesSearch(c) && isCouponFinished(c)
  );

  const favoriteMatches = matches.filter(
    (m) => favoriteMatchIds.includes(m.id) && matchesSearch(m)
  );

  const renderMatchCard = (match: Match, keyPrefix: string) => {
    const demoLocked = isMatchDemoLocked(match, isDemo, demoUnlockedIds, todayStr);
    const isLocked = !demoLocked && match.isVip && !user.isVip;
    const isWon = match.status === 'won';
    const isLost = match.status === 'lost';
    const isFavorite = favoriteMatchIds.includes(match.id);
    const timing = computeMatchTimingState(match, nowMs, liveFeed);

    return (
      <motion.div
        key={`${keyPrefix}-${match.id}`}
        whileTap={{ scale: 0.98 }}
        onClick={() => {
          if (demoLocked) {
            setSelectedCouponId(null);
            onDemoLockedClick?.();
          } else if (isLocked) {
            setSelectedCouponId(null);
            onGoToVip();
          } else {
            onSelectMatch(match);
          }
        }}
        className={`p-3.5 rounded-2xl border transition-all cursor-pointer relative overflow-hidden backdrop-blur-md ${
          demoLocked
            ? 'bg-[#121212]/72 border-zinc-700/80'
            : isWon
            ? 'bg-[#00C853]/20 border-[#00C853]'
            : isLost
            ? 'bg-[#FF2D00]/20 border-[#FF2D00]/60'
            : match.isVip
            ? 'bg-[#121212]/68 border-amber-500/45'
            : 'bg-[#121212]/68 border-white/12 hover:border-white/25'
        }`}
      >
        <div className={demoLocked ? 'blur-[7px] select-none pointer-events-none opacity-45' : ''}>
          <div className="flex justify-between items-center text-[10px] mb-2 gap-1.5">
            <div className="flex items-center space-x-1.5 min-w-0 flex-wrap gap-y-1">
              <LeagueLogo
                leagueName={demoLocked ? '' : match.league}
                sport={match.sport}
                size="w-6 h-6"
              />
              <span className="bg-zinc-900/90 text-[#FF7A00] font-bold px-2 py-0.5 rounded-md border border-zinc-800 truncate">
                {formatSportWithEmoji(match.sport)} · {demoLocked ? 'Compétition' : match.league}
              </span>
              <span className="bg-zinc-900/95 border border-zinc-700 text-zinc-300 font-bold px-1.5 py-0.5 rounded-md tabular-nums flex-shrink-0">
                {demoLocked ? 'Nº***********' : `Nº${getMatchBetNumber(match)}`}
              </span>
              {!demoLocked && (isWon || isLost) && (
                <span className="bg-zinc-800 border border-zinc-600 text-white font-bold px-1.5 py-0.5 rounded-md uppercase flex-shrink-0">
                  Fin
                </span>
              )}
              {!demoLocked && timing.isHalfTime && match.status === 'pending' && (
                <span className="bg-amber-500/20 border border-amber-500/50 text-amber-300 font-black px-1.5 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0">
                  <PauseCircle size={9} />
                  <span>Half-time</span>
                </span>
              )}
              {!demoLocked && timing.isLiveNow && !timing.isHalfTime && match.status === 'pending' && (
                <span className="bg-[#FF2D00]/20 border border-[#FF2D00]/50 text-[#FF2D00] font-bold px-1.5 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0">
                  <Radio size={9} className="animate-pulse" />
                  <span>EN DIRECT</span>
                </span>
              )}
              {!demoLocked && !timing.isLiveNow && match.isPreMatch && match.status === 'pending' && (
                <span className="bg-zinc-800/90 text-zinc-300 font-semibold px-1.5 py-0.5 rounded-md flex-shrink-0">
                  Avant-match
                </span>
              )}
            </div>
            <div className="flex items-center space-x-2 flex-shrink-0">
              {match.isVip && (
                <span className="bg-amber-500/20 text-amber-400 font-bold px-1.5 py-0.5 rounded flex items-center space-x-1">
                  <Lock size={10} />
                  <span>VIP</span>
                </span>
              )}
              <MatchCountdown
                match={match}
                liveFeed={liveFeed}
                demoLocked={demoLocked}
                className="text-[#A0A0A0] font-medium"
              />
              {!demoLocked && (
                <FavoriteHeartButton
                  isFavorite={isFavorite}
                  onToggle={() => onToggleFavorite(match.id)}
                  size={15}
                />
              )}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5 w-2/5">
              <TeamLogo teamName={demoLocked ? 'WD' : match.team1} size="w-8 h-8" />
              <span className="text-xs font-bold text-white truncate">
                {demoLocked ? 'Équipe Domicile' : match.team1}
              </span>
            </div>

            <div className="text-center w-1/5">
              <span className="text-[10px] text-[#A0A0A0] block font-bold">
                {demoLocked
                  ? 'PRONO'
                  : match.prediction
                  ? 'PRONO'
                  : isExactScoreMatch(match)
                  ? 'SCORE EXACT'
                  : 'VS'}
              </span>
              <div
                className={`inline-block px-2 py-0.5 rounded-lg text-xs font-black tabular-nums max-w-full truncate ${
                  demoLocked
                    ? 'bg-zinc-800 text-zinc-400'
                    : isWon
                    ? 'bg-[#00C853] text-white'
                    : isLost
                    ? 'bg-[#FF2D00] text-white'
                    : isLocked
                    ? 'bg-zinc-800 text-amber-400'
                    : 'bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white'
                }`}
              >
                {demoLocked ? '?-?' : isLocked ? '🔒' : match.prediction || match.score}
              </div>
              {!demoLocked && !isLocked && timing.liveScore && timing.isLiveNow && match.status === 'pending' && (
                <span className="text-[9px] text-[#00C853] font-black block mt-0.5 tabular-nums">
                  Direct : {timing.liveScore}
                </span>
              )}
              {!demoLocked && !isLocked && match.prediction && match.score && match.score !== match.prediction && match.score !== 'À venir' && (
                <span className="text-[9px] text-zinc-300 font-semibold block mt-0.5 tabular-nums">
                  {match.isPreMatch && match.status === 'pending' ? `Score exact : ${match.score}` : match.score}
                </span>
              )}
            </div>

            <div className="flex items-center justify-end space-x-2.5 w-2/5">
              <span className="text-xs font-bold text-white truncate text-right">
                {demoLocked ? 'Équipe Ext.' : match.team2}
              </span>
              <TeamLogo teamName={demoLocked ? 'WD' : match.team2} size="w-8 h-8" />
            </div>
          </div>

          <div className="flex justify-between items-center mt-3 pt-2 border-t border-zinc-800/60 text-[11px]">
            <div className="flex items-center space-x-2.5 text-[#A0A0A0] tabular-nums">
              <span>
                Cote: <span className="text-white font-bold">{demoLocked ? '?.??' : match.odds}</span>
              </span>
              {!demoLocked && match.points !== undefined && match.points > 0 && (
                <span className="text-[#FF7A00] font-bold">{match.points} pts</span>
              )}
            </div>
            {demoLocked ? (
              <span className="text-[#FF7A00] font-bold text-[10px]">Verrouillé</span>
            ) : isWon ? (
              <span className="text-[#00C853] font-bold text-[10px]">✅ GAGNÉ</span>
            ) : isLost ? (
              <span className="text-[#FF2D00] font-bold text-[10px]">❌ PERDU</span>
            ) : (
              <div className="text-[#00C853] font-semibold text-[10px] tabular-nums">
                {match.confidence}% Confiance
              </div>
            )}
          </div>
        </div>

        {demoLocked && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/35 backdrop-blur-[2px] p-3 text-center">
            <div className="w-9 h-9 rounded-full bg-zinc-900/95 border border-[#FF7A00]/60 flex items-center justify-center text-[#FF7A00] shadow-lg mb-1.5">
              <Lock size={16} />
            </div>
            <p className="text-xs font-extrabold text-white drop-shadow">
              Pronostic verrouillé
            </p>
            <p className="text-[10px] text-zinc-200 font-medium mt-0.5">
              Créez un compte pour débloquer ce match
            </p>
          </div>
        )}
      </motion.div>
    );
  };

  const renderCouponCard = (coupon: Coupon, keyPrefix: string) => {
    const isCodeOnly = coupon.matches.length === 0;
    const allDemoLocked =
      isDemo &&
      (isCodeOnly ||
        coupon.matches.every((m) => isMatchDemoLocked(m, isDemo, demoUnlockedIds, todayStr)));
    const hasVip = Boolean(coupon.isVip) || coupon.matches.some((m) => m.isVip);
    const hasVipLocked = hasVip && !user.isVip;
    const hasLive = coupon.matches.some(
      (m) => computeMatchTimingState(m, nowMs, liveFeed).isLiveNow && m.status === 'pending'
    );
    const allWon = coupon.matches.length > 0 && coupon.matches.every((m) => m.status === 'won');
    const hasLost = coupon.matches.some((m) => m.status === 'lost');
    const totalPts =
      coupon.totalPoints ?? coupon.matches.reduce((sum, m) => sum + (Number(m.points) || 0), 0);
    const uniqueSportEmojis = Array.from(
      new Set(coupon.matches.map((m) => getSportEmoji(m.sport)))
    ).slice(0, 4);
    const isCodeCopied = copiedCodeCouponId === coupon.id;

    return (
      <motion.div
        key={`${keyPrefix}-coupon-${coupon.id}`}
        whileTap={{ scale: 0.98 }}
        onClick={() => {
          if (allDemoLocked) {
            onDemoLockedClick?.();
          } else {
            setSelectedCouponId(coupon.id);
          }
        }}
        className={`p-3.5 rounded-2xl border transition-all cursor-pointer relative overflow-hidden backdrop-blur-md ${
          allDemoLocked
            ? 'bg-[#121212]/72 border-zinc-700/80'
            : allWon
            ? 'bg-[#00C853]/20 border-[#00C853]'
            : hasLost
            ? 'bg-[#FF2D00]/20 border-[#FF2D00]/60'
            : hasVip
            ? 'bg-[#121212]/72 border-amber-500/50 hover:border-amber-400'
            : 'bg-[#121212]/72 border-[#FF7A00]/45 hover:border-[#FF7A00]'
        }`}
      >
        <div className={allDemoLocked ? 'blur-[7px] select-none pointer-events-none opacity-45' : ''}>
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center space-x-1.5 min-w-0 flex-wrap gap-y-1">
              <span className="bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white font-black text-[10px] px-2 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0">
                <Ticket size={11} />
                <span>{isCodeOnly ? coupon.bookmaker || 'CODE PARI' : 'COMBINÉ'}</span>
              </span>
              <span className="bg-zinc-950/90 border border-[#FF7A00]/40 text-[#FF7A00] font-bold text-[10px] px-2 py-0.5 rounded-md tabular-nums flex-shrink-0">
                {allDemoLocked ? 'Coupon Nº***********' : `Coupon Nº${getCouponNumber(coupon)}`}
              </span>
              {!isCodeOnly && (
                <span className="bg-zinc-900/90 border border-zinc-700 text-zinc-200 font-bold text-[10px] px-2 py-0.5 rounded-md tabular-nums">
                  {coupon.matches.length} match{coupon.matches.length > 1 ? 's' : ''}
                </span>
              )}
              {hasLive && (
                <span className="bg-[#FF2D00]/20 border border-[#FF2D00]/50 text-[#FF2D00] font-bold px-1.5 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0 text-[10px]">
                  <Radio size={9} className="animate-pulse" />
                  <span>EN DIRECT</span>
                </span>
              )}
              {hasVip && (
                <span className="bg-amber-500/20 text-amber-400 font-bold px-1.5 py-0.5 rounded-md text-[10px]">
                  VIP
                </span>
              )}
            </div>
            <span className="text-[11px] text-[#A0A0A0] flex-shrink-0">
              {uniqueSportEmojis.join(' ')}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 py-1">
            <div className="min-w-0 flex-1">
              <h4 className="text-sm font-black text-white truncate">{coupon.title}</h4>
              {coupon.bookingCode && !allDemoLocked ? (
                <div className="flex items-center space-x-2 mt-1">
                  <span className="text-xs font-mono font-black tracking-wider text-[#FF7A00] bg-zinc-950/90 border border-[#FF7A00]/40 px-2 py-0.5 rounded-md">
                    {hasVipLocked ? '••••••' : coupon.bookingCode}
                  </span>
                  {coupon.description && (
                    <span className="text-[10px] text-zinc-300 truncate">{coupon.description}</span>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-zinc-300 mt-0.5">
                  Appuyez pour afficher les {coupon.matches.length} matchs du combiné
                </p>
              )}
            </div>

            {coupon.bookingCode && !allDemoLocked && !hasVipLocked ? (
              <button
                type="button"
                onClick={async (e) => {
                  e.stopPropagation();
                  await copyToClipboard(coupon.bookingCode!);
                  setCopiedCodeCouponId(coupon.id);
                  showToast({
                    title: 'Code de pari copié !',
                    message: `${coupon.bookmaker ? `${coupon.bookmaker} · ` : ''}${coupon.bookingCode}`,
                    type: 'success',
                    duration: 2400,
                  });
                  setTimeout(() => setCopiedCodeCouponId(null), 2000);
                }}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center space-x-1 flex-shrink-0 transition-colors ${
                  isCodeCopied
                    ? 'bg-[#00C853] text-white'
                    : 'bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white shadow'
                }`}
              >
                {isCodeCopied ? <Check size={12} /> : <Copy size={12} />}
                <span>{isCodeCopied ? 'Copié' : 'Copier'}</span>
              </button>
            ) : (
              <div className="w-8 h-8 rounded-xl bg-zinc-900/90 border border-zinc-700 flex items-center justify-center text-[#FF7A00] flex-shrink-0">
                <ChevronRight size={16} />
              </div>
            )}
          </div>

          <div className="flex justify-between items-center mt-2.5 pt-2 border-t border-zinc-800/70 text-[11px] tabular-nums">
            <div className="flex items-center space-x-2.5 text-[#A0A0A0]">
              <span>
                Cote totale :{' '}
                <span className="text-white font-black">{allDemoLocked ? '?.??' : coupon.totalOdds}</span>
              </span>
              {!allDemoLocked && totalPts > 0 && (
                <span className="text-[#FF7A00] font-bold">{totalPts} pts</span>
              )}
            </div>
            {allWon ? (
              <span className="text-[#00C853] font-bold text-[10px]">✅ GAGNÉ</span>
            ) : hasLost ? (
              <span className="text-[#FF2D00] font-bold text-[10px]">❌ PERDU</span>
            ) : (
              <span className="text-[#FF7A00] font-bold text-[10px]">
                {isCodeOnly ? 'Voir le code →' : 'Voir les cartes →'}
              </span>
            )}
          </div>
        </div>

        {allDemoLocked && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/35 backdrop-blur-[2px] p-3 text-center">
            <div className="w-9 h-9 rounded-full bg-zinc-900/95 border border-[#FF7A00]/60 flex items-center justify-center text-[#FF7A00] shadow-lg mb-1.5">
              <Lock size={16} />
            </div>
            <p className="text-xs font-extrabold text-white drop-shadow">Coupon verrouillé</p>
            <p className="text-[10px] text-zinc-200 font-medium mt-0.5">
              Créez un compte pour voir ce coupon
            </p>
          </div>
        )}
      </motion.div>
    );
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Aesthetic Stadium Background Layer */}
      <div className="absolute inset-0 w-full h-full pointer-events-none z-0 overflow-hidden">
        <AnimatePresence mode="sync">
          <motion.img
            key={STADIUM_BACKDROPS[backdropIndex].src}
            src={STADIUM_BACKDROPS[backdropIndex].src}
            alt={STADIUM_BACKDROPS[backdropIndex].alt}
            referrerPolicy="no-referrer"
            initial={{ opacity: 0, scale: 1.06 }}
            animate={{ opacity: 0.92, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.6, ease: 'easeInOut' }}
            className="absolute inset-0 w-full h-full object-cover"
          />
        </AnimatePresence>
        {/* Light atmospheric scrim preserving vivid stadium lights & crisp text contrast */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#0A0A0A]/50 via-[#0A0A0A]/20 to-[#0A0A0A]/75" />
      </div>

      {/* Scrollable Foreground Content */}
      <div className="relative z-10 h-full w-full overflow-y-auto overscroll-y-contain scrollbar-none">
        <div className="pb-24 pt-3 px-4 sm:px-6 w-full space-y-5">
        {/* Greeting */}
        <div className="flex justify-between items-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
          <div>
            <p className="text-xs text-zinc-200">Bonjour 👋</p>
            <h2 className="text-lg font-bold text-white">{user.name || 'Parieur Pro'}</h2>
          </div>
          <button
            type="button"
            onClick={() => onOpenBeSoccerLive?.()}
            className="flex items-center space-x-1.5 bg-zinc-900/75 backdrop-blur-md border border-white/15 hover:border-[#FF2D00]/60 px-3 py-1.5 rounded-xl transition-colors"
          >
            <Flame size={14} className="text-[#FF2D00]" />
            <span className="text-xs font-bold text-white">WinDay Live</span>
            {liveFeed && liveFeed.some((f) => f.state === 'in') && (
              <span className="w-2 h-2 rounded-full bg-[#FF2D00] animate-ping" />
            )}
          </button>
        </div>

        {/* Search Bar */}
        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-3 text-zinc-300" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher un match, une équipe..."
            className="w-full bg-[#121212]/70 backdrop-blur-md border border-white/15 rounded-2xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-zinc-300 focus:border-[#FF2D00] outline-none shadow-inner"
          />
        </div>

        {/* Date Calendar Selector */}
        <div className="bg-[#121212]/72 backdrop-blur-md border border-white/15 rounded-2xl p-3 space-y-2.5 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center space-x-2 min-w-0">
              <Calendar size={15} className="text-[#FF7A00] flex-shrink-0" />
              <span className="text-xs font-bold text-white truncate">
                {formatDisplayDate(selectedDate)}
              </span>
            </div>

            <div className="flex items-center space-x-1.5 flex-shrink-0">
              {!isViewingToday && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayStr)}
                  className="px-2 py-1 rounded-lg bg-[#FF7A00]/20 border border-[#FF7A00]/40 text-[#FF7A00] text-[10px] font-bold hover:bg-[#FF7A00]/30 transition-colors"
                >
                  Auj.
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedDate(shiftDateStr(selectedDate, -1))}
                aria-label="Jour précédent"
                className="p-1.5 rounded-lg bg-zinc-900/90 border border-zinc-700/80 text-zinc-300 hover:text-white hover:border-[#FF7A00] transition-colors"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(shiftDateStr(selectedDate, 1))}
                aria-label="Jour suivant"
                className="p-1.5 rounded-lg bg-zinc-900/90 border border-zinc-700/80 text-zinc-300 hover:text-white hover:border-[#FF7A00] transition-colors"
              >
                <ChevronRight size={14} />
              </button>
              <div className="relative">
                <button
                  type="button"
                  className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-[10px] font-bold flex items-center space-x-1 shadow"
                >
                  <Calendar size={12} />
                  <span>Calendrier</span>
                </button>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    if (e.target.value) setSelectedDate(e.target.value);
                  }}
                  aria-label="Choisir une date dans le calendrier"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {rollingDays.map((dayStr) => {
              const parts = formatShortDayParts(dayStr);
              const isSelected = dayStr === selectedDate;
              const isToday = dayStr === todayStr;
              const hasMatches = matchDatesSet.has(dayStr);

              return (
                <button
                  key={dayStr}
                  type="button"
                  onClick={() => setSelectedDate(dayStr)}
                  className={`py-1.5 px-1 rounded-xl border text-center transition-all relative flex flex-col items-center justify-center ${
                    isSelected
                      ? 'bg-gradient-to-b from-[#FF2D00] to-[#FF7A00] border-transparent text-white shadow-md shadow-[#FF2D00]/30'
                      : isToday
                      ? 'bg-zinc-900/95 border-[#FF7A00]/50 text-white'
                      : 'bg-zinc-900/70 border-zinc-800/90 text-zinc-300 hover:border-zinc-600'
                  }`}
                >
                  <span
                    className={`text-[9px] uppercase font-bold ${
                      isSelected ? 'text-white/90' : 'text-[#A0A0A0]'
                    }`}
                  >
                    {isToday ? 'Auj' : parts.weekday}
                  </span>
                  <span className="text-xs font-black tabular-nums leading-tight mt-0.5">
                    {parts.dayNum}
                  </span>
                  {hasMatches && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                        isSelected ? 'bg-white' : 'bg-[#FF7A00]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Carousel Section */}
        {carouselMatches.length > 0 && searchQuery === '' && isViewingToday && (
          <div className="space-y-2.5">
            <div className="flex justify-between items-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
              <h3 className="text-xs font-bold text-zinc-200 uppercase tracking-wider flex items-center space-x-1.5">
                <Trophy size={14} className="text-[#FF7A00]" />
                <span>À la Une / Top Matchs</span>
              </h3>
              <span className="text-[10px] text-[#FF7A00] font-semibold tabular-nums">
                {activeCarouselIndex + 1} / {carouselMatches.length}
              </span>
            </div>

            <div className="relative overflow-hidden rounded-2xl p-[1px] bg-gradient-to-r from-[#FF2D00] to-[#FF7A00]">
              <div className="bg-[#121212]/75 backdrop-blur-md rounded-2xl p-4 relative">
                {(() => {
                  const match = carouselMatches[activeCarouselIndex] || carouselMatches[0];
                  const demoLocked = isMatchDemoLocked(match, isDemo, demoUnlockedIds, todayStr);
                  const isLocked = !demoLocked && match.isVip && !user.isVip;
                  const isFavorite = favoriteMatchIds.includes(match.id);
                  const timing = computeMatchTimingState(match, nowMs, liveFeed);

                  return (
                    <motion.div
                      key={match.id}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => {
                        if (demoLocked) {
                          onDemoLockedClick?.();
                        } else if (isLocked) {
                          onGoToVip();
                        } else {
                          onSelectMatch(match);
                        }
                      }}
                      className="cursor-pointer space-y-3 relative"
                    >
                      <div className={demoLocked ? 'blur-[7px] select-none pointer-events-none opacity-45 space-y-3' : 'space-y-3'}>
                        <div className="flex justify-between items-start text-[11px] gap-2">
                          <div className="flex items-center space-x-2.5 min-w-0">
                            <LeagueLogo
                              leagueName={demoLocked ? '' : match.league}
                              sport={match.sport}
                              size="w-14 h-14"
                              className="!rounded-2xl !p-1.5 shadow-lg text-2xl"
                            />
                            <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                              <span className="bg-zinc-800 text-[#FF7A00] font-bold px-2 py-0.5 rounded-lg truncate">
                                {formatSportWithEmoji(match.sport)} · {demoLocked ? 'Compétition' : match.league}
                              </span>
                              <span className="bg-zinc-900 border border-zinc-700 text-zinc-300 font-bold px-1.5 py-0.5 rounded-md tabular-nums flex-shrink-0 text-[10px]">
                                {demoLocked ? 'Nº***********' : `Nº${getMatchBetNumber(match)}`}
                              </span>
                              {!demoLocked && timing.isHalfTime && (
                                <span className="bg-amber-500/20 border border-amber-500/50 text-amber-300 font-black px-1.5 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0 text-[10px]">
                                  <PauseCircle size={9} />
                                  <span>Half-time</span>
                                </span>
                              )}
                              {!demoLocked && timing.isLiveNow && !timing.isHalfTime && (
                                <span className="bg-[#FF2D00]/20 border border-[#FF2D00]/50 text-[#FF2D00] font-bold px-1.5 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0 text-[10px]">
                                  <Radio size={9} className="animate-pulse" />
                                  <span>EN DIRECT</span>
                                </span>
                              )}
                              {!demoLocked && !timing.isLiveNow && match.isPreMatch && (
                                <span className="bg-zinc-800 text-zinc-300 font-semibold px-1.5 py-0.5 rounded-md flex-shrink-0 text-[10px]">
                                  Avant-match
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center space-x-2 flex-shrink-0 pt-0.5">
                            <MatchCountdown
                              match={match}
                              liveFeed={liveFeed}
                              demoLocked={demoLocked}
                              className="text-[#A0A0A0] font-medium"
                            />
                            {!demoLocked && (
                              <FavoriteHeartButton
                                isFavorite={isFavorite}
                                onToggle={() => onToggleFavorite(match.id)}
                                size={16}
                                className="p-1.5 -m-1 rounded-full hover:bg-zinc-800 transition-colors"
                              />
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between py-2">
                          {/* Team 1 */}
                          <div className="flex flex-col items-center space-y-1.5 w-1/3">
                            <TeamLogo teamName={demoLocked ? 'WD' : match.team1} size="w-12 h-12" />
                            <span className="text-xs font-bold text-white text-center truncate w-full">
                              {demoLocked ? 'Équipe 1' : match.team1}
                            </span>
                          </div>

                          {/* VS & Score */}
                          <div className="flex flex-col items-center justify-center w-1/3">
                            <span className="text-[10px] text-[#A0A0A0] uppercase font-bold mb-1">
                              {demoLocked
                                ? 'PRONO'
                                : match.prediction
                                ? 'PRONO'
                                : match.isPreMatch && match.score && match.score !== 'À venir'
                                ? 'SCORE EXACT'
                                : 'VS'}
                            </span>
                            <div className="bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white px-3 py-1 rounded-xl font-black text-sm shadow-md shadow-[#FF2D00]/30 tabular-nums max-w-full truncate">
                              {demoLocked ? '?-?' : isLocked ? '🔒 VIP' : match.prediction || match.score}
                            </div>
                            {!demoLocked && !isLocked && match.prediction && match.score && match.score !== match.prediction && match.score !== 'À venir' && (
                              <span className="text-[10px] text-zinc-300 font-semibold mt-1 tabular-nums">
                                {match.isPreMatch ? 'Score exact' : 'Score'} : {match.score}
                              </span>
                            )}
                          </div>

                          {/* Team 2 */}
                          <div className="flex flex-col items-center space-y-1.5 w-1/3">
                            <TeamLogo teamName={demoLocked ? 'WD' : match.team2} size="w-12 h-12" />
                            <span className="text-xs font-bold text-white text-center truncate w-full">
                              {demoLocked ? 'Équipe 2' : match.team2}
                            </span>
                          </div>
                        </div>

                        <div className="flex justify-between items-center pt-2 border-t border-zinc-800/80 text-xs">
                          <div className="flex items-center space-x-2.5 tabular-nums">
                            <span>
                              <span className="text-[#A0A0A0]">Cote:</span>{' '}
                              <span className="text-white font-bold">{demoLocked ? '?.??' : match.odds}</span>
                            </span>
                            {!demoLocked && match.points !== undefined && match.points > 0 && (
                              <span className="text-[#FF7A00] font-bold">{match.points} pts</span>
                            )}
                          </div>
                          <div className="flex items-center space-x-1.5 tabular-nums">
                            <Target size={14} className="text-[#00C853]" />
                            <span className="text-[#00C853] font-bold">
                              {demoLocked ? '--%' : `${match.confidence}%`} Confiance
                            </span>
                          </div>
                        </div>
                      </div>

                      {demoLocked && (
                        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/35 backdrop-blur-[2px] rounded-xl p-4 text-center">
                          <div className="w-10 h-10 rounded-full bg-zinc-900/95 border border-[#FF7A00]/60 flex items-center justify-center text-[#FF7A00] shadow-lg mb-1.5">
                            <Lock size={18} />
                          </div>
                          <p className="text-xs font-extrabold text-white">Pronostic verrouillé</p>
                          <p className="text-[10px] text-zinc-200 font-medium mt-0.5">
                            Créez un compte pour débloquer tous les matchs à la une
                          </p>
                        </div>
                      )}
                    </motion.div>
                  );
                })()}
              </div>
            </div>
          </div>
        )}

        {/* Colonne Carrousel Scores Exacts uniquement */}
        <div className="space-y-2.5">
          <div className="flex justify-between items-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            <h3 className="text-xs font-bold text-zinc-200 uppercase tracking-wider flex items-center space-x-1.5">
              <Target size={14} className="text-[#FF7A00]" />
              <span>Scores Exacts ({exactScoreMatches.length})</span>
            </h3>
            {exactScoreMatches.length > 1 && (
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  aria-label="Score exact précédent"
                  onClick={() =>
                    exactScoresTrackRef.current?.scrollBy({ left: -280, behavior: 'smooth' })
                  }
                  className="p-1 rounded-lg bg-zinc-900/85 border border-zinc-700/80 text-zinc-300 hover:text-white hover:border-[#FF7A00] transition-colors"
                >
                  <ChevronLeft size={13} />
                </button>
                <button
                  type="button"
                  aria-label="Score exact suivant"
                  onClick={() =>
                    exactScoresTrackRef.current?.scrollBy({ left: 280, behavior: 'smooth' })
                  }
                  className="p-1 rounded-lg bg-zinc-900/85 border border-zinc-700/80 text-zinc-300 hover:text-white hover:border-[#FF7A00] transition-colors"
                >
                  <ChevronRight size={13} />
                </button>
              </div>
            )}
          </div>

          {exactScoreMatches.length === 0 ? (
            <div className="bg-[#121212]/65 backdrop-blur-md border border-white/12 rounded-2xl p-4 flex items-center space-x-3">
              <div className="w-9 h-9 rounded-xl bg-zinc-900/85 border border-zinc-800 flex items-center justify-center flex-shrink-0">
                <Target size={16} className="text-[#FF7A00]" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Aucun score exact publié</p>
                <p className="text-[11px] text-zinc-300">
                  Les matchs publiés en Score Exact uniquement défileront ici.
                </p>
              </div>
            </div>
          ) : (
            <div
              ref={exactScoresTrackRef}
              data-no-tab-swipe="true"
              className="flex space-x-3 overflow-x-auto snap-x snap-mandatory pb-1 scrollbar-none"
            >
              {exactScoreMatches.map((match) => {
                const demoLocked = isMatchDemoLocked(match, isDemo, demoUnlockedIds, todayStr);
                const isLocked = !demoLocked && match.isVip && !user.isVip;
                const isFavorite = favoriteMatchIds.includes(match.id);

                return (
                  <motion.div
                    key={`exact-carousel-${match.id}`}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      if (demoLocked) {
                        onDemoLockedClick?.();
                      } else if (isLocked) {
                        onGoToVip();
                      } else {
                        onSelectMatch(match);
                      }
                    }}
                    className={`w-[84%] sm:w-[320px] flex-shrink-0 snap-start rounded-2xl p-[1px] cursor-pointer ${
                      demoLocked
                        ? 'bg-zinc-700/70'
                        : match.isVip
                        ? 'bg-gradient-to-r from-amber-500/80 to-[#FF7A00]'
                        : 'bg-gradient-to-r from-[#FF2D00] to-[#FF7A00]'
                    }`}
                  >
                    <div className="bg-[#121212]/82 backdrop-blur-md rounded-2xl p-3.5 h-full relative overflow-hidden">
                      <div className={demoLocked ? 'blur-[7px] select-none pointer-events-none opacity-45 space-y-2.5' : 'space-y-2.5'}>
                        <div className="flex items-center justify-between gap-1.5 text-[10px]">
                          <div className="flex items-center space-x-1.5 min-w-0">
                            <LeagueLogo
                              leagueName={demoLocked ? '' : match.league}
                              sport={match.sport}
                              size="w-6 h-6"
                            />
                            <span className="bg-zinc-900 text-[#FF7A00] font-bold px-2 py-0.5 rounded-md border border-zinc-800 truncate">
                              {formatSportWithEmoji(match.sport)} · {demoLocked ? 'Compétition' : match.league}
                            </span>
                            {match.isVip && (
                              <span className="bg-amber-500/20 text-amber-400 font-bold px-1.5 py-0.5 rounded flex items-center space-x-0.5 flex-shrink-0">
                                <Lock size={9} />
                                <span>VIP</span>
                              </span>
                            )}
                          </div>
                          {!demoLocked && (
                            <FavoriteHeartButton
                              isFavorite={isFavorite}
                              onToggle={() => onToggleFavorite(match.id)}
                              size={15}
                            />
                          )}
                        </div>

                        <div className="flex items-center justify-between text-[10px]">
                          <span className="bg-zinc-900/95 border border-zinc-700 text-zinc-300 font-bold px-1.5 py-0.5 rounded-md tabular-nums">
                            {demoLocked ? 'Nº***********' : `Nº${getMatchBetNumber(match)}`}
                          </span>
                          <MatchCountdown
                            match={match}
                            liveFeed={liveFeed}
                            demoLocked={demoLocked}
                            className="text-[#A0A0A0] font-medium"
                          />
                        </div>

                        <div className="flex items-center justify-between pt-0.5">
                          <div className="flex flex-col items-center space-y-1 w-[34%]">
                            <TeamLogo teamName={demoLocked ? 'WD' : match.team1} size="w-9 h-9" />
                            <span className="text-[11px] font-bold text-white text-center truncate w-full">
                              {demoLocked ? 'Équipe 1' : match.team1}
                            </span>
                          </div>

                          <div className="flex flex-col items-center justify-center w-[32%]">
                            <span className="text-[9px] text-[#FF7A00] uppercase font-black tracking-wider mb-1">
                              SCORE EXACT
                            </span>
                            <div className="bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white px-3 py-1 rounded-xl font-black text-sm shadow-md shadow-[#FF2D00]/30 tabular-nums">
                              {demoLocked ? '?-?' : isLocked ? '🔒 VIP' : match.score}
                            </div>
                          </div>

                          <div className="flex flex-col items-center space-y-1 w-[34%]">
                            <TeamLogo teamName={demoLocked ? 'WD' : match.team2} size="w-9 h-9" />
                            <span className="text-[11px] font-bold text-white text-center truncate w-full">
                              {demoLocked ? 'Équipe 2' : match.team2}
                            </span>
                          </div>
                        </div>

                        <div className="flex justify-between items-center pt-2 border-t border-zinc-800/70 text-[11px] tabular-nums">
                          <div className="flex items-center space-x-2 text-[#A0A0A0]">
                            <span>
                              Cote: <span className="text-white font-bold">{demoLocked ? '?.??' : match.odds}</span>
                            </span>
                            {!demoLocked && match.points !== undefined && match.points > 0 && (
                              <span className="text-[#FF7A00] font-bold">{match.points} pts</span>
                            )}
                          </div>
                          <span className="text-[#00C853] font-bold text-[10px]">
                            {demoLocked ? '--%' : `${match.confidence}%`} Confiance
                          </span>
                        </div>
                      </div>

                      {demoLocked && (
                        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/35 backdrop-blur-[2px] p-3 text-center">
                          <div className="w-8 h-8 rounded-full bg-zinc-900/95 border border-[#FF7A00]/60 flex items-center justify-center text-[#FF7A00] shadow-lg mb-1">
                            <Lock size={15} />
                          </div>
                          <p className="text-xs font-extrabold text-white">Score exact verrouillé</p>
                          <p className="text-[10px] text-zinc-200 mt-0.5">Créez un compte pour débloquer</p>
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>

        {/* Mes Favoris Section */}
        <div className="space-y-3">
          <div className="flex justify-between items-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            <h3 className="text-xs font-bold text-zinc-200 uppercase tracking-wider flex items-center space-x-1.5">
              <Heart size={14} className="text-[#FF2D00] fill-[#FF2D00]" />
              <span>Mes Favoris ({favoriteMatches.length})</span>
            </h3>
          </div>

          {favoriteMatches.length === 0 ? (
            <div className="bg-[#121212]/65 backdrop-blur-md border border-white/12 rounded-2xl p-4 flex items-center space-x-3">
              <div className="w-9 h-9 rounded-xl bg-zinc-900/85 border border-zinc-800 flex items-center justify-center flex-shrink-0">
                <Heart size={16} className="text-[#FF2D00]" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Aucun match en favori</p>
                <p className="text-[11px] text-zinc-300">
                  Appuyez sur le cœur d'un match pour le sauvegarder ici.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {favoriteMatches.map((match) => renderMatchCard(match, 'fav'))}
            </div>
          )}
        </div>

        {/* Matchs du Jour / Date Filtrée Section */}
        <div className="space-y-3">
          <div className="flex justify-between items-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            <h3 className="text-xs font-bold text-zinc-200 uppercase tracking-wider flex items-center space-x-1.5">
              <Trophy size={14} className="text-[#FF2D00]" />
              <span>
                {isViewingToday
                  ? `Matchs du Jour (${filteredCoupons.length + filteredMatches.length})`
                  : selectedDate > todayStr
                  ? `À venir · ${formatDisplayDate(selectedDate)} (${filteredCoupons.length + filteredMatches.length})`
                  : `Pronostics · ${formatDisplayDate(selectedDate)} (${filteredCoupons.length + filteredMatches.length})`}
              </span>
            </h3>
          </div>

          {filteredCoupons.length === 0 && filteredMatches.length === 0 ? (
            <div className="bg-[#121212]/65 backdrop-blur-md border border-white/12 rounded-2xl p-8 text-center space-y-3">
              <Trophy size={36} className="mx-auto text-zinc-400" />
              <p className="text-sm font-bold text-white">
                {isViewingToday
                  ? exactScoreMatches.length > 0
                    ? 'Aucun pronostic classique pour le moment'
                    : 'Aucun match pour le moment'
                  : `Aucun pronostic pour le ${formatDisplayDate(selectedDate)}`}
              </p>
              <p className="text-xs text-zinc-300">
                {isViewingToday
                  ? "Les pronostics du jour seront publiés très prochainement par l'Admin."
                  : 'Sélectionnez une autre date dans le calendrier pour voir les matchs passés ou à venir.'}
              </p>
              {!isViewingToday && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayStr)}
                  className="mt-1 px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold shadow"
                >
                  Revenir à aujourd'hui
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredCoupons.map((coupon) => renderCouponCard(coupon, 'day'))}
              {filteredMatches.map((match) => renderMatchCard(match, 'day'))}
            </div>
          )}
        </div>

        {/* Matchs Passés Section */}
        <div className="space-y-3">
          <div className="flex justify-between items-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            <h3 className="text-xs font-bold text-zinc-200 uppercase tracking-wider flex items-center space-x-1.5">
              <History size={14} className="text-[#FF7A00]" />
              <span>Matchs Passés ({pastCoupons.length + pastMatches.length})</span>
            </h3>
          </div>

          {pastCoupons.length === 0 && pastMatches.length === 0 ? (
            <div className="bg-[#121212]/65 backdrop-blur-md border border-white/12 rounded-2xl p-4 flex items-center space-x-3">
              <div className="w-9 h-9 rounded-xl bg-zinc-900/85 border border-zinc-800 flex items-center justify-center flex-shrink-0">
                <History size={16} className="text-[#FF7A00]" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Aucun match passé</p>
                <p className="text-[11px] text-zinc-300">
                  Les matchs déclarés gagnés ou perdus (Fin) s'affichent automatiquement ici.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {pastCoupons.map((coupon) => renderCouponCard(coupon, 'past'))}
              {pastMatches.map((match) => renderMatchCard(match, 'past'))}
            </div>
          )}
        </div>
      </div>
    </div>

    {/* Combiné Matches Modal (opens when tapping a Combiné card on Home) */}
    {selectedCoupon &&
      createPortal(
        <div
          className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedCouponId(null)}
        >
          <motion.div
            initial={{ y: 36, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 36, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#141414] border border-zinc-800 w-full max-w-lg rounded-t-3xl sm:rounded-3xl max-h-[88dvh] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="h-1 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] flex-shrink-0" />
            <div className="p-4 border-b border-zinc-800 bg-[#1A1A1A] flex items-center justify-between gap-3 flex-shrink-0">
              <div className="flex items-center space-x-2.5 min-w-0">
                <div className="p-2 rounded-xl bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white flex-shrink-0">
                  <Ticket size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center space-x-2">
                    <h3 className="text-sm font-black text-white truncate">{selectedCoupon.title}</h3>
                    <span className="text-[10px] bg-zinc-900 border border-[#FF7A00]/40 text-[#FF7A00] font-bold px-2 py-0.5 rounded-md tabular-nums flex-shrink-0">
                      Coupon Nº{getCouponNumber(selectedCoupon)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#A0A0A0] tabular-nums mt-0.5">
                    {selectedCoupon.matches.length} match{selectedCoupon.matches.length > 1 ? 's' : ''} · Cote totale{' '}
                    <span className="text-white font-bold">{selectedCoupon.totalOdds}</span>
                    {(selectedCoupon.totalPoints ?? 0) > 0 && (
                      <>
                        {' '}
                        · <span className="text-[#FF7A00] font-bold">{selectedCoupon.totalPoints} pts</span>
                      </>
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCouponId(null)}
                aria-label="Fermer"
                className="p-2 rounded-full bg-zinc-800 text-zinc-400 hover:text-white flex-shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 overflow-y-auto overscroll-y-contain space-y-3">
              {selectedCoupon.bookingCode && (
                <div className="bg-zinc-900 border border-[#FF7A00]/45 rounded-2xl p-3 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold text-[#FF7A00] uppercase tracking-wider block">
                      Code de Pari · {selectedCoupon.bookmaker || 'Bookmaker'}
                    </span>
                    <span className="text-base font-mono font-black tracking-widest text-white">
                      {selectedCoupon.isVip && !user.isVip ? '••••••' : selectedCoupon.bookingCode}
                    </span>
                    {selectedCoupon.description && (
                      <p className="text-[11px] text-zinc-400 mt-0.5">{selectedCoupon.description}</p>
                    )}
                  </div>
                  {selectedCoupon.isVip && !user.isVip ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCouponId(null);
                        onGoToVip();
                      }}
                      className="px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center space-x-1"
                    >
                      <Lock size={13} />
                      <span>VIP</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        await copyToClipboard(selectedCoupon.bookingCode!);
                        setCopiedCodeCouponId(selectedCoupon.id);
                        showToast({
                          title: 'Code de pari copié !',
                          message: selectedCoupon.bookingCode,
                          type: 'success',
                          duration: 2400,
                        });
                        setTimeout(() => setCopiedCodeCouponId(null), 2000);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors ${
                        copiedCodeCouponId === selectedCoupon.id
                          ? 'bg-[#00C853] text-white'
                          : 'bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white shadow'
                      }`}
                    >
                      {copiedCodeCouponId === selectedCoupon.id ? (
                        <Check size={14} />
                      ) : (
                        <Copy size={14} />
                      )}
                      <span>{copiedCodeCouponId === selectedCoupon.id ? 'Copié !' : 'Copier code'}</span>
                    </button>
                  )}
                </div>
              )}
              {selectedCoupon.matches.map((match) => renderMatchCard(match, 'coupon-detail'))}
            </div>
          </motion.div>
        </div>,
        document.body
      )}
    </div>
  );
}
