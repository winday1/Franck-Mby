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
  PauseCircle,
  X,
  Award,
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
  onOpenDirectory,
}: HomeTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [homeView, setHomeView] = useState<'matchs' | 'favoris' | 'termines'>('matchs');
  const [carouselIndex, setCarouselIndex] = useState(0);
  const exactScoresTrackRef = React.useRef<HTMLDivElement | null>(null);
  const nowMs = useCoarseNowMs(true, 20_000);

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

  // High-confidence Exact Scores Carousel (shown ONLY when exactScoreMatches.length > 0)
  const exactScoreMatches = matches.filter((m) => {
    if (!isExactScoreMatch(m)) return false;
    if (!matchesSearch(m)) return false;
    if (isMatchEffectivelyFinished(m)) return false;
    return m.date === selectedDate;
  });

  // Active standalone matches for selected date (on today, finished live matches move to Terminés!)
  const filteredMatches = useMemo(() => {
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

    // Live matches first, then chronological kickoff
    return [...list].sort((a, b) => {
      const ta = getTiming(a);
      const tb = getTiming(b);
      const aLive = ta.isLiveNow && !ta.isFinished ? 1 : 0;
      const bLive = tb.isLiveNow && !tb.isFinished ? 1 : 0;
      if (aLive !== bLive) return bLive - aLive;
      return `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
    });
  }, [matches, searchQuery, isViewingToday, selectedDate, todayStr, timingByMatchId]);

  // Matchs Passés / Terminés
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
        className={`p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden shadow-sm ${
          demoLocked
            ? 'bg-slate-50 border-slate-200'
            : isWon
            ? 'bg-emerald-50 border-emerald-400'
            : isLost
            ? 'bg-red-50 border-red-300'
            : 'bg-white border-slate-200 hover:border-[#0EA5E9]/60'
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
                  <span className="text-slate-700 font-semibold truncate">
                    {demoLocked ? 'Compétition' : match.league}
                  </span>
                </div>
              )}

              {!demoLocked && isEnded ? (
                <span className="bg-slate-100 border border-slate-300 text-slate-800 font-bold px-2 py-0.5 rounded-md uppercase flex-shrink-0">
                  Fin
                </span>
              ) : !demoLocked && timing.isHalfTime ? (
                <span className="bg-amber-50 border border-amber-300 text-amber-700 font-black px-2 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0">
                  <PauseCircle size={10} />
                  <span>Half-time</span>
                </span>
              ) : !demoLocked && timing.isLiveNow ? (
                <span className="bg-sky-50 border border-[#0EA5E9]/40 text-[#0284C7] font-bold px-2 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0 tabular-nums">
                  <Radio size={9} className="animate-pulse" />
                  <span>EN DIRECT · {timing.displayClock}</span>
                </span>
              ) : !demoLocked && match.isPreMatch ? (
                <span className="bg-slate-100 text-slate-700 font-semibold px-2 py-0.5 rounded-md flex-shrink-0">
                  Avant-match
                </span>
              ) : null}

              {!demoLocked && timing.hasVar && (
                <span
                  title={timing.varLabel || 'Intervention VAR'}
                  className="bg-sky-50 border border-sky-300 text-[#0284C7] font-black px-1.5 py-0.5 rounded text-[9px] tracking-wider flex-shrink-0"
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
                  className="text-slate-500 font-medium"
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
                <span className="text-xs font-bold text-slate-900 truncate block">
                  {demoLocked ? 'Équipe Domicile' : match.team1}
                </span>
                {!demoLocked && (timing.homeYellow > 0 || timing.homeRed > 0) && (
                  <div className="flex items-center space-x-1.5 mt-0.5 text-[9px] font-bold tabular-nums">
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
                <>
                  <span className="text-sm font-black text-slate-900 tabular-nums">
                    {timing.liveScore || (match.score && match.score !== 'À venir' ? match.score : 'FIN')}
                  </span>
                  <span className="text-[9px] text-slate-500 font-semibold mt-0.5">Score final</span>
                </>
              ) : timing.isLiveNow ? (
                <>
                  <span className="text-sm font-black text-[#00A846] tabular-nums">
                    {timing.liveScore || '0 - 0'}
                  </span>
                  <span className="text-[9px] text-[#0284C7] font-bold mt-0.5 tabular-nums">
                    {timing.displayClock}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-xs font-black text-slate-900 tabular-nums">{match.time}</span>
                  <span className="text-[9px] text-slate-400 font-semibold mt-0.5 uppercase">VS</span>
                </>
              )}
            </div>

            <div className="flex items-center justify-end space-x-2.5 w-[38%] min-w-0">
              <div className="min-w-0 flex-1 text-right">
                <span className="text-xs font-bold text-slate-900 truncate block">
                  {demoLocked ? 'Équipe Ext.' : match.team2}
                </span>
                {!demoLocked && (timing.awayYellow > 0 || timing.awayRed > 0) && (
                  <div className="flex items-center justify-end space-x-1.5 mt-0.5 text-[9px] font-bold tabular-nums">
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
              <TeamLogo teamName={demoLocked ? 'WS' : match.team2} size="w-8 h-8" />
            </div>
          </div>

          {!demoLocked && (timing.latestSub || timing.subCountHome + timing.subCountAway > 0) && (
            <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1">
              <span className="truncate font-semibold">
                ⇄ {timing.latestSub || `${timing.subCountHome + timing.subCountAway} changement(s)`}
              </span>
              {timing.subCountHome + timing.subCountAway > 0 && (
                <span className="text-[9px] text-slate-500 tabular-nums shrink-0">
                  {timing.subCountHome}-{timing.subCountAway} rempl.
                </span>
              )}
            </div>
          )}

          {/* Footer with status/odds on left and "Voir les pronostics >" at bottom-right */}
          <div className="flex justify-between items-center mt-3 pt-2.5 border-t border-slate-100 text-[11px] gap-2">
            <div className="flex items-center space-x-2 text-slate-500 tabular-nums min-w-0 truncate">
              {demoLocked ? (
                <span className="text-[#0284C7] font-bold text-[10px]">Verrouillé</span>
              ) : isWon ? (
                <span className="text-[#00A846] font-bold text-[10px]">GAGNÉ · Cote {match.odds}</span>
              ) : isLost ? (
                <span className="text-red-600 font-bold text-[10px]">PERDU · Cote {match.odds}</span>
              ) : (
                <>
                  <span>
                    Cote <span className="text-slate-900 font-bold">{match.odds}</span>
                  </span>
                  {match.points !== undefined && match.points > 0 && (
                    <span className="text-[#0284C7] font-semibold">· {match.points} pts</span>
                  )}
                </>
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
    <div className="space-y-5">
      {groups.map((group) => (
        <section key={`${keyPrefix}-grp-${group.key}`} className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center space-x-2 min-w-0">
              <LeagueLogo leagueName={group.league} sport={group.sport} size="w-5 h-5" />
              <span className="text-xs font-bold text-slate-900 truncate">
                {group.league}
              </span>
              <span className="text-[10px] text-slate-500 font-medium flex-shrink-0">
                {getSportEmoji(group.sport)}
              </span>
            </div>
            <span className="text-[10px] font-semibold text-slate-500 tabular-nums flex-shrink-0">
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

  return (
    <div className="relative h-full w-full overflow-hidden bg-white">
      {/* Scrollable Foreground Content */}
      <div className="relative z-10 h-full w-full overflow-y-auto overscroll-y-contain scrollbar-none bg-white">
        <div className="pb-24 pt-3 px-4 sm:px-6 w-full space-y-5">
          {/* Header + Search */}
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <div>
                <p className="text-[11px] text-slate-500 font-medium">Bonjour 👋</p>
                <h2 className="text-lg font-bold text-black tracking-tight">
                  {user.name || 'Parieur Pro'}
                </h2>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <PWAInstallButton compact />
                {onOpenDirectory && (
                  <button
                    type="button"
                    onClick={onOpenDirectory}
                    className="flex items-center space-x-1 bg-amber-50 border border-amber-300/70 hover:border-amber-400 px-2.5 py-1.5 rounded-xl transition-colors"
                    title="Notes Joueurs & Pages Clubs"
                  >
                    <Award size={14} className="text-amber-600" />
                    <span className="text-[11px] font-bold text-amber-900">Joueurs &amp; Clubs</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenLiveCenter?.()}
                  className="flex items-center space-x-1.5 bg-slate-100 border border-slate-200 hover:border-[#0EA5E9]/60 px-3 py-1.5 rounded-xl transition-colors"
                >
                  <Flame size={14} className="text-[#0284C7]" />
                  <span className="text-xs font-bold text-black">WeScore Live</span>
                  {liveFeedCount > 0 && (
                    <span className="bg-[#0EA5E9] text-white text-[9px] font-black px-1.5 py-0.2 rounded tabular-nums">
                      {liveFeedCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            <div className="relative">
              <Search size={15} className="absolute left-3.5 top-3 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher une équipe, compétition..."
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-10 pr-9 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:border-[#0EA5E9] focus:bg-white outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-900"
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
                <Calendar size={14} className="text-[#0284C7] flex-shrink-0" />
                <span className="text-xs font-bold text-slate-900 truncate">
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
                    className="px-2 py-1 rounded-lg bg-sky-50 border border-sky-200 text-[#0284C7] text-[10px] font-bold hover:bg-sky-100 transition-colors"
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
                  className="p-1.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 hover:text-black transition-colors"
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
                  className="p-1.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 hover:text-black transition-colors"
                >
                  <ChevronRight size={13} />
                </button>
                <div className="relative">
                  <button
                    type="button"
                    aria-label="Ouvrir le calendrier"
                    className="p-1.5 rounded-lg bg-slate-100 border border-slate-200 text-[#0284C7] hover:border-[#0EA5E9]/50 transition-colors"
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
                            : 'bg-[#0284C7]'
                          : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clean View Switcher Tabs */}
          <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-2xl border border-slate-200">
            <button
              type="button"
              onClick={() => setHomeView('matchs')}
              className={`py-2 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
                homeView === 'matchs'
                  ? 'bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white shadow'
                  : 'text-slate-600 hover:text-black'
              }`}
            >
              <Trophy size={13} />
              <span>Matchs</span>
              <span className="text-[10px] opacity-80 tabular-nums">
                ({filteredMatches.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setHomeView('favoris')}
              className={`py-2 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
                homeView === 'favoris'
                  ? 'bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white shadow'
                  : 'text-slate-600 hover:text-black'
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
                  : 'text-slate-600 hover:text-black'
              }`}
            >
              <History size={13} />
              <span>Terminés</span>
              <span className="text-[10px] opacity-80 tabular-nums">
                ({pastMatches.length})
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
                    <h3 className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center space-x-1.5">
                      <Trophy size={13} className="text-[#0284C7]" />
                      <span>À la Une</span>
                    </h3>
                    <span className="text-[10px] text-[#0284C7] font-semibold tabular-nums">
                      {activeCarouselIndex + 1} / {carouselMatches.length}
                    </span>
                  </div>

                  <div className="relative overflow-hidden rounded-2xl p-[1.5px] bg-gradient-to-r from-[#0284C7]/80 to-[#38BDF8]/80 shadow-sm">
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
                                    size="w-6 h-6"
                                  />
                                  <span className="text-slate-900 font-bold truncate">
                                    {formatSportWithEmoji(match.sport)} · {demoLocked ? 'Compétition' : match.league}
                                  </span>
                                  {!demoLocked && timing.isHalfTime && (
                                    <span className="bg-amber-50 border border-amber-300 text-amber-700 font-black px-1.5 py-0.5 rounded text-[10px] flex-shrink-0">
                                      Half-time
                                    </span>
                                  )}
                                  {!demoLocked && timing.isLiveNow && !timing.isHalfTime && (
                                    <span className="bg-sky-50 border border-sky-300 text-[#0284C7] font-bold px-1.5 py-0.5 rounded text-[10px] inline-flex items-center space-x-1 flex-shrink-0">
                                      <Radio size={9} className="animate-pulse" />
                                      <span>{timing.displayClock}</span>
                                    </span>
                                  )}
                                  {!demoLocked && timing.hasVar && (
                                    <span className="bg-sky-50 border border-sky-300 text-[#0284C7] font-black px-1.5 py-0.5 rounded text-[9px] flex-shrink-0">
                                      VAR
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
                                      <span className="text-lg font-black text-[#00A846] tabular-nums">
                                        {timing.liveScore || '0 - 0'}
                                      </span>
                                      <span className="text-[10px] text-[#0284C7] font-bold tabular-nums">
                                        {timing.displayClock}
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <span className="text-sm font-black text-slate-900 tabular-nums">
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

              {/* Scores Exacts Carousel (only rendered when high-confidence exact scores exist!) */}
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
                              : 'bg-gradient-to-r from-[#0284C7]/75 to-[#38BDF8]/75'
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
                                  <span>Voir les pronostics</span>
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

              {/* League-grouped Matches */}
              {groupedDayMatches.length > 0 ? (
                renderLeagueGroups(groupedDayMatches, 'day')
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 text-center space-y-3">
                  <Trophy size={32} className="mx-auto text-slate-400" />
                  <p className="text-sm font-bold text-slate-900">
                    {isViewingToday
                      ? exactScoreMatches.length > 0
                        ? 'Aucun autre match en cours ou à venir'
                        : 'Aucun match actif pour le moment'
                      : `Aucun match prévu le ${formatDisplayDate(selectedDate)}`}
                  </p>
                  <p className="text-xs text-slate-500">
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
                      className="mt-1 px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-900 text-xs font-bold transition-colors"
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
              {groupedPastMatches.length > 0 ? (
                renderLeagueGroups(groupedPastMatches, 'past')
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 text-center space-y-2.5">
                  <History size={30} className="mx-auto text-slate-400" />
                  <p className="text-sm font-bold text-slate-900">Aucun match terminé</p>
                  <p className="text-xs text-slate-500">
                    Les matchs qui passent en Fin s’affichent automatiquement ici.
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
