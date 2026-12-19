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
  X,
  Award,
  Tv,
  Pin,
} from 'lucide-react';
import {
  Match,
  UserProfile,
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
import { HomeTabSkeleton, MatchListSkeleton, usePageSkeleton } from '../components/Skeletons';

interface HomeTabProps {
  matches: Match[];
  liveFeed?: LiveFeedMatch[];
  user: UserProfile;
  favoriteMatchIds: string[];
  isLoadingData?: boolean;
  isActiveTab?: boolean;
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

function splitScorePair(rawScore?: string | null): [string, string] | null {
  if (!rawScore) return null;
  const m = String(rawScore).trim().match(/(\d+)\s*[-:–]\s*(\d+)/);
  if (!m) return null;
  return [m[1], m[2]];
}

export function HomeTab({
  matches,
  liveFeed,
  user,
  favoriteMatchIds,
  isLoadingData = false,
  isActiveTab = true,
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
  const [carouselIndex, setCarouselIndex] = useState(0);
  const exactScoresTrackRef = React.useRef<HTMLDivElement | null>(null);
  const nowMs = useCoarseNowMs(true, 20_000);
  const showHomeSkeleton = usePageSkeleton(
    Boolean(isLoadingData && matches.length === 0),
    isActiveTab,
    240,
    homeView
  );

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

  /** Iconic BeSoccer Match Row (stacked 2-team rows with time/min on left, score on right) */
  const renderBeSoccerRow = (match: Match, keyPrefix: string, showLeagueHint = false) => {
    const demoLocked = isMatchDemoLocked(match, isDemo, demoUnlockedIds, todayStr);
    const isWon = match.status === 'won';
    const isLost = match.status === 'lost';
    const isFavorite = favoriteMatchIds.includes(match.id);
    const timing = getTiming(match);
    const isEnded = isWon || isLost || timing.isFinished;
    const scorePair = splitScorePair(
      timing.liveScore || (match.score && match.score !== 'À venir' ? match.score : null)
    );

    const statusLeft = demoLocked ? (
      <span className="text-[11px] font-bold text-slate-400 tabular-nums">--:--</span>
    ) : isEnded ? (
      <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-tight">
        FIN
      </span>
    ) : timing.isHalfTime ? (
      <span className="text-[11px] font-black text-amber-600">MT</span>
    ) : timing.isLiveNow ? (
      <span className="flex flex-col items-center leading-tight">
        <span className="text-[11px] font-black text-[#009E40] tabular-nums">
          {timing.displayClock}
        </span>
        <span className="w-1.5 h-1.5 rounded-full bg-[#009E40] animate-pulse mt-0.5" />
      </span>
    ) : (
      <span className="text-[11.5px] font-bold text-slate-600 tabular-nums">
        {match.time}
      </span>
    );

    return (
      <div
        key={`${keyPrefix}-${match.id}`}
        onClick={() => {
          if (demoLocked) {
            onDemoLockedClick?.();
          } else {
            onSelectMatch(match);
          }
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            if (demoLocked) onDemoLockedClick?.();
            else onSelectMatch(match);
          }
        }}
        className={`relative px-3 py-2.5 transition-colors cursor-pointer ${
          demoLocked
            ? 'bg-slate-50/70'
            : isWon
            ? 'bg-emerald-50/55 hover:bg-emerald-50'
            : isLost
            ? 'bg-red-50/45 hover:bg-red-50/80'
            : 'bg-white hover:bg-slate-50'
        } ${timing.isLiveNow && !isEnded && !demoLocked ? 'border-l-[3px] border-l-[#009E40]' : ''}`}
      >
        <div
          className={`flex items-center gap-2.5 ${
            demoLocked ? 'blur-[6px] select-none pointer-events-none opacity-45' : ''
          }`}
        >
          {/* Left status / time / live minute */}
          <div className="w-[46px] shrink-0 flex flex-col items-center justify-center text-center">
            {statusLeft}
            {!demoLocked && timing.hasVar && (
              <span className="text-[9px] font-black text-[#0052A5] mt-0.5 tracking-wider">
                VAR
              </span>
            )}
          </div>

          {/* Middle teams stacked vertically (classic BeSoccer) */}
          <div className="flex-1 min-w-0 border-l border-slate-100 pl-2.5 space-y-1.5">
            {showLeagueHint && (
              <div className="flex items-center space-x-1 text-[10px] text-slate-500 font-semibold mb-0.5">
                <LeagueLogo
                  leagueName={demoLocked ? '' : match.league}
                  sport={match.sport}
                  size="w-3.5 h-3.5"
                />
                <span className="truncate">{demoLocked ? 'Compétition' : match.league}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2 min-w-0">
                <TeamLogo teamName={demoLocked ? 'WS' : match.team1} size="w-5 h-5" />
                <span
                  className={`text-[13px] truncate ${
                    timing.isLiveNow && !isEnded
                      ? 'font-bold text-slate-950'
                      : 'font-semibold text-slate-900'
                  }`}
                >
                  {demoLocked ? 'Équipe Domicile' : match.team1}
                </span>
                {!demoLocked && (timing.homeYellow > 0 || timing.homeRed > 0) && (
                  <span className="inline-flex items-center space-x-1 shrink-0 text-[9px] font-black tabular-nums">
                    {timing.homeYellow > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-amber-600">
                        <span className="w-1.5 h-2 rounded-[1px] bg-amber-400" />
                        {timing.homeYellow}
                      </span>
                    )}
                    {timing.homeRed > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-red-600">
                        <span className="w-1.5 h-2 rounded-[1px] bg-red-500" />
                        {timing.homeRed}
                      </span>
                    )}
                  </span>
                )}
              </div>

              {!demoLocked && scorePair && (isEnded || timing.isLiveNow) ? (
                <span
                  className={`font-display-score text-[17px] leading-none font-extrabold tabular-nums w-5 text-right shrink-0 ${
                    timing.isLiveNow && !isEnded ? 'text-[#009E40]' : 'text-slate-900'
                  }`}
                >
                  {scorePair[0]}
                </span>
              ) : (
                <span className="text-[11px] font-semibold text-slate-300 w-5 text-right shrink-0">
                  -
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2 min-w-0">
                <TeamLogo teamName={demoLocked ? 'WS' : match.team2} size="w-5 h-5" />
                <span
                  className={`text-[13px] truncate ${
                    timing.isLiveNow && !isEnded
                      ? 'font-bold text-slate-950'
                      : 'font-semibold text-slate-900'
                  }`}
                >
                  {demoLocked ? 'Équipe Ext.' : match.team2}
                </span>
                {!demoLocked && (timing.awayYellow > 0 || timing.awayRed > 0) && (
                  <span className="inline-flex items-center space-x-1 shrink-0 text-[9px] font-black tabular-nums">
                    {timing.awayYellow > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-amber-600">
                        <span className="w-1.5 h-2 rounded-[1px] bg-amber-400" />
                        {timing.awayYellow}
                      </span>
                    )}
                    {timing.awayRed > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-red-600">
                        <span className="w-1.5 h-2 rounded-[1px] bg-red-500" />
                        {timing.awayRed}
                      </span>
                    )}
                  </span>
                )}
              </div>

              {!demoLocked && scorePair && (isEnded || timing.isLiveNow) ? (
                <span
                  className={`font-display-score text-[17px] leading-none font-extrabold tabular-nums w-5 text-right shrink-0 ${
                    timing.isLiveNow && !isEnded ? 'text-[#009E40]' : 'text-slate-900'
                  }`}
                >
                  {scorePair[1]}
                </span>
              ) : (
                <span className="text-[11px] font-semibold text-slate-300 w-5 text-right shrink-0">
                  -
                </span>
              )}
            </div>

            {/* Subtle BeSoccer metadata sub-row */}
            {!demoLocked && (
              <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px] tabular-nums">
                <div className="flex items-center space-x-1.5 min-w-0 truncate text-slate-500">
                  {isWon ? (
                    <span className="font-extrabold text-[#009E40]">GAGNÉ</span>
                  ) : isLost ? (
                    <span className="font-extrabold text-red-600">PERDU</span>
                  ) : match.isPreMatch ? (
                    <span className="font-bold text-[#0052A5]">Avant-match</span>
                  ) : !isEnded && !timing.isLiveNow ? (
                    <MatchCountdown
                      match={match}
                      liveFeed={liveFeed}
                      demoLocked={demoLocked}
                      className="text-slate-500 font-medium text-[10px]"
                    />
                  ) : null}
                  {match.odds && (
                    <span>
                      · Cote <strong className="text-slate-700">{match.odds}</strong>
                    </span>
                  )}
                  {match.points !== undefined && match.points > 0 && (
                    <span className="text-[#0052A5] font-bold">· {match.points} pts</span>
                  )}
                  {timing.latestSub && (
                    <span className="text-[#009E40] font-semibold truncate">
                      · ⇄ {timing.latestSub}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right actions: TV shortcut + Favorite star/heart */}
          <div className="flex items-center space-x-0.5 shrink-0">
            {!demoLocked && !isEnded && onOpenLiveStream && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenLiveStream(`${match.team1} ${match.team2}`);
                }}
                aria-label="Regarder en TV Live"
                title="TV Live"
                className="w-8 h-8 rounded-full hover:bg-sky-50 text-[#0052A5] flex items-center justify-center transition-colors"
              >
                <Tv size={14} />
              </button>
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

        {demoLocked && (
          <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-white/75 backdrop-blur-[1.5px] px-3">
            <Lock size={14} className="text-[#0052A5]" />
            <span className="text-xs font-extrabold text-slate-900">
              Match verrouillé · Créez un compte pour débloquer
            </span>
          </div>
        )}
      </div>
    );
  };

  /** Iconic BeSoccer Competition Table Block */
  const renderLeagueGroups = (groups: LeagueGroup[], keyPrefix: string) => (
    <div className="space-y-2.5">
      {groups.map((group) => {
        const isCollapsed = Boolean(collapsedLeagues[`${keyPrefix}-${group.key}`]);
        return (
          <section
            key={`${keyPrefix}-grp-${group.key}`}
            className="bg-white border-y sm:border sm:rounded-lg border-slate-200 overflow-hidden"
          >
            <button
              type="button"
              onClick={() => toggleLeagueCollapse(`${keyPrefix}-${group.key}`)}
              className="w-full min-h-[38px] px-3 py-1.5 bg-[#ECEFF3] hover:bg-[#E3E8EE] border-b border-slate-200 flex items-center justify-between gap-2 transition-colors"
            >
              <div className="flex items-center space-x-2 min-w-0">
                <LeagueLogo leagueName={group.league} sport={group.sport} size="w-4 h-4" />
                <span className="text-[11.5px] font-extrabold text-slate-800 uppercase tracking-tight truncate">
                  {group.league}
                </span>
                <span className="text-[10px] text-slate-400 shrink-0">
                  {getSportEmoji(group.sport)}
                </span>
              </div>
              <div className="flex items-center space-x-1.5 text-[10.5px] text-slate-500 font-bold tabular-nums shrink-0">
                <span>{group.matches.length}</span>
                {isCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              </div>
            </button>

            {!isCollapsed && (
              <div className="divide-y divide-slate-100">
                {group.matches.map((match) => renderBeSoccerRow(match, keyPrefix, false))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#F2F4F7]">
      <div className="relative z-10 h-full w-full overflow-y-auto overscroll-y-contain scrollbar-none">
        {/* Sticky BeSoccer Top White Controls Bar (Date Strip + Underline Tabs) */}
        <div className="sticky top-0 z-20 bg-white border-b border-slate-200 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="max-w-5xl mx-auto">
            {/* Horizontal BeSoccer Rolling Date Strip */}
            <div className="flex items-center border-b border-slate-100 px-1 sm:px-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(shiftDateStr(selectedDate, -1));
                  setHomeView('matchs');
                }}
                aria-label="Jour précédent"
                className="w-8 h-11 shrink-0 flex items-center justify-center text-slate-500 hover:text-slate-900"
              >
                <ChevronLeft size={16} />
              </button>

              <div className="flex-1 grid grid-cols-7 items-stretch">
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
                      className={`relative py-1.5 flex flex-col items-center justify-center transition-colors ${
                        isSelected
                          ? 'text-[#009E40]'
                          : isToday
                          ? 'text-[#0052A5]'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      <span className="text-[9.5px] uppercase font-bold leading-none">
                        {isToday ? 'AUJ' : parts.weekday}
                      </span>
                      <span
                        className={`text-[12px] tabular-nums mt-0.5 leading-none ${
                          isSelected ? 'font-black' : 'font-bold'
                        }`}
                      >
                        {parts.dayNum}
                      </span>
                      <span
                        className={`w-1 h-1 rounded-full mt-1 ${
                          hasMatches
                            ? isSelected
                              ? 'bg-[#009E40]'
                              : 'bg-slate-300'
                            : 'bg-transparent'
                        }`}
                      />
                      {isSelected && (
                        <span className="absolute bottom-0 left-1 right-1 h-[2.5px] bg-[#009E40] rounded-t-full" />
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedDate(shiftDateStr(selectedDate, 1));
                  setHomeView('matchs');
                }}
                aria-label="Jour suivant"
                className="w-8 h-11 shrink-0 flex items-center justify-center text-slate-500 hover:text-slate-900"
              >
                <ChevronRight size={16} />
              </button>

              <div className="relative shrink-0 pr-1">
                <button
                  type="button"
                  aria-label="Choisir une date"
                  className="w-8 h-9 rounded-md hover:bg-slate-100 text-slate-600 flex items-center justify-center"
                >
                  <Calendar size={15} />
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

            {/* BeSoccer Flat Sub-Tabs with Emerald Underline */}
            <div className="grid grid-cols-3 text-center">
              <button
                type="button"
                onClick={() => setHomeView('matchs')}
                className={`relative h-10 text-[12px] font-extrabold uppercase tracking-wide flex items-center justify-center space-x-1.5 transition-colors whitespace-nowrap ${
                  homeView === 'matchs' ? 'text-[#009E40]' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <span>Matchs</span>
                <span className="text-[10.5px] opacity-75 tabular-nums">({filteredMatches.length})</span>
                {homeView === 'matchs' && (
                  <span className="absolute bottom-0 left-3 right-3 h-[2.5px] bg-[#009E40]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setHomeView('favoris')}
                className={`relative h-10 text-[12px] font-extrabold uppercase tracking-wide flex items-center justify-center space-x-1.5 transition-colors whitespace-nowrap ${
                  homeView === 'favoris' ? 'text-[#009E40]' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Heart size={12} />
                <span>Favoris</span>
                <span className="text-[10.5px] opacity-75 tabular-nums">({favoriteMatches.length})</span>
                {homeView === 'favoris' && (
                  <span className="absolute bottom-0 left-3 right-3 h-[2.5px] bg-[#009E40]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setHomeView('termines')}
                className={`relative h-10 text-[12px] font-extrabold uppercase tracking-wide flex items-center justify-center space-x-1.5 transition-colors whitespace-nowrap ${
                  homeView === 'termines' ? 'text-[#009E40]' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <span>Terminés</span>
                <span className="text-[10.5px] opacity-75 tabular-nums">({pastMatches.length})</span>
                {homeView === 'termines' && (
                  <span className="absolute bottom-0 left-3 right-3 h-[2.5px] bg-[#009E40]" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Main Content Stream */}
        <div className="max-w-5xl mx-auto pb-24 pt-2.5 sm:px-3 space-y-2.5">
          {/* Compact Search & Quick Action Bar */}
          <div className="px-3 sm:px-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-1.5 min-w-0">
                <span className="text-[12px] font-extrabold text-slate-900 truncate">
                  {formatDisplayDate(selectedDate)}
                </span>
                {!isViewingToday && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDate(todayStr);
                      setHomeView('matchs');
                    }}
                    className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[#009E40] text-[10px] font-extrabold whitespace-nowrap"
                  >
                    Auj.
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <PWAInstallButton compact />
                {onOpenDirectory && (
                  <button
                    type="button"
                    onClick={onOpenDirectory}
                    className="h-8 px-2.5 rounded-md bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-[11px] font-bold inline-flex items-center space-x-1 whitespace-nowrap"
                  >
                    <Award size={12} className="text-[#0052A5]" />
                    <span className="hidden xs:inline">Vestiaire</span>
                  </button>
                )}
                {onOpenLiveStream && (
                  <button
                    type="button"
                    onClick={() => onOpenLiveStream()}
                    className="h-8 px-2.5 rounded-md bg-[#0052A5] hover:bg-[#00448A] text-white text-[11px] font-extrabold inline-flex items-center space-x-1 whitespace-nowrap"
                  >
                    <Tv size={12} />
                    <span>TV</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenLiveCenter?.()}
                  className="h-8 px-2.5 rounded-md bg-[#009E40] hover:bg-[#008837] text-white text-[11px] font-extrabold inline-flex items-center space-x-1 whitespace-nowrap tabular-nums"
                >
                  <Flame size={12} />
                  <span>Live{liveFeedCount > 0 ? ` ${liveFeedCount}` : ''}</span>
                </button>
              </div>
            </div>

            <div className="relative">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher équipe, ligue ou nº..."
                className="w-full h-9 bg-white border border-slate-200 rounded-lg pl-9 pr-8 text-xs text-slate-900 placeholder-slate-400 focus:border-[#009E40] outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-900"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Horizontal Live Strip (BeSoccer Live Banner) */}
          {liveTickerMatches.length > 0 && (
            <section className="px-3 sm:px-0">
              <div className="bg-[#0B2A1E] text-white rounded-lg p-2.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wide text-[#4ADE80] inline-flex items-center space-x-1.5">
                    <Radio size={12} className="animate-pulse" />
                    <span>En direct ({liveTickerMatches.length})</span>
                  </span>
                  {onOpenLiveStream && (
                    <button
                      type="button"
                      onClick={() => onOpenLiveStream()}
                      className="text-[10.5px] font-bold text-sky-300 hover:text-white inline-flex items-center space-x-1"
                    >
                      <Tv size={11} />
                      <span>TV Live</span>
                    </button>
                  )}
                </div>

                <div
                  data-no-tab-swipe="true"
                  className="flex space-x-2 overflow-x-auto scrollbar-none"
                >
                  {liveTickerMatches.map((lm) => {
                    const t = getTiming(lm);
                    return (
                      <button
                        key={`ticker-${lm.id}`}
                        type="button"
                        onClick={() => onSelectMatch(lm)}
                        className="min-w-[186px] rounded-md bg-white/10 hover:bg-white/15 px-2.5 py-1.5 text-left shrink-0 transition-colors"
                      >
                        <div className="flex items-center justify-between text-[9.5px] text-emerald-100/80 mb-0.5">
                          <span className="truncate max-w-[120px]">{lm.league}</span>
                          <span className="text-[#4ADE80] font-black tabular-nums">
                            {t.displayClock}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1.5 text-[11.5px] font-bold tabular-nums">
                          <span className="truncate flex-1">{lm.team1}</span>
                          <span className="px-1.5 py-0.5 rounded bg-black/35 text-white font-display-score text-xs font-extrabold">
                            {t.liveScore || '0-0'}
                          </span>
                          <span className="truncate flex-1 text-right">{lm.team2}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* VIEW 1: MATCHS */}
          {homeView === 'matchs' && (
            <div className="space-y-2.5">
              {/* Filter chips row */}
              {baseDayMatches.length > 0 && (
                <div
                  data-no-tab-swipe="true"
                  className="flex items-center space-x-1.5 overflow-x-auto scrollbar-none px-3 sm:px-0"
                >
                  {(
                    [
                      { id: 'all', label: 'Tous' },
                      { id: 'live', label: 'En direct' },
                      { id: 'upcoming', label: 'À venir' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStatusFilter(st.id)}
                      className={`h-7 px-2.5 rounded-md text-[11px] font-bold whitespace-nowrap border transition-colors ${
                        statusFilter === st.id
                          ? st.id === 'live'
                            ? 'bg-[#009E40] border-[#009E40] text-white'
                            : 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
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
                        className={`h-7 px-2.5 rounded-md text-[11px] font-semibold whitespace-nowrap border transition-colors ${
                          selectedLeagueFilter === lg
                            ? 'bg-emerald-50 border-[#009E40] text-[#009E40]'
                            : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {lg}
                      </button>
                    ))}
                </div>
              )}

              {/* Pinned Favorites Block */}
              {pinnedMatches.length > 0 && searchQuery === '' && selectedLeagueFilter === 'Toutes' && (
                <section className="bg-white border-y sm:border sm:rounded-lg border-slate-200 overflow-hidden">
                  <div className="h-[34px] px-3 bg-[#E6F4EC] border-b border-emerald-200/70 flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-[#007A33] uppercase tracking-wide flex items-center space-x-1.5">
                      <Pin size={12} />
                      <span>Mes Favoris</span>
                    </span>
                    <span className="text-[10.5px] font-bold text-[#007A33] tabular-nums">
                      {pinnedMatches.length}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {pinnedMatches.slice(0, 4).map((m) => renderBeSoccerRow(m, 'pinned', true))}
                  </div>
                </section>
              )}

              {/* Featured Match of the Day */}
              {carouselMatches.length > 0 && searchQuery === '' && isViewingToday && (
                <section className="bg-white border-y sm:border sm:rounded-lg border-slate-200 overflow-hidden">
                  <div className="h-[32px] px-3 bg-gradient-to-r from-[#054A25] via-[#007D34] to-[#0052A5] flex items-center justify-between text-white">
                    <span className="text-[10.5px] font-extrabold uppercase tracking-wider flex items-center space-x-1.5">
                      <Trophy size={12} />
                      <span>Match à la Une</span>
                    </span>
                    <span className="text-[10px] font-bold opacity-90 tabular-nums">
                      {activeCarouselIndex + 1}/{carouselMatches.length}
                    </span>
                  </div>
                  {(() => {
                    const match = carouselMatches[activeCarouselIndex] || carouselMatches[0];
                    const demoLocked = isMatchDemoLocked(match, isDemo, demoUnlockedIds, todayStr);
                    const timing = getTiming(match);
                    return (
                      <motion.div
                        key={match.id}
                        whileTap={{ scale: 0.99 }}
                        onClick={() => (demoLocked ? onDemoLockedClick?.() : onSelectMatch(match))}
                        className="p-3.5 cursor-pointer relative"
                      >
                        <div className={demoLocked ? 'blur-[6px] opacity-40 pointer-events-none' : ''}>
                          <div className="flex items-center justify-between gap-2 text-center">
                            <div className="flex flex-col items-center w-[36%] space-y-1">
                              <TeamLogo teamName={demoLocked ? 'WS' : match.team1} size="w-10 h-10" />
                              <span className="text-xs font-bold text-slate-900 truncate w-full">
                                {demoLocked ? 'Équipe 1' : match.team1}
                              </span>
                            </div>

                            <div className="flex flex-col items-center w-[28%]">
                              {timing.isLiveNow ? (
                                <>
                                  <span className="font-display-score text-2xl font-extrabold text-[#009E40] tabular-nums leading-none">
                                    {timing.liveScore || '0 - 0'}
                                  </span>
                                  <span className="text-[10px] font-black text-[#009E40] mt-1 tabular-nums">
                                    {timing.displayClock}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span className="font-display-score text-xl font-extrabold text-slate-900 tabular-nums leading-none">
                                    {match.time}
                                  </span>
                                  <span className="text-[10px] font-bold text-[#0052A5] mt-1 truncate max-w-full">
                                    {demoLocked ? 'Compétition' : match.league}
                                  </span>
                                </>
                              )}
                            </div>

                            <div className="flex flex-col items-center w-[36%] space-y-1">
                              <TeamLogo teamName={demoLocked ? 'WS' : match.team2} size="w-10 h-10" />
                              <span className="text-xs font-bold text-slate-900 truncate w-full">
                                {demoLocked ? 'Équipe 2' : match.team2}
                              </span>
                            </div>
                          </div>
                        </div>

                        {demoLocked && (
                          <div className="absolute inset-0 flex items-center justify-center gap-2 bg-white/75">
                            <Lock size={14} className="text-[#0052A5]" />
                            <span className="text-xs font-extrabold text-slate-900">
                              Affiche verrouillée
                            </span>
                          </div>
                        )}
                      </motion.div>
                    );
                  })()}
                </section>
              )}

              {/* Exact Scores Horizontal Strip */}
              {exactScoreMatches.length > 0 && (
                <section className="px-3 sm:px-0 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wide flex items-center space-x-1.5">
                      <Target size={12} className="text-[#0052A5]" />
                      <span>Scores Exacts ({exactScoreMatches.length})</span>
                    </h3>
                    {exactScoreMatches.length > 1 && (
                      <div className="flex items-center space-x-1">
                        <button
                          type="button"
                          onClick={() =>
                            exactScoresTrackRef.current?.scrollBy({ left: -240, behavior: 'smooth' })
                          }
                          aria-label="Précédent"
                          className="w-7 h-7 rounded bg-white border border-slate-200 flex items-center justify-center text-slate-600"
                        >
                          <ChevronLeft size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            exactScoresTrackRef.current?.scrollBy({ left: 240, behavior: 'smooth' })
                          }
                          aria-label="Suivant"
                          className="w-7 h-7 rounded bg-white border border-slate-200 flex items-center justify-center text-slate-600"
                        >
                          <ChevronRight size={13} />
                        </button>
                      </div>
                    )}
                  </div>

                  <div
                    ref={exactScoresTrackRef}
                    data-no-tab-swipe="true"
                    className="flex space-x-2 overflow-x-auto scrollbar-none pb-0.5"
                  >
                    {exactScoreMatches.map((match) => {
                      const demoLocked = isMatchDemoLocked(match, isDemo, demoUnlockedIds, todayStr);
                      return (
                        <button
                          key={`exact-${match.id}`}
                          type="button"
                          onClick={() => (demoLocked ? onDemoLockedClick?.() : onSelectMatch(match))}
                          className="w-[220px] shrink-0 bg-white border border-slate-200 hover:border-[#009E40] rounded-lg p-2.5 text-left relative overflow-hidden transition-colors"
                        >
                          <div className={demoLocked ? 'blur-[6px] opacity-40' : ''}>
                            <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1.5">
                              <span className="font-bold truncate">{match.league}</span>
                              <span className="font-extrabold text-[#0052A5] tabular-nums">{match.time}</span>
                            </div>
                            <div className="space-y-1">
                              <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-900">
                                <TeamLogo teamName={match.team1} size="w-4 h-4" />
                                <span className="truncate">{match.team1}</span>
                              </div>
                              <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-900">
                                <TeamLogo teamName={match.team2} size="w-4 h-4" />
                                <span className="truncate">{match.team2}</span>
                              </div>
                            </div>
                          </div>
                          {demoLocked && (
                            <div className="absolute inset-0 flex items-center justify-center bg-white/70">
                              <Lock size={14} className="text-[#0052A5]" />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* BeSoccer Competition Tables */}
              {showHomeSkeleton ? (
                <div className="px-3 sm:px-0">
                  <HomeTabSkeleton />
                </div>
              ) : groupedDayMatches.length > 0 ? (
                renderLeagueGroups(groupedDayMatches, 'day')
              ) : (
                <div className="mx-3 sm:mx-0 bg-white border border-slate-200 rounded-lg p-8 text-center space-y-2.5">
                  <Trophy size={30} className="mx-auto text-slate-300" />
                  <p className="text-sm font-bold text-slate-900">
                    {statusFilter !== 'all' || selectedLeagueFilter !== 'Toutes'
                      ? 'Aucun match pour ces filtres'
                      : `Aucun match prévu le ${formatDisplayDate(selectedDate)}`}
                  </p>
                  <p className="text-xs text-slate-500">
                    {statusFilter !== 'all' || selectedLeagueFilter !== 'Toutes'
                      ? 'Réinitialisez le filtre pour voir tous les matchs.'
                      : 'Utilisez le calendrier en haut pour consulter une autre journée.'}
                  </p>
                  {(statusFilter !== 'all' || selectedLeagueFilter !== 'Toutes') && (
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('all');
                        setSelectedLeagueFilter('Toutes');
                      }}
                      className="h-9 px-4 rounded-md bg-[#009E40] text-white text-xs font-bold"
                    >
                      Tout afficher
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* VIEW 2: FAVORIS */}
          {homeView === 'favoris' && (
            <div className="space-y-2.5">
              {showHomeSkeleton ? (
                <div className="px-3 sm:px-0">
                  <MatchListSkeleton theme="light" cards={4} groups={1} />
                </div>
              ) : favoriteMatches.length === 0 ? (
                <div className="mx-3 sm:mx-0 bg-white border border-slate-200 rounded-lg p-8 text-center space-y-2">
                  <Heart size={28} className="mx-auto text-slate-300" />
                  <p className="text-sm font-bold text-slate-900">Aucun match en favori</p>
                  <p className="text-xs text-slate-500">
                    Touchez le cœur sur un match pour le suivre ici.
                  </p>
                </div>
              ) : (
                <div className="bg-white border-y sm:border sm:rounded-lg border-slate-200 divide-y divide-slate-100 overflow-hidden">
                  {favoriteMatches.map((match) => renderBeSoccerRow(match, 'fav', true))}
                </div>
              )}
            </div>
          )}

          {/* VIEW 3: TERMINÉS */}
          {homeView === 'termines' && (
            <div className="space-y-2.5">
              {showHomeSkeleton ? (
                <div className="px-3 sm:px-0">
                  <MatchListSkeleton theme="light" cards={4} groups={2} />
                </div>
              ) : groupedPastMatches.length > 0 ? (
                renderLeagueGroups(groupedPastMatches, 'past')
              ) : (
                <div className="mx-3 sm:mx-0 bg-white border border-slate-200 rounded-lg p-8 text-center space-y-2">
                  <History size={28} className="mx-auto text-slate-300" />
                  <p className="text-sm font-bold text-slate-900">Aucun match terminé</p>
                  <p className="text-xs text-slate-500">
                    Les résultats finaux s’afficheront ici automatiquement.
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
