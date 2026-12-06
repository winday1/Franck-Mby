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
  onDemoLockedClick?: () => void;
  onOpenLiveCenter?: () => void;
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

interface LeagueGroup {
  key: string;
  league: string;
  sport: Match['sport'];
  matches: Match[];
}

export function HomeTab({
  matches,
  coupons,
  liveFeed,
  user,
  favoriteMatchIds,
  onToggleFavorite,
  onSelectMatch,
  onDemoLockedClick,
  onOpenLiveCenter,
}: HomeTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [homeView, setHomeView] = useState<'matchs' | 'favoris' | 'termines'>('matchs');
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

  const timingByMatchId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeMatchTimingState>>();
    for (const m of matches) {
      map.set(m.id, computeMatchTimingState(m, nowMs, liveFeed));
    }
    return map;
  }, [matches, nowMs, liveFeed]);

  const getTiming = (m: Match) =>
    timingByMatchId.get(m.id) || computeMatchTimingState(m, nowMs, liveFeed);

  const isMatchEffectivelyFinished = (m: Match) => {
    if (m.status === 'won' || m.status === 'lost') return true;
    return getTiming(m).isFinished;
  };

  // Spotlight: today's active classic matches only (won/lost, finished & exact-score-only excluded)
  const carouselMatches = matches.filter((m) => {
    if (!m.isCarousel || isExactScoreMatch(m)) return false;
    if (m.date !== todayStr) return false;
    return !isMatchEffectivelyFinished(m);
  });

  const activeCarouselIndex =
    carouselMatches.length > 0 ? carouselIndex % carouselMatches.length : 0;

  useEffect(() => {
    if (carouselMatches.length <= 1) return;
    const interval = setInterval(() => {
      setCarouselIndex((prev) => (prev + 1) % carouselMatches.length);
    }, 4500);
    return () => clearInterval(interval);
  }, [carouselMatches.length]);

  useEffect(() => {
    const bgInterval = setInterval(() => {
      setBackdropIndex((prev) => (prev + 1) % STADIUM_BACKDROPS.length);
    }, 7000);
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

  // Exclude matches that belong to manual combinés from individual HomeTab match lists
  // (AI auto-published combinés reference existing fixtures without hiding them from the main schedule)
  const couponMatchIds = useMemo(
    () =>
      new Set(
        resolvedCoupons
          .filter((c) => !c.isAuto && !c.id.startsWith('auto_'))
          .flatMap((c) => c.matches.map((m) => m.id))
      ),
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
    c.matches.every((m) => isMatchEffectivelyFinished(m) || m.date < todayStr);

  const isViewingToday = selectedDate === todayStr;

  // High-confidence Exact Scores Carousel (shown ONLY when exactScoreMatches.length > 0)
  const exactScoreMatches = matches.filter((m) => {
    if (couponMatchIds.has(m.id)) return false;
    if (!isExactScoreMatch(m)) return false;
    if (!matchesSearch(m)) return false;
    if (isMatchEffectivelyFinished(m)) return false;
    return m.date === selectedDate;
  });

  // Active standalone matches for selected date (on today, finished live matches move to Terminés!)
  const filteredMatches = useMemo(() => {
    const list = matches.filter((m) => {
      if (couponMatchIds.has(m.id)) return false;
      if (isExactScoreMatch(m)) return false;
      if (!matchesSearch(m)) return false;
      if (isViewingToday) {
        return m.date === todayStr && !isMatchEffectivelyFinished(m);
      }
      if (selectedDate > todayStr) {
        return m.date === selectedDate && !isMatchEffectivelyFinished(m);
      }
      return m.date === selectedDate;
    });

    // Live matches first, then chronological kickoff
    return [...list].sort((a, b) => {
      const ta = getTiming(a);
      const tb = getTiming(b);
      const aLive = ta.isLiveNow && !ta.isFinished ? 1 : 0;
      const bLive = tb.isLiveNow && !tb.isFinished ? 1 : 0;
      if (aLive !== bLive) return bLive - aLive;
      return `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
    });
  }, [matches, couponMatchIds, searchQuery, isViewingToday, selectedDate, todayStr, timingByMatchId]);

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

  // Matchs Passés / Terminés: standalone finished/past matches + finished combinés
  const pastMatches = useMemo(() => {
    const list = matches.filter(
      (m) =>
        !couponMatchIds.has(m.id) &&
        (isMatchEffectivelyFinished(m) || m.date < todayStr) &&
        matchesSearch(m)
    );
    return [...list].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  }, [matches, couponMatchIds, searchQuery, todayStr, timingByMatchId]);

  const pastCoupons = resolvedCoupons.filter(
    (c) => couponMatchesSearch(c) && isCouponFinished(c)
  );

  const favoriteMatches = matches.filter(
    (m) => favoriteMatchIds.includes(m.id) && matchesSearch(m)
  );

  const groupMatchesByLeague = (list: Match[]): LeagueGroup[] => {
    const groupsMap = new Map<string, LeagueGroup>();
    for (const m of list) {
      const leagueLabel = m.league?.trim() || 'Compétition';
      const key = `${m.sport}::${leagueLabel.toLowerCase()}`;
      const existing = groupsMap.get(key);
      if (existing) {
        existing.matches.push(m);
      } else {
        groupsMap.set(key, {
          key,
          league: leagueLabel,
          sport: m.sport,
          matches: [m],
        });
      }
    }
    return Array.from(groupsMap.values());
  };

  const groupedDayMatches = useMemo(
    () => groupMatchesByLeague(filteredMatches),
    [filteredMatches]
  );

  const groupedPastMatches = useMemo(
    () => groupMatchesByLeague(pastMatches),
    [pastMatches]
  );

  const liveFeedCount = useMemo(
    () => (liveFeed ? liveFeed.filter((f) => f.state === 'in').length : 0),
    [liveFeed]
  );

  const renderMatchCard = (match: Match, keyPrefix: string, showLeagueMeta = false) => {
    const demoLocked = isMatchDemoLocked(match, isDemo, demoUnlockedIds, todayStr);
    const isWon = match.status === 'won';
    const isLost = match.status === 'lost';
    const isFavorite = favoriteMatchIds.includes(match.id);
    const timing = getTiming(match);
    const isEnded = isWon || isLost || timing.isFinished;

    return (
      <motion.div
        key={`${keyPrefix}-${match.id}`}
        whileTap={{ scale: 0.985 }}
        onClick={() => {
          if (demoLocked) {
            setSelectedCouponId(null);
            onDemoLockedClick?.();
          } else {
            onSelectMatch(match);
          }
        }}
        className={`p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden backdrop-blur-md ${
          demoLocked
            ? 'bg-[#121212]/78 border-zinc-800/90'
            : isWon
            ? 'bg-[#00C853]/14 border-[#00C853]/70'
            : isLost
            ? 'bg-red-500/14 border-red-500/55'
            : 'bg-[#121212]/78 border-white/[0.08] hover:border-white/20'
        }`}
      >
        <div className={demoLocked ? 'blur-[7px] select-none pointer-events-none opacity-45' : ''}>
          {/* Slim top row */}
          <div className="flex justify-between items-center text-[10px] mb-3 gap-2">
            <div className="flex items-center space-x-2 min-w-0">
              {showLeagueMeta && (
                <div className="flex items-center space-x-1.5 min-w-0">
                  <LeagueLogo
                    leagueName={demoLocked ? '' : match.league}
                    sport={match.sport}
                    size="w-5 h-5"
                  />
                  <span className="text-zinc-300 font-semibold truncate">
                    {demoLocked ? 'Compétition' : match.league}
                  </span>
                </div>
              )}

              {!demoLocked && isEnded ? (
                <span className="bg-zinc-800 border border-zinc-700 text-zinc-100 font-bold px-2 py-0.5 rounded-md uppercase flex-shrink-0">
                  Fin
                </span>
              ) : !demoLocked && timing.isHalfTime ? (
                <span className="bg-amber-500/20 border border-amber-500/50 text-amber-300 font-black px-2 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0">
                  <PauseCircle size={10} />
                  <span>Half-time</span>
                </span>
              ) : !demoLocked && timing.isLiveNow ? (
                <span className="bg-[#0EA5E9]/20 border border-[#38BDF8]/50 text-[#38BDF8] font-bold px-2 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0 tabular-nums">
                  <Radio size={9} className="animate-pulse" />
                  <span>EN DIRECT · {timing.displayClock}</span>
                </span>
              ) : !demoLocked && match.isPreMatch ? (
                <span className="bg-zinc-800/85 text-zinc-300 font-semibold px-2 py-0.5 rounded-md flex-shrink-0">
                  Avant-match
                </span>
              ) : null}

              {!demoLocked && timing.hasVar && (
                <span
                  title={timing.varLabel || 'Intervention VAR'}
                  className="bg-sky-500/20 border border-sky-400/65 text-sky-300 font-black px-1.5 py-0.5 rounded text-[9px] tracking-wider flex-shrink-0"
                >
                  VAR
                </span>
              )}
            </div>

            <div className="flex items-center space-x-2 flex-shrink-0">
              {!isEnded && (
                <MatchCountdown
                  match={match}
                  liveFeed={liveFeed}
                  demoLocked={demoLocked}
                  className="text-zinc-400 font-medium"
                />
              )}
              {!demoLocked && (
                <FavoriteHeartButton
                  isFavorite={isFavorite}
                  onToggle={() => onToggleFavorite(match.id)}
                  size={15}
                />
              )}
            </div>
          </div>

          {/* Matchup center row (no prediction revealed on card; live score / time / VS shown cleanly) */}
          <div className="flex items-center justify-between gap-2 py-0.5">
            <div className="flex items-center space-x-2.5 w-[38%] min-w-0">
              <TeamLogo teamName={demoLocked ? 'WS' : match.team1} size="w-8 h-8" />
              <div className="min-w-0 flex-1">
                <span className="text-xs font-bold text-white truncate block">
                  {demoLocked ? 'Équipe Domicile' : match.team1}
                </span>
                {!demoLocked && (timing.homeYellow > 0 || timing.homeRed > 0) && (
                  <div className="flex items-center space-x-1.5 mt-0.5 text-[9px] font-bold tabular-nums">
                    {timing.homeYellow > 0 && (
                      <span className="inline-flex items-center space-x-0.5 text-amber-300">
                        <span className="inline-block w-2 h-2.5 rounded-[1px] bg-amber-400" />
                        <span>{timing.homeYellow}</span>
                      </span>
                    )}
                    {timing.homeRed > 0 && (
                      <span className="inline-flex items-center space-x-0.5 text-red-400">
                        <span className="inline-block w-2 h-2.5 rounded-[1px] bg-red-500" />
                        <span>{timing.homeRed}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="text-center w-[24%] flex flex-col items-center justify-center">
              {demoLocked ? (
                <span className="text-xs font-black text-zinc-400 tabular-nums">?-?</span>
              ) : isEnded ? (
                <>
                  <span className="text-sm font-black text-white tabular-nums">
                    {timing.liveScore || (match.score && match.score !== 'À venir' ? match.score : 'FIN')}
                  </span>
                  <span className="text-[9px] text-zinc-400 font-semibold mt-0.5">Score final</span>
                </>
              ) : timing.isLiveNow ? (
                <>
                  <span className="text-sm font-black text-[#00C853] tabular-nums">
                    {timing.liveScore || '0 - 0'}
                  </span>
                  <span className="text-[9px] text-[#38BDF8] font-bold mt-0.5 tabular-nums">
                    {timing.displayClock}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-xs font-black text-zinc-200 tabular-nums">{match.time}</span>
                  <span className="text-[9px] text-zinc-500 font-semibold mt-0.5 uppercase">VS</span>
                </>
              )}
            </div>

            <div className="flex items-center justify-end space-x-2.5 w-[38%] min-w-0">
              <div className="min-w-0 flex-1 text-right">
                <span className="text-xs font-bold text-white truncate block">
                  {demoLocked ? 'Équipe Ext.' : match.team2}
                </span>
                {!demoLocked && (timing.awayYellow > 0 || timing.awayRed > 0) && (
                  <div className="flex items-center justify-end space-x-1.5 mt-0.5 text-[9px] font-bold tabular-nums">
                    {timing.awayYellow > 0 && (
                      <span className="inline-flex items-center space-x-0.5 text-amber-300">
                        <span className="inline-block w-2 h-2.5 rounded-[1px] bg-amber-400" />
                        <span>{timing.awayYellow}</span>
                      </span>
                    )}
                    {timing.awayRed > 0 && (
                      <span className="inline-flex items-center space-x-0.5 text-red-400">
                        <span className="inline-block w-2 h-2.5 rounded-[1px] bg-red-500" />
                        <span>{timing.awayRed}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
              <TeamLogo teamName={demoLocked ? 'WS' : match.team2} size="w-8 h-8" />
            </div>
          </div>

          {!demoLocked && (timing.latestSub || timing.subCountHome + timing.subCountAway > 0) && (
            <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-emerald-300/95 bg-emerald-950/35 border border-emerald-500/20 rounded-lg px-2 py-1">
              <span className="truncate font-semibold">
                ⇄ {timing.latestSub || `${timing.subCountHome + timing.subCountAway} changement(s)`}
              </span>
              {timing.subCountHome + timing.subCountAway > 0 && (
                <span className="text-[9px] text-zinc-400 tabular-nums shrink-0">
                  {timing.subCountHome}-{timing.subCountAway} rempl.
                </span>
              )}
            </div>
          )}

          {/* Footer with status/odds on left and "Voir les pronostics >" at bottom-right */}
          <div className="flex justify-between items-center mt-3 pt-2.5 border-t border-white/[0.06] text-[11px] gap-2">
            <div className="flex items-center space-x-2 text-zinc-400 tabular-nums min-w-0 truncate">
              {demoLocked ? (
                <span className="text-[#38BDF8] font-bold text-[10px]">Verrouillé</span>
              ) : isWon ? (
                <span className="text-[#00C853] font-bold text-[10px]">GAGNÉ · Cote {match.odds}</span>
              ) : isLost ? (
                <span className="text-red-400 font-bold text-[10px]">PERDU · Cote {match.odds}</span>
              ) : (
                <>
                  <span>
                    Cote <span className="text-white font-bold">{match.odds}</span>
                  </span>
                  {match.points !== undefined && match.points > 0 && (
                    <span className="text-[#38BDF8] font-semibold">· {match.points} pts</span>
                  )}
                </>
              )}
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (demoLocked) {
                  setSelectedCouponId(null);
                  onDemoLockedClick?.();
                } else {
                  onSelectMatch(match);
                }
              }}
              className="text-[11px] font-bold text-[#38BDF8] hover:text-white transition-colors inline-flex items-center space-x-0.5 whitespace-nowrap shrink-0"
            >
              <span>Voir les pronostics</span>
              <ChevronRight size={13} />
            </button>
          </div>
        </div>

        {demoLocked && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/40 backdrop-blur-[2px] p-3 text-center">
            <div className="w-8 h-8 rounded-full bg-zinc-900/95 border border-[#38BDF8]/60 flex items-center justify-center text-[#38BDF8] shadow-lg mb-1">
              <Lock size={14} />
            </div>
            <p className="text-xs font-extrabold text-white drop-shadow">Pronostic verrouillé</p>
            <p className="text-[10px] text-zinc-300 font-medium mt-0.5">
              Créez un compte pour débloquer ce match
            </p>
          </div>
        )}
      </motion.div>
    );
  };

  const renderLeagueGroups = (groups: LeagueGroup[], keyPrefix: string) => (
    <div className="space-y-5">
      {groups.map((group) => (
        <section key={`${keyPrefix}-grp-${group.key}`} className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center space-x-2 min-w-0">
              <LeagueLogo leagueName={group.league} sport={group.sport} size="w-5 h-5" />
              <span className="text-xs font-bold text-zinc-100 truncate">
                {group.league}
              </span>
              <span className="text-[10px] text-zinc-400 font-medium flex-shrink-0">
                {getSportEmoji(group.sport)}
              </span>
            </div>
            <span className="text-[10px] font-semibold text-zinc-400 tabular-nums flex-shrink-0">
              {group.matches.length}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {group.matches.map((match) => renderMatchCard(match, keyPrefix, false))}
          </div>
        </section>
      ))}
    </div>
  );

  const renderCouponCard = (coupon: Coupon, keyPrefix: string) => {
    const isCodeOnly = coupon.matches.length === 0;
    const allDemoLocked =
      isDemo &&
      (isCodeOnly ||
        coupon.matches.every((m) => isMatchDemoLocked(m, isDemo, demoUnlockedIds, todayStr)));
    const hasLive = coupon.matches.some((m) => {
      const t = getTiming(m);
      return t.isLiveNow && !t.isFinished && m.status === 'pending';
    });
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
        whileTap={{ scale: 0.985 }}
        onClick={() => {
          if (allDemoLocked) {
            onDemoLockedClick?.();
          } else {
            setSelectedCouponId(coupon.id);
          }
        }}
        className={`p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden backdrop-blur-md ${
          allDemoLocked
            ? 'bg-[#121212]/78 border-zinc-800/90'
            : allWon
            ? 'bg-[#00C853]/14 border-[#00C853]/70'
            : hasLost
            ? 'bg-red-500/14 border-red-500/55'
            : 'bg-[#121212]/78 border-[#38BDF8]/35 hover:border-[#38BDF8]/80'
        }`}
      >
        <div className={allDemoLocked ? 'blur-[7px] select-none pointer-events-none opacity-45' : ''}>
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center space-x-1.5 min-w-0 flex-wrap gap-y-1">
              <span className="bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white font-black text-[10px] px-2 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0">
                <Ticket size={11} />
                <span>{isCodeOnly ? coupon.bookmaker || 'CODE WESCORE' : 'COMBINÉ'}</span>
              </span>
              {!isCodeOnly && (
                <span className="bg-zinc-900/90 border border-zinc-800 text-zinc-300 font-bold text-[10px] px-2 py-0.5 rounded-md tabular-nums">
                  {coupon.matches.length} match{coupon.matches.length > 1 ? 's' : ''}
                </span>
              )}
              {hasLive && (
                <span className="bg-[#0EA5E9]/20 border border-[#38BDF8]/50 text-[#38BDF8] font-bold px-1.5 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0 text-[10px]">
                  <Radio size={9} className="animate-pulse" />
                  <span>EN DIRECT</span>
                </span>
              )}
            </div>
            <span className="text-[11px] text-zinc-400 flex-shrink-0">
              {uniqueSportEmojis.join(' ')}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 py-1">
            <div className="min-w-0 flex-1">
              <h4 className="text-sm font-bold text-white truncate">{coupon.title}</h4>
              {coupon.bookingCode && !allDemoLocked ? (
                <div className="flex items-center space-x-2 mt-1.5">
                  <span className="text-xs font-mono font-black tracking-wider text-[#7DD3FC] bg-zinc-950/90 border border-[#38BDF8]/40 px-2 py-0.5 rounded-md">
                    {coupon.bookingCode}
                  </span>
                  {coupon.description && (
                    <span className="text-[10px] text-zinc-400 truncate">{coupon.description}</span>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Voir les {coupon.matches.length} sélections du combiné
                </p>
              )}
            </div>

            {coupon.bookingCode && !allDemoLocked ? (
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
                    : 'bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white shadow'
                }`}
              >
                {isCodeCopied ? <Check size={12} /> : <Copy size={12} />}
                <span>{isCodeCopied ? 'Copié' : 'Copier'}</span>
              </button>
            ) : (
              <div className="w-8 h-8 rounded-xl bg-zinc-900/90 border border-zinc-800 flex items-center justify-center text-[#38BDF8] flex-shrink-0">
                <ChevronRight size={16} />
              </div>
            )}
          </div>

          <div className="flex justify-between items-center mt-3 pt-2.5 border-t border-white/[0.06] text-[11px] tabular-nums">
            <div className="flex items-center space-x-2.5 text-zinc-400">
              <span>
                Cote totale{' '}
                <span className="text-white font-black">{allDemoLocked ? '?.??' : coupon.totalOdds}</span>
              </span>
              {!allDemoLocked && totalPts > 0 && (
                <span className="text-[#38BDF8] font-semibold">· {totalPts} pts</span>
              )}
            </div>
            {allWon ? (
              <span className="text-[#00C853] font-bold text-[10px]">GAGNÉ</span>
            ) : hasLost ? (
              <span className="text-red-400 font-bold text-[10px]">PERDU</span>
            ) : (
              <span className="text-[#38BDF8] font-semibold text-[10px]">
                {isCodeOnly ? 'Voir le code →' : 'Détails →'}
              </span>
            )}
          </div>
        </div>

        {allDemoLocked && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/40 backdrop-blur-[2px] p-3 text-center">
            <div className="w-8 h-8 rounded-full bg-zinc-900/95 border border-[#38BDF8]/60 flex items-center justify-center text-[#38BDF8] shadow-lg mb-1">
              <Lock size={14} />
            </div>
            <p className="text-xs font-extrabold text-white drop-shadow">Coupon verrouillé</p>
            <p className="text-[10px] text-zinc-300 font-medium mt-0.5">
              Créez un compte pour voir ce coupon
            </p>
          </div>
        )}
      </motion.div>
    );
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#09090B]">
      {/* Calm ambient backdrop layer so cards breathe effortlessly */}
      <div className="absolute inset-0 w-full h-full pointer-events-none z-0 overflow-hidden">
        <AnimatePresence mode="sync">
          <motion.img
            key={STADIUM_BACKDROPS[backdropIndex].src}
            src={STADIUM_BACKDROPS[backdropIndex].src}
            alt={STADIUM_BACKDROPS[backdropIndex].alt}
            referrerPolicy="no-referrer"
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 0.16, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.8, ease: 'easeInOut' }}
            className="absolute inset-0 w-full h-full object-cover"
          />
        </AnimatePresence>
        <div className="absolute inset-0 bg-gradient-to-b from-[#09090B]/85 via-[#09090B]/82 to-[#09090B]/96" />
      </div>

      {/* Scrollable Foreground Content */}
      <div className="relative z-10 h-full w-full overflow-y-auto overscroll-y-contain scrollbar-none">
        <div className="pb-24 pt-3 px-4 sm:px-6 w-full space-y-5">
          {/* Header + Search */}
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <div>
                <p className="text-[11px] text-zinc-400 font-medium">Bonjour 👋</p>
                <h2 className="text-lg font-bold text-white tracking-tight">
                  {user.name || 'Parieur Pro'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onOpenLiveCenter?.()}
                className="flex items-center space-x-1.5 bg-zinc-900/90 border border-white/10 hover:border-[#38BDF8]/60 px-3 py-1.5 rounded-xl transition-colors"
              >
                <Flame size={14} className="text-[#38BDF8]" />
                <span className="text-xs font-bold text-white">WeScore Live</span>
                {liveFeedCount > 0 && (
                  <span className="bg-[#0EA5E9] text-white text-[9px] font-black px-1.5 py-0.2 rounded tabular-nums">
                    {liveFeedCount}
                  </span>
                )}
              </button>
            </div>

            <div className="relative">
              <Search size={15} className="absolute left-3.5 top-3 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher une équipe, compétition..."
                className="w-full bg-[#121212]/90 border border-white/10 rounded-2xl pl-10 pr-9 py-2.5 text-xs text-white placeholder-zinc-400 focus:border-[#38BDF8] outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-3 top-2.5 text-zinc-400 hover:text-white"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          {/* Slim Matchday Calendar Strip */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <div className="flex items-center space-x-2 min-w-0">
                <Calendar size={14} className="text-[#38BDF8] flex-shrink-0" />
                <span className="text-xs font-bold text-zinc-100 truncate">
                  {formatDisplayDate(selectedDate)}
                </span>
              </div>

              <div className="flex items-center space-x-1.5 flex-shrink-0">
                {!isViewingToday && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDate(todayStr);
                      setHomeView('matchs');
                    }}
                    className="px-2 py-1 rounded-lg bg-[#38BDF8]/15 border border-[#38BDF8]/35 text-[#7DD3FC] text-[10px] font-bold hover:bg-[#38BDF8]/25 transition-colors"
                  >
                    Auj.
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(shiftDateStr(selectedDate, -1));
                    setHomeView('matchs');
                  }}
                  aria-label="Jour précédent"
                  className="p-1.5 rounded-lg bg-zinc-900/90 border border-white/10 text-zinc-300 hover:text-white transition-colors"
                >
                  <ChevronLeft size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(shiftDateStr(selectedDate, 1));
                    setHomeView('matchs');
                  }}
                  aria-label="Jour suivant"
                  className="p-1.5 rounded-lg bg-zinc-900/90 border border-white/10 text-zinc-300 hover:text-white transition-colors"
                >
                  <ChevronRight size={13} />
                </button>
                <div className="relative">
                  <button
                    type="button"
                    aria-label="Ouvrir le calendrier"
                    className="p-1.5 rounded-lg bg-zinc-900/90 border border-white/10 text-[#38BDF8] hover:border-[#38BDF8]/50 transition-colors"
                  >
                    <Calendar size={13} />
                  </button>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => {
                      if (e.target.value) {
                        setSelectedDate(e.target.value);
                        setHomeView('matchs');
                      }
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
                    onClick={() => {
                      setSelectedDate(dayStr);
                      setHomeView('matchs');
                    }}
                    className={`py-2 px-1 rounded-xl border text-center transition-all flex flex-col items-center justify-center ${
                      isSelected
                        ? 'bg-gradient-to-b from-[#0284C7] to-[#38BDF8] border-transparent text-white shadow-md shadow-[#0EA5E9]/25'
                        : isToday
                        ? 'bg-zinc-900/90 border-[#38BDF8]/45 text-white'
                        : 'bg-[#121212]/80 border-white/[0.06] text-zinc-400 hover:text-white hover:border-white/15'
                    }`}
                  >
                    <span
                      className={`text-[9px] uppercase font-bold ${
                        isSelected ? 'text-white/90' : 'text-zinc-500'
                      }`}
                    >
                      {isToday ? 'Auj' : parts.weekday}
                    </span>
                    <span className="text-xs font-black tabular-nums leading-tight mt-0.5">
                      {parts.dayNum}
                    </span>
                    <span
                      className={`w-1 h-1 rounded-full mt-1 ${
                        hasMatches
                          ? isSelected
                            ? 'bg-white'
                            : 'bg-[#38BDF8]'
                          : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clean View Switcher Tabs */}
          <div className="grid grid-cols-3 gap-1.5 bg-[#121212]/90 p-1 rounded-2xl border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setHomeView('matchs')}
              className={`py-2 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
                homeView === 'matchs'
                  ? 'bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white shadow'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Trophy size={13} />
              <span>Matchs</span>
              <span className="text-[10px] opacity-80 tabular-nums">
                ({filteredCoupons.length + filteredMatches.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setHomeView('favoris')}
              className={`py-2 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
                homeView === 'favoris'
                  ? 'bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white shadow'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Heart size={13} />
              <span>Favoris</span>
              <span className="text-[10px] opacity-80 tabular-nums">
                ({favoriteMatches.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setHomeView('termines')}
              className={`py-2 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
                homeView === 'termines'
                  ? 'bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white shadow'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <History size={13} />
              <span>Terminés</span>
              <span className="text-[10px] opacity-80 tabular-nums">
                ({pastCoupons.length + pastMatches.length})
              </span>
            </button>
          </div>

          {/* VIEW 1: MATCHS DU JOUR / DATE */}
          {homeView === 'matchs' && (
            <div className="space-y-6">
              {/* À la Une Spotlight (shown only on today when active matches exist) */}
              {carouselMatches.length > 0 && searchQuery === '' && isViewingToday && (
                <div className="space-y-2.5">
                  <div className="flex justify-between items-center px-0.5">
                    <h3 className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider flex items-center space-x-1.5">
                      <Trophy size={13} className="text-[#38BDF8]" />
                      <span>À la Une</span>
                    </h3>
                    <span className="text-[10px] text-[#38BDF8] font-semibold tabular-nums">
                      {activeCarouselIndex + 1} / {carouselMatches.length}
                    </span>
                  </div>

                  <div className="relative overflow-hidden rounded-2xl p-[1px] bg-gradient-to-r from-[#0284C7]/80 to-[#38BDF8]/80">
                    <div className="bg-[#121212]/95 rounded-2xl p-4 relative">
                      {(() => {
                        const match = carouselMatches[activeCarouselIndex] || carouselMatches[0];
                        const demoLocked = isMatchDemoLocked(match, isDemo, demoUnlockedIds, todayStr);
                        const isFavorite = favoriteMatchIds.includes(match.id);
                        const timing = getTiming(match);

                        return (
                          <motion.div
                            key={match.id}
                            whileTap={{ scale: 0.985 }}
                            onClick={() => {
                              if (demoLocked) {
                                onDemoLockedClick?.();
                              } else {
                                onSelectMatch(match);
                              }
                            }}
                            className="cursor-pointer space-y-3 relative"
                          >
                            <div className={demoLocked ? 'blur-[7px] select-none pointer-events-none opacity-45 space-y-3' : 'space-y-3'}>
                              <div className="flex justify-between items-center text-[11px] gap-2">
                                <div className="flex items-center space-x-2 min-w-0">
                                  <LeagueLogo
                                    leagueName={demoLocked ? '' : match.league}
                                    sport={match.sport}
                                    size="w-6 h-6"
                                  />
                                  <span className="text-zinc-200 font-bold truncate">
                                    {formatSportWithEmoji(match.sport)} · {demoLocked ? 'Compétition' : match.league}
                                  </span>
                                  {!demoLocked && timing.isHalfTime && (
                                    <span className="bg-amber-500/20 text-amber-300 font-black px-1.5 py-0.5 rounded text-[10px] flex-shrink-0">
                                      Half-time
                                    </span>
                                  )}
                                  {!demoLocked && timing.isLiveNow && !timing.isHalfTime && (
                                    <span className="bg-[#0EA5E9]/20 text-[#38BDF8] font-bold px-1.5 py-0.5 rounded text-[10px] inline-flex items-center space-x-1 flex-shrink-0">
                                      <Radio size={9} className="animate-pulse" />
                                      <span>{timing.displayClock}</span>
                                    </span>
                                  )}
                                  {!demoLocked && timing.hasVar && (
                                    <span className="bg-sky-500/20 border border-sky-400/60 text-sky-300 font-black px-1.5 py-0.5 rounded text-[9px] flex-shrink-0">
                                      VAR
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center space-x-2 flex-shrink-0">
                                  <MatchCountdown
                                    match={match}
                                    liveFeed={liveFeed}
                                    demoLocked={demoLocked}
                                    className="text-zinc-400 font-medium"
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

                              <div className="flex items-center justify-between py-1">
                                <div className="flex flex-col items-center space-y-1.5 w-1/3">
                                  <TeamLogo teamName={demoLocked ? 'WS' : match.team1} size="w-11 h-11" />
                                  <span className="text-xs font-bold text-white text-center truncate w-full">
                                    {demoLocked ? 'Équipe 1' : match.team1}
                                  </span>
                                </div>

                                <div className="flex flex-col items-center justify-center w-1/3">
                                  {demoLocked ? (
                                    <span className="text-sm font-black text-zinc-400 tabular-nums">?-?</span>
                                  ) : timing.isLiveNow ? (
                                    <>
                                      <span className="text-lg font-black text-[#00C853] tabular-nums">
                                        {timing.liveScore || '0 - 0'}
                                      </span>
                                      <span className="text-[10px] text-[#38BDF8] font-bold tabular-nums">
                                        {timing.displayClock}
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <span className="text-sm font-black text-white tabular-nums">
                                        {match.time}
                                      </span>
                                      <span className="text-[10px] text-zinc-400 uppercase font-bold mt-0.5">
                                        Affiche du jour
                                      </span>
                                    </>
                                  )}
                                </div>

                                <div className="flex flex-col items-center space-y-1.5 w-1/3">
                                  <TeamLogo teamName={demoLocked ? 'WS' : match.team2} size="w-11 h-11" />
                                  <span className="text-xs font-bold text-white text-center truncate w-full">
                                    {demoLocked ? 'Équipe 2' : match.team2}
                                  </span>
                                </div>
                              </div>

                              <div className="flex justify-between items-center pt-2 border-t border-white/[0.06] text-[11px] gap-2">
                                <div className="flex items-center space-x-2 text-zinc-400 tabular-nums">
                                  <span>
                                    Cote <span className="text-white font-bold">{demoLocked ? '?.??' : match.odds}</span>
                                  </span>
                                  {!demoLocked && match.points !== undefined && match.points > 0 && (
                                    <span className="text-[#38BDF8] font-semibold">· {match.points} pts</span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (demoLocked) {
                                      onDemoLockedClick?.();
                                    } else {
                                      onSelectMatch(match);
                                    }
                                  }}
                                  className="text-[11px] font-bold text-[#38BDF8] hover:text-white transition-colors inline-flex items-center space-x-0.5 whitespace-nowrap shrink-0"
                                >
                                  <span>Voir les pronostics</span>
                                  <ChevronRight size={13} />
                                </button>
                              </div>
                            </div>

                            {demoLocked && (
                              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/40 backdrop-blur-[2px] rounded-xl p-4 text-center">
                                <div className="w-9 h-9 rounded-full bg-zinc-900/95 border border-[#38BDF8]/60 flex items-center justify-center text-[#38BDF8] shadow-lg mb-1">
                                  <Lock size={16} />
                                </div>
                                <p className="text-xs font-extrabold text-white">Pronostic verrouillé</p>
                                <p className="text-[10px] text-zinc-300 font-medium mt-0.5">
                                  Créez un compte pour débloquer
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

              {/* Scores Exacts Carousel (only rendered when high-confidence exact scores exist!) */}
              {exactScoreMatches.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex justify-between items-center px-0.5">
                    <h3 className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider flex items-center space-x-1.5">
                      <Target size={13} className="text-[#38BDF8]" />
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
                          className="p-1 rounded-lg bg-zinc-900 border border-white/10 text-zinc-300 hover:text-white transition-colors"
                        >
                          <ChevronLeft size={13} />
                        </button>
                        <button
                          type="button"
                          aria-label="Score exact suivant"
                          onClick={() =>
                            exactScoresTrackRef.current?.scrollBy({ left: 280, behavior: 'smooth' })
                          }
                          className="p-1 rounded-lg bg-zinc-900 border border-white/10 text-zinc-300 hover:text-white transition-colors"
                        >
                          <ChevronRight size={13} />
                        </button>
                      </div>
                    )}
                  </div>

                  <div
                    ref={exactScoresTrackRef}
                    data-no-tab-swipe="true"
                    className="flex space-x-3 overflow-x-auto snap-x snap-mandatory pb-1 scrollbar-none"
                  >
                    {exactScoreMatches.map((match) => {
                      const demoLocked = isMatchDemoLocked(match, isDemo, demoUnlockedIds, todayStr);
                      const isFavorite = favoriteMatchIds.includes(match.id);

                      return (
                        <motion.div
                          key={`exact-carousel-${match.id}`}
                          whileTap={{ scale: 0.985 }}
                          onClick={() => {
                            if (demoLocked) {
                              onDemoLockedClick?.();
                            } else {
                              onSelectMatch(match);
                            }
                          }}
                          className={`w-[82%] sm:w-[300px] flex-shrink-0 snap-start rounded-2xl p-[1px] cursor-pointer ${
                            demoLocked
                              ? 'bg-zinc-800'
                              : 'bg-gradient-to-r from-[#0284C7]/75 to-[#38BDF8]/75'
                          }`}
                        >
                          <div className="bg-[#121212]/95 rounded-2xl p-3.5 h-full relative overflow-hidden">
                            <div className={demoLocked ? 'blur-[7px] select-none pointer-events-none opacity-45 space-y-2.5' : 'space-y-2.5'}>
                              <div className="flex items-center justify-between gap-2 text-[10px]">
                                <div className="flex items-center space-x-1.5 min-w-0">
                                  <LeagueLogo
                                    leagueName={demoLocked ? '' : match.league}
                                    sport={match.sport}
                                    size="w-5 h-5"
                                  />
                                  <span className="text-zinc-300 font-bold truncate">
                                    {demoLocked ? 'Compétition' : match.league}
                                  </span>
                                </div>
                                {!demoLocked && (
                                  <FavoriteHeartButton
                                    isFavorite={isFavorite}
                                    onToggle={() => onToggleFavorite(match.id)}
                                    size={14}
                                  />
                                )}
                              </div>

                              <div className="flex items-center justify-between pt-1">
                                <div className="flex flex-col items-center space-y-1 w-[34%]">
                                  <TeamLogo teamName={demoLocked ? 'WS' : match.team1} size="w-9 h-9" />
                                  <span className="text-[11px] font-bold text-white text-center truncate w-full">
                                    {demoLocked ? 'Équipe 1' : match.team1}
                                  </span>
                                </div>

                                <div className="flex flex-col items-center justify-center w-[32%]">
                                  <span className="text-[9px] text-[#38BDF8] uppercase font-black tracking-wider mb-0.5">
                                    Score Exact
                                  </span>
                                  <span className="text-xs font-black text-white tabular-nums">
                                    {demoLocked ? '?-?' : match.time}
                                  </span>
                                </div>

                                <div className="flex flex-col items-center space-y-1 w-[34%]">
                                  <TeamLogo teamName={demoLocked ? 'WS' : match.team2} size="w-9 h-9" />
                                  <span className="text-[11px] font-bold text-white text-center truncate w-full">
                                    {demoLocked ? 'Équipe 2' : match.team2}
                                  </span>
                                </div>
                              </div>

                              <div className="flex justify-between items-center pt-2 border-t border-white/[0.06] text-[10px] tabular-nums gap-2">
                                <span className="text-zinc-400">
                                  Cote <span className="text-white font-bold">{demoLocked ? '?.??' : match.odds}</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (demoLocked) {
                                      onDemoLockedClick?.();
                                    } else {
                                      onSelectMatch(match);
                                    }
                                  }}
                                  className="text-[10px] font-bold text-[#38BDF8] hover:text-white transition-colors inline-flex items-center space-x-0.5 whitespace-nowrap shrink-0"
                                >
                                  <span>Voir les pronostics</span>
                                  <ChevronRight size={12} />
                                </button>
                              </div>
                            </div>

                            {demoLocked && (
                              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/40 backdrop-blur-[2px] p-3 text-center">
                                <div className="w-8 h-8 rounded-full bg-zinc-900/95 border border-[#38BDF8]/60 flex items-center justify-center text-[#38BDF8] shadow-lg mb-1">
                                  <Lock size={14} />
                                </div>
                                <p className="text-xs font-extrabold text-white">Score exact verrouillé</p>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Combinés & Codes du jour (only when present) */}
              {filteredCoupons.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider flex items-center space-x-1.5 px-0.5">
                    <Ticket size={13} className="text-[#38BDF8]" />
                    <span>Combinés & Codes ({filteredCoupons.length})</span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {filteredCoupons.map((coupon) => renderCouponCard(coupon, 'day'))}
                  </div>
                </div>
              )}

              {/* League-grouped Matches */}
              {groupedDayMatches.length > 0 ? (
                renderLeagueGroups(groupedDayMatches, 'day')
              ) : filteredCoupons.length === 0 ? (
                <div className="bg-[#121212]/80 border border-white/[0.08] rounded-2xl p-8 text-center space-y-3">
                  <Trophy size={32} className="mx-auto text-zinc-500" />
                  <p className="text-sm font-bold text-white">
                    {isViewingToday
                      ? exactScoreMatches.length > 0
                        ? 'Aucun autre match en cours ou à venir'
                        : 'Aucun match actif pour le moment'
                      : `Aucun match prévu le ${formatDisplayDate(selectedDate)}`}
                  </p>
                  <p className="text-xs text-zinc-400">
                    {isViewingToday
                      ? pastMatches.length > 0
                        ? 'Les matchs terminés sont disponibles dans l’onglet Terminés.'
                        : 'Les prochains matchs et pronostics s’afficheront ici automatiquement.'
                      : 'Utilisez le calendrier ci-dessus pour consulter une autre journée.'}
                  </p>
                  {isViewingToday && pastMatches.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setHomeView('termines')}
                      className="mt-1 px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold transition-colors"
                    >
                      Voir les matchs terminés ({pastMatches.length})
                    </button>
                  ) : !isViewingToday ? (
                    <button
                      type="button"
                      onClick={() => setSelectedDate(todayStr)}
                      className="mt-1 px-4 py-2 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white text-xs font-bold shadow"
                    >
                      Revenir à aujourd'hui
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}

          {/* VIEW 2: FAVORIS */}
          {homeView === 'favoris' && (
            <div className="space-y-3">
              {favoriteMatches.length === 0 ? (
                <div className="bg-[#121212]/80 border border-white/[0.08] rounded-2xl p-8 text-center space-y-2.5">
                  <Heart size={30} className="mx-auto text-zinc-500" />
                  <p className="text-sm font-bold text-white">Aucun match en favori</p>
                  <p className="text-xs text-zinc-400">
                    Appuyez sur le cœur d’un match pour le retrouver rapidement ici.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {favoriteMatches.map((match) => renderMatchCard(match, 'fav', true))}
                </div>
              )}
            </div>
          )}

          {/* VIEW 3: TERMINÉS / PASSÉS */}
          {homeView === 'termines' && (
            <div className="space-y-5">
              {pastCoupons.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {pastCoupons.map((coupon) => renderCouponCard(coupon, 'past'))}
                </div>
              )}

              {groupedPastMatches.length > 0 ? (
                renderLeagueGroups(groupedPastMatches, 'past')
              ) : pastCoupons.length === 0 ? (
                <div className="bg-[#121212]/80 border border-white/[0.08] rounded-2xl p-8 text-center space-y-2.5">
                  <History size={30} className="mx-auto text-zinc-500" />
                  <p className="text-sm font-bold text-white">Aucun match terminé</p>
                  <p className="text-xs text-zinc-400">
                    Les matchs qui passent en Fin s’affichent automatiquement ici.
                  </p>
                </div>
              ) : null}
            </div>
          )}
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
              <div className="h-1 bg-gradient-to-r from-[#0284C7] to-[#38BDF8] flex-shrink-0" />
              <div className="p-4 border-b border-zinc-800 bg-[#1A1A1A] flex items-center justify-between gap-3 flex-shrink-0">
                <div className="flex items-center space-x-2.5 min-w-0">
                  <div className="p-2 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white flex-shrink-0">
                    <Ticket size={18} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center space-x-2">
                      <h3 className="text-sm font-black text-white truncate">{selectedCoupon.title}</h3>
                      <span className="text-[10px] bg-zinc-900 border border-[#38BDF8]/40 text-[#7DD3FC] font-bold px-2 py-0.5 rounded-md tabular-nums flex-shrink-0">
                        Coupon Nº{getCouponNumber(selectedCoupon)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#A0A0A0] tabular-nums mt-0.5">
                      {selectedCoupon.matches.length} match{selectedCoupon.matches.length > 1 ? 's' : ''} · Cote totale{' '}
                      <span className="text-white font-bold">{selectedCoupon.totalOdds}</span>
                      {(selectedCoupon.totalPoints ?? 0) > 0 && (
                        <>
                          {' '}
                          · <span className="text-[#38BDF8] font-bold">{selectedCoupon.totalPoints} pts</span>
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
                  <div className="bg-zinc-900 border border-[#38BDF8]/45 rounded-2xl p-3 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold text-[#38BDF8] uppercase tracking-wider block">
                        Code de Pari · {selectedCoupon.bookmaker || 'WeScore'}
                      </span>
                      <span className="text-base font-mono font-black tracking-widest text-white">
                        {selectedCoupon.bookingCode}
                      </span>
                      {selectedCoupon.description && (
                        <p className="text-[11px] text-zinc-400 mt-0.5">{selectedCoupon.description}</p>
                      )}
                    </div>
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
                            : 'bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white shadow'
                        }`}
                      >
                        {copiedCodeCouponId === selectedCoupon.id ? (
                          <Check size={14} />
                        ) : (
                          <Copy size={14} />
                        )}
                        <span>{copiedCodeCouponId === selectedCoupon.id ? 'Copié !' : 'Copier code'}</span>
                      </button>
                  </div>
                )}
                {selectedCoupon.matches.map((match) => renderMatchCard(match, 'coupon-detail', true))}
              </div>
            </motion.div>
          </div>,
          document.body
        )}
    </div>
  );
}
