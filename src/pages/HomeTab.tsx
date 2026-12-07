import React, { useState, useEffect, useMemo } from 'react';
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
  ChevronDown,
  ChevronUp,
  PauseCircle,
  X,
  Award,
  Tv,
  Pin,
} from 'lucide-react';
import {
  Match,
  UserProfile,
  formatSportWithEmoji,
  getSportEmoji,
  getMatchBetNumber,
  isExactScoreMatch,
} from '../types';
import { TeamLogo } from '../components/TeamLogo';
import { LeagueLogo } from '../components/LeagueLogo';
import { MatchCountdown, useCoarseNowMs } from '../components/MatchCountdown';
import { LiveFeedMatch, computeMatchTimingState } from '../utils/liveMatchSync';
import { FavoriteHeartButton } from '../components/FavoriteHeartButton';
import {
  getDemoUnlockedMatchIds,
  isDemoAccount,
  isMatchDemoLocked,
} from '../utils/demo';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { motion } from 'motion/react';

interface HomeTabProps {
  matches: Match[];
  liveFeed?: LiveFeedMatch[];
  user: UserProfile;
  favoriteMatchIds: string[];
  onToggleFavorite: (matchId: string) => void;
  onSelectMatch: (match: Match) => void;
  onDemoLockedClick?: () => void;
  onOpenLiveCenter?: () => void;
  onOpenLiveStream?: (matchLabel?: string) => void;
  onOpenDirectory?: () => void;
}

interface LeagueGroup {
  key: string;
  league: string;
  sport: Match['sport'];
  matches: Match[];
}

export function HomeTab({
  matches,
  liveFeed,
  user,
  favoriteMatchIds,
  onToggleFavorite,
  onSelectMatch,
  onDemoLockedClick,
  onOpenLiveCenter,
  onOpenLiveStream,
  onOpenDirectory,
}: HomeTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [homeView, setHomeView] = useState<'matchs' | 'favoris' | 'termines'>('matchs');
  const [statusFilter, setStatusFilter] = useState<'all' | 'live' | 'upcoming'>('all');
  const [selectedLeagueFilter, setSelectedLeagueFilter] = useState<string>('Toutes');
  const [collapsedLeagues, setCollapsedLeagues] = useState<Record<string, boolean>>({});
  const [showInitialSkeleton, setShowInitialSkeleton] = useState(true);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const exactScoresTrackRef = React.useRef<HTMLDivElement | null>(null);
  const nowMs = useCoarseNowMs(true, 20_000);

  useEffect(() => {
    if (matches.length > 0) {
      setShowInitialSkeleton(false);
      return;
    }
    const timer = setTimeout(() => setShowInitialSkeleton(false), 2200);
    return () => clearTimeout(timer);
  }, [matches.length]);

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

  // Spotlight: today's active classic matches only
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

  const isViewingToday = selectedDate === todayStr;

  const exactScoreMatches = matches.filter((m) => {
    if (!isExactScoreMatch(m)) return false;
    if (!matchesSearch(m)) return false;
    if (isMatchEffectivelyFinished(m)) return false;
    return m.date === selectedDate;
  });

  // Base day matches before status & league chip filtering
  const baseDayMatches = useMemo(() => {
    const list = matches.filter((m) => {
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

    return [...list].sort((a, b) => {
      const ta = getTiming(a);
      const tb = getTiming(b);
      const aLive = ta.isLiveNow && !ta.isFinished ? 1 : 0;
      const bLive = tb.isLiveNow && !tb.isFinished ? 1 : 0;
      if (aLive !== bLive) return bLive - aLive;
      return `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
    });
  }, [matches, searchQuery, isViewingToday, selectedDate, todayStr, timingByMatchId]);

  const availableLeaguesForDay = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of baseDayMatches) {
      const lbl = m.league?.trim() || 'Compétition';
      counts.set(lbl, (counts.get(lbl) || 0) + 1);
    }
    return ['Toutes', ...Array.from(counts.keys()).slice(0, 14)];
  }, [baseDayMatches]);

  useEffect(() => {
    if (
      selectedLeagueFilter !== 'Toutes' &&
      !availableLeaguesForDay.includes(selectedLeagueFilter)
    ) {
      setSelectedLeagueFilter('Toutes');
    }
  }, [availableLeaguesForDay, selectedLeagueFilter]);

  const filteredMatches = useMemo(() => {
    return baseDayMatches.filter((m) => {
      if (selectedLeagueFilter !== 'Toutes') {
        const lbl = m.league?.trim() || 'Compétition';
        if (lbl !== selectedLeagueFilter) return false;
      }
      const timing = getTiming(m);
      if (statusFilter === 'live') return timing.isLiveNow && !timing.isFinished;
      if (statusFilter === 'upcoming') return !timing.isLiveNow && !timing.isFinished;
      return true;
    });
  }, [baseDayMatches, selectedLeagueFilter, statusFilter, timingByMatchId]);

  // FootyLive Pinned Favorites: matches starred OR involving user's favoriteClub
  const pinnedMatches = useMemo(() => {
    const favClubLower = (user.favoriteClub || '').trim().toLowerCase();
    return baseDayMatches.filter((m) => {
      if (isMatchDemoLocked(m, isDemo, demoUnlockedIds, todayStr)) return false;
      if (favoriteMatchIds.includes(m.id)) return true;
      if (favClubLower) {
        return (
          m.team1.toLowerCase().includes(favClubLower) ||
          m.team2.toLowerCase().includes(favClubLower)
        );
      }
      return false;
    });
  }, [baseDayMatches, favoriteMatchIds, user.favoriteClub, isDemo, demoUnlockedIds, todayStr]);

  // FootyLive Live Ticker matches
  const liveTickerMatches = useMemo(() => {
    return matches.filter((m) => {
      if (m.status !== 'pending') return false;
      if (isMatchDemoLocked(m, isDemo, demoUnlockedIds, todayStr)) return false;
      const t = getTiming(m);
      return t.isLiveNow && !t.isFinished;
    });
  }, [matches, timingByMatchId, isDemo, demoUnlockedIds, todayStr]);

  const pastMatches = useMemo(() => {
    const list = matches.filter(
      (m) =>
        (isMatchEffectivelyFinished(m) || m.date < todayStr) &&
        matchesSearch(m)
    );
    return [...list].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  }, [matches, searchQuery, todayStr, timingByMatchId]);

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

  const toggleLeagueCollapse = (key: string) => {
    setCollapsedLeagues((prev) => ({ ...prev, [key]: !prev[key] }));
  };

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
            onDemoLockedClick?.();
          } else {
            onSelectMatch(match);
          }
        }}
        className={`p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${
          demoLocked
            ? 'bg-slate-50 border-slate-200'
            : isWon
            ? 'bg-emerald-50/70 border-emerald-400'
            : isLost
            ? 'bg-red-50/70 border-red-300'
            : timing.isLiveNow
            ? 'bg-white border-[#0EA5E9]/55 shadow-sm shadow-[#0EA5E9]/10 hover:border-[#0284C7]'
            : 'bg-white border-slate-200 hover:border-[#0EA5E9]/60 shadow-sm'
        }`}
      >
        <div className={demoLocked ? 'blur-[7px] select-none pointer-events-none opacity-45' : ''}>
          {/* Clean unboxed FootyLive metadata header (no pill sandwiches) */}
          <div className="flex justify-between items-center text-[11px] mb-3 gap-2">
            <div className="flex items-center space-x-1.5 min-w-0">
              {showLeagueMeta && (
                <div className="flex items-center space-x-1.5 min-w-0">
                  <LeagueLogo
                    leagueName={demoLocked ? '' : match.league}
                    sport={match.sport}
                    size="w-4 h-4"
                  />
                  <span className="text-slate-700 font-semibold truncate">
                    {demoLocked ? 'Compétition' : match.league}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                </div>
              )}

              {!demoLocked && isEnded ? (
                <span className="text-slate-500 font-bold uppercase tracking-wide flex-shrink-0">
                  Terminé
                </span>
              ) : !demoLocked && timing.isHalfTime ? (
                <span className="text-amber-700 font-extrabold inline-flex items-center space-x-1 flex-shrink-0">
                  <PauseCircle size={12} />
                  <span>Mi-temps</span>
                </span>
              ) : !demoLocked && timing.isLiveNow ? (
                <span className="text-[#00A846] font-extrabold inline-flex items-center space-x-1 flex-shrink-0 tabular-nums">
                  <Radio size={11} className="text-[#0284C7]" />
                  <span>En direct · {timing.displayClock}</span>
                </span>
              ) : !demoLocked && match.isPreMatch ? (
                <span className="text-[#0284C7] font-semibold flex-shrink-0">
                  Avant-match
                </span>
              ) : (
                <span className="text-slate-500 font-medium flex-shrink-0 tabular-nums">
                  {match.time}
                </span>
              )}

              {!demoLocked && timing.hasVar && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span
                    title={timing.varLabel || 'Intervention VAR'}
                    className="text-[#0284C7] font-black tracking-wider flex-shrink-0"
                  >
                    VAR
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center space-x-2 flex-shrink-0">
              {!isEnded && (
                <MatchCountdown
                  match={match}
                  liveFeed={liveFeed}
                  demoLocked={demoLocked}
                  className="text-slate-500 font-medium text-[11px]"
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

          {/* Matchup center row */}
          <div className="flex items-center justify-between gap-2 py-0.5">
            <div className="flex items-center space-x-2.5 w-[38%] min-w-0">
              <TeamLogo teamName={demoLocked ? 'WS' : match.team1} size="w-9 h-9" />
              <div className="min-w-0 flex-1">
                <span className="text-xs sm:text-[13px] font-bold text-slate-900 truncate block">
                  {demoLocked ? 'Équipe Domicile' : match.team1}
                </span>
                {!demoLocked && (timing.homeYellow > 0 || timing.homeRed > 0) && (
                  <div className="flex items-center space-x-1.5 mt-0.5 text-[10px] font-bold tabular-nums">
                    {timing.homeYellow > 0 && (
                      <span className="inline-flex items-center space-x-0.5 text-amber-600">
                        <span className="inline-block w-2 h-2.5 rounded-[1px] bg-amber-400" />
                        <span>{timing.homeYellow}</span>
                      </span>
                    )}
                    {timing.homeRed > 0 && (
                      <span className="inline-flex items-center space-x-0.5 text-red-600">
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
                <span className="text-xs font-black text-slate-400 tabular-nums">?-?</span>
              ) : isEnded ? (
                <div className="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-900 font-display-score text-base font-extrabold tabular-nums">
                  {timing.liveScore || (match.score && match.score !== 'À venir' ? match.score : 'FIN')}
                </div>
              ) : timing.isLiveNow ? (
                <div className="px-3 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-[#00A846] font-display-score text-lg font-extrabold tabular-nums">
                  {timing.liveScore || '0 - 0'}
                </div>
              ) : (
                <div className="px-2.5 py-1 rounded-xl bg-sky-50/70 text-[#0284C7] font-display-score text-base font-extrabold tabular-nums">
                  {match.time}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end space-x-2.5 w-[38%] min-w-0">
              <div className="min-w-0 flex-1 text-right">
                <span className="text-xs sm:text-[13px] font-bold text-slate-900 truncate block">
                  {demoLocked ? 'Équipe Ext.' : match.team2}
                </span>
                {!demoLocked && (timing.awayYellow > 0 || timing.awayRed > 0) && (
                  <div className="flex items-center justify-end space-x-1.5 mt-0.5 text-[10px] font-bold tabular-nums">
                    {timing.awayYellow > 0 && (
                      <span className="inline-flex items-center space-x-0.5 text-amber-600">
                        <span className="inline-block w-2 h-2.5 rounded-[1px] bg-amber-400" />
                        <span>{timing.awayYellow}</span>
                      </span>
                    )}
                    {timing.awayRed > 0 && (
                      <span className="inline-flex items-center space-x-0.5 text-red-600">
                        <span className="inline-block w-2 h-2.5 rounded-[1px] bg-red-500" />
                        <span>{timing.awayRed}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
              <TeamLogo teamName={demoLocked ? 'WS' : match.team2} size="w-9 h-9" />
            </div>
          </div>

          {!demoLocked && (timing.latestSub || timing.subCountHome + timing.subCountAway > 0) && (
            <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-[#00A846] bg-emerald-50/80 rounded-lg px-2.5 py-1">
              <span className="truncate font-semibold">
                ⇄ {timing.latestSub || `${timing.subCountHome + timing.subCountAway} changement(s)`}
              </span>
              {timing.subCountHome + timing.subCountAway > 0 && (
                <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                  {timing.subCountHome}-{timing.subCountAway} rempl.
                </span>
              )}
            </div>
          )}

          {/* Footer */}
          <div className="flex justify-between items-center mt-3 pt-2.5 border-t border-slate-100 text-[11px] gap-2">
            <div className="flex items-center space-x-1.5 text-slate-500 tabular-nums min-w-0 truncate">
              {demoLocked ? (
                <span className="text-[#0284C7] font-bold text-[11px]">Verrouillé</span>
              ) : isWon ? (
                <span className="text-[#00A846] font-extrabold text-[11px]">
                  GAGNÉ · Cote {match.odds}
                </span>
              ) : isLost ? (
                <span className="text-red-600 font-extrabold text-[11px]">
                  PERDU · Cote {match.odds}
                </span>
              ) : (
                <>
                  <span>
                    Cote <strong className="text-slate-900">{match.odds}</strong>
                  </span>
                  {match.points !== undefined && match.points > 0 && (
                    <span className="text-[#0284C7] font-bold">· {match.points} pts</span>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center space-x-2 shrink-0">
              {!demoLocked && !isEnded && onOpenLiveStream && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenLiveStream(`${match.team1} ${match.team2}`);
                  }}
                  className="px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0284C7] text-[10px] font-extrabold inline-flex items-center space-x-1 whitespace-nowrap transition-colors"
                >
                  <Tv size={11} />
                  <span>TV</span>
                </button>
              )}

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
                className="text-[11px] font-bold text-[#0284C7] hover:text-slate-950 transition-colors inline-flex items-center space-x-0.5 whitespace-nowrap"
              >
                <span>Pronos</span>
                <ChevronRight size={13} />
              </button>
            </div>
          </div>
        </div>

        {demoLocked && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-white/75 backdrop-blur-[2px] p-3 text-center">
            <div className="w-8 h-8 rounded-full bg-white border border-[#0EA5E9]/60 flex items-center justify-center text-[#0284C7] shadow-lg mb-1">
              <Lock size={14} />
            </div>
            <p className="text-xs font-extrabold text-slate-900">Pronostic verrouillé</p>
            <p className="text-[10px] text-slate-600 font-medium mt-0.5">
              Créez un compte pour débloquer ce match
            </p>
          </div>
        )}
      </motion.div>
    );
  };

  const renderLeagueGroups = (groups: LeagueGroup[], keyPrefix: string) => (
    <div className="space-y-4">
      {groups.map((group) => {
        const isCollapsed = Boolean(collapsedLeagues[`${keyPrefix}-${group.key}`]);
        return (
          <section key={`${keyPrefix}-grp-${group.key}`} className="space-y-2.5">
            <button
              type="button"
              onClick={() => toggleLeagueCollapse(`${keyPrefix}-${group.key}`)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 flex items-center justify-between gap-2 transition-colors"
            >
              <div className="flex items-center space-x-2 min-w-0">
                <LeagueLogo leagueName={group.league} sport={group.sport} size="w-5 h-5" />
                <span className="text-xs font-extrabold text-slate-900 truncate">
                  {group.league}
                </span>
                <span className="text-[11px] text-slate-400 font-medium shrink-0">
                  · {getSportEmoji(group.sport)}
                </span>
              </div>
              <div className="flex items-center space-x-2 text-[11px] text-slate-500 font-bold tabular-nums shrink-0">
                <span>{group.matches.length}</span>
                {isCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              </div>
            </button>

            {!isCollapsed && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {group.matches.map((match) => renderMatchCard(match, keyPrefix, false))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );

  return (
    <div className="relative h-full w-full overflow-hidden bg-white">
      <div className="relative z-10 h-full w-full overflow-y-auto overscroll-y-contain scrollbar-none bg-white">
        <div className="max-w-6xl mx-auto pb-24 pt-3 px-4 sm:px-6 w-full space-y-4">
          {/* Top Greeting & FootyLive Quick Actions */}
          <div className="space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div>
                <p className="text-[11px] text-slate-500 font-medium">Bonjour</p>
                <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
                  {user.name || 'Parieur Pro'}
                </h2>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <PWAInstallButton compact />
                {onOpenDirectory && (
                  <button
                    type="button"
                    onClick={onOpenDirectory}
                    className="min-h-[40px] flex items-center space-x-1 bg-slate-100 hover:bg-slate-200 border border-slate-200 px-3 py-1.5 rounded-xl transition-colors whitespace-nowrap"
                    title="Notes Joueurs & Pages Clubs"
                  >
                    <Award size={14} className="text-[#0284C7]" />
                    <span className="text-[11px] font-bold text-slate-900">Vestiaire</span>
                  </button>
                )}

                {onOpenLiveStream && (
                  <button
                    type="button"
                    onClick={() => onOpenLiveStream()}
                    className="min-h-[40px] flex items-center space-x-1.5 bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] text-white px-3 py-1.5 rounded-xl shadow-sm shadow-[#0EA5E9]/25 hover:opacity-95 transition-opacity whitespace-nowrap"
                  >
                    <Tv size={14} />
                    <span className="text-xs font-extrabold">TV Live</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onOpenLiveCenter?.()}
                  className="min-h-[40px] flex items-center space-x-1.5 bg-emerald-50 border border-emerald-200 hover:border-[#00A846] px-3 py-1.5 rounded-xl transition-colors whitespace-nowrap"
                >
                  <Flame size={14} className="text-[#00A846]" />
                  <span className="text-xs font-extrabold text-slate-900">Direct</span>
                  {liveFeedCount > 0 && (
                    <span className="text-[#00A846] text-xs font-black tabular-nums">
                      · {liveFeedCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search size={15} className="absolute left-3.5 top-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher une équipe, compétition ou numéro..."
                className="w-full min-h-[44px] bg-slate-50 border border-slate-200 rounded-2xl pl-10 pr-10 py-2.5 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:border-[#0EA5E9] focus:bg-white outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-900 p-1"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          {/* FootyLive Live Scoreboard Ticker (horizontal rapid scan strip when matches are live) */}
          {liveTickerMatches.length > 0 && (
            <section className="rounded-2xl bg-gradient-to-r from-[#0B1726] via-[#0F243D] to-[#0A2E1D] p-3 text-white shadow-md">
              <div className="flex items-center justify-between mb-2 px-1">
                <span className="text-[11px] font-extrabold tracking-wide text-[#7DD3FC] inline-flex items-center space-x-1.5">
                  <Radio size={12} className="text-[#00C853]" />
                  <span>En direct sur le terrain ({liveTickerMatches.length})</span>
                </span>
                {onOpenLiveStream && (
                  <button
                    type="button"
                    onClick={() => onOpenLiveStream()}
                    className="text-[11px] font-bold text-[#38BDF8] hover:text-white inline-flex items-center space-x-1 whitespace-nowrap"
                  >
                    <Tv size={12} />
                    <span>Regarder en TV</span>
                  </button>
                )}
              </div>

              <div
                data-no-tab-swipe="true"
                className="flex space-x-2.5 overflow-x-auto scrollbar-none pb-0.5"
              >
                {liveTickerMatches.map((lm) => {
                  const t = getTiming(lm);
                  return (
                    <button
                      key={`ticker-${lm.id}`}
                      type="button"
                      onClick={() => onSelectMatch(lm)}
                      className="min-w-[210px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 px-3 py-2 text-left transition-colors shrink-0"
                    >
                      <div className="flex items-center justify-between text-[10px] text-zinc-300 mb-1">
                        <span className="truncate max-w-[130px]">{lm.league}</span>
                        <span className="text-[#00C853] font-black tabular-nums">
                          {t.displayClock}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs font-bold tabular-nums">
                        <span className="truncate flex-1">{lm.team1}</span>
                        <span className="px-2 py-0.5 rounded bg-black/35 text-[#38BDF8] font-display-score text-sm font-extrabold">
                          {t.liveScore || '0-0'}
                        </span>
                        <span className="truncate flex-1 text-right">{lm.team2}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Rolling Matchday Calendar Strip */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <div className="flex items-center space-x-2 min-w-0">
                <Calendar size={14} className="text-[#0284C7] flex-shrink-0" />
                <span className="text-xs font-extrabold text-slate-900 truncate">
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
                    className="min-h-[34px] px-2.5 rounded-lg bg-sky-50 border border-sky-200 text-[#0284C7] text-[11px] font-bold hover:bg-sky-100 transition-colors"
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
                  className="min-h-[34px] min-w-[34px] rounded-lg bg-slate-100 border border-slate-200 text-slate-700 hover:text-slate-950 flex items-center justify-center transition-colors"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(shiftDateStr(selectedDate, 1));
                    setHomeView('matchs');
                  }}
                  aria-label="Jour suivant"
                  className="min-h-[34px] min-w-[34px] rounded-lg bg-slate-100 border border-slate-200 text-slate-700 hover:text-slate-950 flex items-center justify-center transition-colors"
                >
                  <ChevronRight size={14} />
                </button>
                <div className="relative">
                  <button
                    type="button"
                    aria-label="Ouvrir le calendrier"
                    className="min-h-[34px] min-w-[34px] rounded-lg bg-slate-100 border border-slate-200 text-[#0284C7] flex items-center justify-center hover:border-[#0EA5E9]/50 transition-colors"
                  >
                    <Calendar size={14} />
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
                    className={`min-h-[54px] py-1.5 px-1 rounded-xl border text-center transition-all flex flex-col items-center justify-center ${
                      isSelected
                        ? 'bg-gradient-to-b from-[#0284C7] to-[#0EA5E9] border-transparent text-white shadow-md shadow-[#0EA5E9]/25'
                        : isToday
                        ? 'bg-sky-50 border-[#0EA5E9]/45 text-slate-900'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className={`text-[9px] uppercase font-bold ${
                        isSelected ? 'text-white/90' : 'text-slate-500'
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
                            : 'bg-[#00A846]'
                          : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Segmented View Switcher */}
          <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-2xl border border-slate-200">
            <button
              type="button"
              onClick={() => setHomeView('matchs')}
              className={`min-h-[40px] px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 whitespace-nowrap ${
                homeView === 'matchs'
                  ? 'bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] text-white shadow'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <Trophy size={13} />
              <span>Matchs</span>
              <span className="text-[10px] opacity-85 tabular-nums">({filteredMatches.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setHomeView('favoris')}
              className={`min-h-[40px] px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 whitespace-nowrap ${
                homeView === 'favoris'
                  ? 'bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] text-white shadow'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <Heart size={13} />
              <span>Favoris</span>
              <span className="text-[10px] opacity-85 tabular-nums">({favoriteMatches.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setHomeView('termines')}
              className={`min-h-[40px] px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 whitespace-nowrap ${
                homeView === 'termines'
                  ? 'bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] text-white shadow'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <History size={13} />
              <span>Terminés</span>
              <span className="text-[10px] opacity-85 tabular-nums">({pastMatches.length})</span>
            </button>
          </div>

          {/* VIEW 1: MATCHS DU JOUR / DATE */}
          {homeView === 'matchs' && (
            <div className="space-y-5">
              {/* Status + Competition Filter Row (FootyLive organization) */}
              {baseDayMatches.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center space-x-1.5 overflow-x-auto scrollbar-none pb-0.5">
                    {(
                      [
                        { id: 'all', label: 'Tout voir' },
                        { id: 'live', label: 'En direct' },
                        { id: 'upcoming', label: 'À venir' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setStatusFilter(st.id)}
                        className={`min-h-[34px] px-3 rounded-xl text-[11px] font-bold whitespace-nowrap border transition-colors ${
                          statusFilter === st.id
                            ? st.id === 'live'
                              ? 'bg-[#00A846] border-[#00A846] text-white'
                              : 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-600 hover:text-slate-950'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}

                    {availableLeaguesForDay.length > 2 &&
                      availableLeaguesForDay.map((lg) => (
                        <button
                          key={lg}
                          type="button"
                          onClick={() => setSelectedLeagueFilter(lg)}
                          className={`min-h-[34px] px-3 rounded-xl text-[11px] font-semibold whitespace-nowrap border transition-colors ${
                            selectedLeagueFilter === lg
                              ? 'bg-sky-50 border-[#0284C7] text-[#0284C7]'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {lg}
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {/* FootyLive Pinned Favorite Matches at Top */}
              {pinnedMatches.length > 0 && searchQuery === '' && selectedLeagueFilter === 'Toutes' && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between px-0.5">
                    <h3 className="text-xs font-extrabold text-slate-900 flex items-center space-x-1.5">
                      <Pin size={13} className="text-[#0284C7]" />
                      <span>Matchs Épinglés</span>
                    </h3>
                    <span className="text-[11px] text-slate-500 font-semibold tabular-nums">
                      {pinnedMatches.length} suivi{pinnedMatches.length > 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {pinnedMatches.slice(0, 4).map((m) => renderMatchCard(m, 'pinned', true))}
                  </div>
                </section>
              )}

              {/* À la Une Spotlight */}
              {carouselMatches.length > 0 && searchQuery === '' && isViewingToday && (
                <div className="space-y-2.5">
                  <div className="flex justify-between items-center px-0.5">
                    <h3 className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center space-x-1.5">
                      <Trophy size={13} className="text-[#0284C7]" />
                      <span>À la Une</span>
                    </h3>
                    <span className="text-[10px] text-[#0284C7] font-semibold tabular-nums">
                      {activeCarouselIndex + 1} / {carouselMatches.length}
                    </span>
                  </div>

                  <div className="relative overflow-hidden rounded-2xl p-[1.5px] bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#16A34A] shadow-sm">
                    <div className="bg-white rounded-2xl p-4 relative">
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
                                    size="w-5 h-5"
                                  />
                                  <span className="text-slate-900 font-bold truncate">
                                    {formatSportWithEmoji(match.sport)} · {demoLocked ? 'Compétition' : match.league}
                                  </span>
                                  {!demoLocked && timing.isHalfTime && (
                                    <span className="text-amber-700 font-black flex-shrink-0">
                                      · Mi-temps
                                    </span>
                                  )}
                                  {!demoLocked && timing.isLiveNow && !timing.isHalfTime && (
                                    <span className="text-[#00A846] font-extrabold flex-shrink-0 tabular-nums">
                                      · {timing.displayClock}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center space-x-2 flex-shrink-0">
                                  <MatchCountdown
                                    match={match}
                                    liveFeed={liveFeed}
                                    demoLocked={demoLocked}
                                    className="text-slate-500 font-medium"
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
                                  <span className="text-xs font-bold text-slate-900 text-center truncate w-full">
                                    {demoLocked ? 'Équipe 1' : match.team1}
                                  </span>
                                </div>

                                <div className="flex flex-col items-center justify-center w-1/3">
                                  {demoLocked ? (
                                    <span className="text-sm font-black text-slate-400 tabular-nums">?-?</span>
                                  ) : timing.isLiveNow ? (
                                    <>
                                      <span className="font-display-score text-2xl font-extrabold text-[#00A846] tabular-nums">
                                        {timing.liveScore || '0 - 0'}
                                      </span>
                                      <span className="text-[10px] text-[#0284C7] font-bold tabular-nums">
                                        {timing.displayClock}
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <span className="font-display-score text-xl font-extrabold text-slate-900 tabular-nums">
                                        {match.time}
                                      </span>
                                      <span className="text-[10px] text-slate-500 uppercase font-bold mt-0.5">
                                        Affiche du jour
                                      </span>
                                    </>
                                  )}
                                </div>

                                <div className="flex flex-col items-center space-y-1.5 w-1/3">
                                  <TeamLogo teamName={demoLocked ? 'WS' : match.team2} size="w-11 h-11" />
                                  <span className="text-xs font-bold text-slate-900 text-center truncate w-full">
                                    {demoLocked ? 'Équipe 2' : match.team2}
                                  </span>
                                </div>
                              </div>

                              <div className="flex justify-between items-center pt-2 border-t border-slate-100 text-[11px] gap-2">
                                <div className="flex items-center space-x-2 text-slate-500 tabular-nums">
                                  <span>
                                    Cote <span className="text-slate-900 font-bold">{demoLocked ? '?.??' : match.odds}</span>
                                  </span>
                                  {!demoLocked && match.points !== undefined && match.points > 0 && (
                                    <span className="text-[#0284C7] font-semibold">· {match.points} pts</span>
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
                                  className="text-[11px] font-bold text-[#0284C7] hover:text-black transition-colors inline-flex items-center space-x-0.5 whitespace-nowrap shrink-0"
                                >
                                  <span>Voir les pronostics</span>
                                  <ChevronRight size={13} />
                                </button>
                              </div>
                            </div>

                            {demoLocked && (
                              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-white/75 backdrop-blur-[2px] rounded-xl p-4 text-center">
                                <div className="w-9 h-9 rounded-full bg-white border border-[#0EA5E9]/60 flex items-center justify-center text-[#0284C7] shadow-lg mb-1">
                                  <Lock size={16} />
                                </div>
                                <p className="text-xs font-extrabold text-slate-900">Pronostic verrouillé</p>
                                <p className="text-[10px] text-slate-600 font-medium mt-0.5">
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

              {/* Scores Exacts Carousel */}
              {exactScoreMatches.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex justify-between items-center px-0.5">
                    <h3 className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center space-x-1.5">
                      <Target size={13} className="text-[#0284C7]" />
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
                          className="p-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 hover:text-black transition-colors"
                        >
                          <ChevronLeft size={13} />
                        </button>
                        <button
                          type="button"
                          aria-label="Score exact suivant"
                          onClick={() =>
                            exactScoresTrackRef.current?.scrollBy({ left: 280, behavior: 'smooth' })
                          }
                          className="p-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 hover:text-black transition-colors"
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
                          className={`w-[82%] sm:w-[300px] flex-shrink-0 snap-start rounded-2xl p-[1.5px] cursor-pointer shadow-sm ${
                            demoLocked
                              ? 'bg-slate-200'
                              : 'bg-gradient-to-r from-[#0284C7]/75 to-[#16A34A]/75'
                          }`}
                        >
                          <div className="bg-white rounded-2xl p-3.5 h-full relative overflow-hidden">
                            <div className={demoLocked ? 'blur-[7px] select-none pointer-events-none opacity-45 space-y-2.5' : 'space-y-2.5'}>
                              <div className="flex items-center justify-between gap-2 text-[10px]">
                                <div className="flex items-center space-x-1.5 min-w-0">
                                  <LeagueLogo
                                    leagueName={demoLocked ? '' : match.league}
                                    sport={match.sport}
                                    size="w-5 h-5"
                                  />
                                  <span className="text-slate-700 font-bold truncate">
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
                                  <span className="text-[11px] font-bold text-slate-900 text-center truncate w-full">
                                    {demoLocked ? 'Équipe 1' : match.team1}
                                  </span>
                                </div>

                                <div className="flex flex-col items-center justify-center w-[32%]">
                                  <span className="text-[9px] text-[#0284C7] uppercase font-black tracking-wider mb-0.5">
                                    Score Exact
                                  </span>
                                  <span className="text-xs font-black text-slate-900 tabular-nums">
                                    {demoLocked ? '?-?' : match.time}
                                  </span>
                                </div>

                                <div className="flex flex-col items-center space-y-1 w-[34%]">
                                  <TeamLogo teamName={demoLocked ? 'WS' : match.team2} size="w-9 h-9" />
                                  <span className="text-[11px] font-bold text-slate-900 text-center truncate w-full">
                                    {demoLocked ? 'Équipe 2' : match.team2}
                                  </span>
                                </div>
                              </div>

                              <div className="flex justify-between items-center pt-2 border-t border-slate-100 text-[10px] tabular-nums gap-2">
                                <span className="text-slate-500">
                                  Cote <span className="text-slate-900 font-bold">{demoLocked ? '?.??' : match.odds}</span>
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
                                  className="text-[10px] font-bold text-[#0284C7] hover:text-black transition-colors inline-flex items-center space-x-0.5 whitespace-nowrap shrink-0"
                                >
                                  <span>Pronos</span>
                                  <ChevronRight size={12} />
                                </button>
                              </div>
                            </div>

                            {demoLocked && (
                              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-white/75 backdrop-blur-[2px] p-3 text-center">
                                <div className="w-8 h-8 rounded-full bg-white border border-[#0EA5E9]/60 flex items-center justify-center text-[#0284C7] shadow-lg mb-1">
                                  <Lock size={14} />
                                </div>
                                <p className="text-xs font-extrabold text-slate-900">Score exact verrouillé</p>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Skeleton Loader during initial fetch OR League-grouped Matches */}
              {matches.length === 0 && showInitialSkeleton ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={`skel-${idx}`}
                      className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3 animate-pulse"
                    >
                      <div className="flex justify-between items-center">
                        <div className="h-3 w-28 rounded bg-slate-200" />
                        <div className="h-3 w-12 rounded bg-slate-200" />
                      </div>
                      <div className="flex items-center justify-between py-2">
                        <div className="flex items-center space-x-2 w-1/3">
                          <div className="w-8 h-8 rounded-full bg-slate-200" />
                          <div className="h-3 w-20 rounded bg-slate-200" />
                        </div>
                        <div className="h-6 w-14 rounded-xl bg-slate-200" />
                        <div className="flex items-center justify-end space-x-2 w-1/3">
                          <div className="h-3 w-20 rounded bg-slate-200" />
                          <div className="w-8 h-8 rounded-full bg-slate-200" />
                        </div>
                      </div>
                      <div className="h-3 w-full rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
              ) : groupedDayMatches.length > 0 ? (
                renderLeagueGroups(groupedDayMatches, 'day')
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 text-center space-y-3">
                  <Trophy size={32} className="mx-auto text-slate-400" />
                  <p className="text-sm font-bold text-slate-900">
                    {statusFilter !== 'all' || selectedLeagueFilter !== 'Toutes'
                      ? 'Aucun match pour ces filtres'
                      : isViewingToday
                      ? exactScoreMatches.length > 0
                        ? 'Aucun autre match en cours ou à venir'
                        : 'Aucun match actif pour le moment'
                      : `Aucun match prévu le ${formatDisplayDate(selectedDate)}`}
                  </p>
                  <p className="text-xs text-slate-500">
                    {statusFilter !== 'all' || selectedLeagueFilter !== 'Toutes'
                      ? 'Réinitialisez le filtre pour voir tous les matchs du jour.'
                      : isViewingToday
                      ? pastMatches.length > 0
                        ? 'Les matchs terminés sont disponibles dans l’onglet Terminés.'
                        : 'Les prochains matchs et pronostics s’afficheront ici automatiquement.'
                      : 'Utilisez le calendrier ci-dessus pour consulter une autre journée.'}
                  </p>
                  {statusFilter !== 'all' || selectedLeagueFilter !== 'Toutes' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('all');
                        setSelectedLeagueFilter('Toutes');
                      }}
                      className="min-h-[40px] mt-1 px-4 py-2 rounded-xl bg-[#0284C7] text-white text-xs font-bold"
                    >
                      Tout afficher
                    </button>
                  ) : isViewingToday && pastMatches.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setHomeView('termines')}
                      className="min-h-[40px] mt-1 px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-900 text-xs font-bold transition-colors"
                    >
                      Voir les matchs terminés ({pastMatches.length})
                    </button>
                  ) : !isViewingToday ? (
                    <button
                      type="button"
                      onClick={() => setSelectedDate(todayStr)}
                      className="min-h-[40px] mt-1 px-4 py-2 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] text-white text-xs font-bold shadow"
                    >
                      Revenir à aujourd&apos;hui
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          )}

          {/* VIEW 2: FAVORIS */}
          {homeView === 'favoris' && (
            <div className="space-y-3">
              {favoriteMatches.length === 0 ? (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 text-center space-y-2.5">
                  <Heart size={30} className="mx-auto text-slate-400" />
                  <p className="text-sm font-bold text-slate-900">Aucun match en favori</p>
                  <p className="text-xs text-slate-500">
                    Appuyez sur le cœur d’un match pour l’épingler en haut de votre accueil.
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
              {groupedPastMatches.length > 0 ? (
                renderLeagueGroups(groupedPastMatches, 'past')
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 text-center space-y-2.5">
                  <History size={30} className="mx-auto text-slate-400" />
                  <p className="text-sm font-bold text-slate-900">Aucun match terminé</p>
                  <p className="text-xs text-slate-500">
                    Les matchs qui passent en Terminé s’affichent automatiquement ici.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
