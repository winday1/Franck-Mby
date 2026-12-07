import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Lock,
  PauseCircle,
  Radio,
  Trophy,
  Tv,
} from 'lucide-react';
import {
  Match,
  UserProfile,
  ALL_SPORTS,
  SportType,
  formatSportWithEmoji,
  getMatchBetNumber,
  getSportEmoji,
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
import { motion } from 'motion/react';
import { PlayersBackdrop } from '../components/PlayersBackdrop';
import { MatchListSkeleton, usePageSkeleton } from '../components/Skeletons';

interface ScoresTabProps {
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
}

interface LeagueGroup {
  key: string;
  league: string;
  sport: Match['sport'];
  matches: Match[];
}

export function ScoresTab({
  matches,
  liveFeed,
  user,
  favoriteMatchIds,
  isLoadingData = false,
  isActiveTab = false,
  onToggleFavorite,
  onSelectMatch,
  onDemoLockedClick,
  onOpenLiveCenter,
  onOpenLiveStream,
}: ScoresTabProps) {
  const [selectedDateFilter, setSelectedDateFilter] = useState<'passes' | 'hier' | 'aujourdhui' | 'demain'>('aujourdhui');
  const [typeFilter, setTypeFilter] = useState<'Tous' | 'En direct' | SportType>('Tous');
  const [collapsedLeagues, setCollapsedLeagues] = useState<Record<string, boolean>>({});
  const nowMs = useCoarseNowMs(true, 20_000);
  const showScoresSkeleton = usePageSkeleton(
    Boolean(isLoadingData && matches.length === 0),
    isActiveTab,
    260
  );

  const getLocalDateKey = (offsetDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const yesterdayKey = getLocalDateKey(-1);
  const todayKey = getLocalDateKey(0);
  const tomorrowKey = getLocalDateKey(1);

  const isDemo = isDemoAccount(user);
  const demoUnlockedIds = useMemo(
    () => (isDemo ? getDemoUnlockedMatchIds(matches, todayKey) : new Set<string>()),
    [isDemo, matches, todayKey]
  );

  const liveFeedInProgressCount = useMemo(
    () => (liveFeed ? liveFeed.filter((f) => f.state === 'in').length : 0),
    [liveFeed]
  );

  const filteredMatches = useMemo(
    () =>
      matches
        .filter((m) => {
          const timing = computeMatchTimingState(m, nowMs, liveFeed);
          const isEffectivelyFinished =
            m.status === 'won' || m.status === 'lost' || timing.isFinished;

          if (selectedDateFilter === 'passes') {
            if (!isEffectivelyFinished && m.date >= todayKey) return false;
          } else if (selectedDateFilter === 'hier') {
            if (m.date !== yesterdayKey) return false;
          } else if (selectedDateFilter === 'demain') {
            if (m.date !== tomorrowKey) return false;
          } else {
            if (m.date !== todayKey || isEffectivelyFinished) return false;
          }

          if (
            typeFilter === 'En direct' &&
            !(timing.isLiveNow && !timing.isFinished && m.status === 'pending')
          ) {
            return false;
          }
          if (typeFilter !== 'Tous' && typeFilter !== 'En direct') {
            if (m.sport !== typeFilter) return false;
          }
          return true;
        })
        .sort((a, b) => {
          const ta = computeMatchTimingState(a, nowMs, liveFeed);
          const tb = computeMatchTimingState(b, nowMs, liveFeed);
          const aLive = ta.isLiveNow && !ta.isFinished ? 1 : 0;
          const bLive = tb.isLiveNow && !tb.isFinished ? 1 : 0;
          if (aLive !== bLive) return bLive - aLive;
          return `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
        }),
    [matches, nowMs, liveFeed, selectedDateFilter, todayKey, yesterdayKey, tomorrowKey, typeFilter]
  );

  const groupedMatches = useMemo(() => {
    const map = new Map<string, LeagueGroup>();
    for (const m of filteredMatches) {
      const leagueLabel = m.league?.trim() || 'Compétition';
      const key = `${m.sport}::${leagueLabel.toLowerCase()}`;
      const existing = map.get(key);
      if (existing) {
        existing.matches.push(m);
      } else {
        map.set(key, { key, league: leagueLabel, sport: m.sport, matches: [m] });
      }
    }
    return Array.from(map.values());
  }, [filteredMatches]);

  const toggleCollapse = (key: string) => {
    setCollapsedLeagues((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      <PlayersBackdrop startIndex={0} />
      <div className="relative z-10 h-full w-full overflow-y-auto overscroll-y-contain scrollbar-none">
        <div className="max-w-6xl mx-auto pb-24 pt-3 px-4 sm:px-6 w-full space-y-4">
          {/* Top Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-white flex items-center space-x-2 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
              <Trophy className="text-[#38BDF8]" size={21} />
              <span>Scores &amp; Direct</span>
            </h2>

            <div className="flex items-center space-x-2 shrink-0">
              {onOpenLiveStream && (
                <button
                  type="button"
                  onClick={() => onOpenLiveStream()}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] text-white text-[11px] font-extrabold inline-flex items-center space-x-1.5 shadow whitespace-nowrap"
                >
                  <Tv size={13} />
                  <span>TV Live</span>
                </button>
              )}

              {onOpenLiveCenter && (
                <button
                  type="button"
                  onClick={onOpenLiveCenter}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#121216]/85 backdrop-blur-md border border-[#38BDF8]/50 text-white text-[11px] font-bold inline-flex items-center space-x-1.5 hover:border-[#7DD3FC] transition-colors whitespace-nowrap shadow"
                >
                  <Radio size={12} className="text-[#00C853]" />
                  <span>Direct Live</span>
                  {liveFeedInProgressCount > 0 && (
                    <span className="text-[#38BDF8] font-black tabular-nums">
                      · {liveFeedInProgressCount}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Date Selector */}
          <div className="grid grid-cols-4 gap-1.5 bg-[#121216]/80 backdrop-blur-md p-1.5 rounded-2xl border border-white/12">
            {(
              [
                { id: 'passes', label: 'Passés' },
                { id: 'hier', label: 'Hier' },
                { id: 'aujourdhui', label: "Aujourd'hui" },
                { id: 'demain', label: 'Demain' },
              ] as const
            ).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedDateFilter(d.id)}
                className={`min-h-[38px] px-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                  selectedDateFilter === d.id
                    ? 'bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] text-white shadow'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          {/* Sport & State Filter Strip */}
          <div className="flex space-x-2 overflow-x-auto pb-1 scrollbar-none">
            {(['Tous', 'En direct', ...ALL_SPORTS] as const).map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setTypeFilter(filter)}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all inline-flex items-center space-x-1.5 ${
                  typeFilter === filter
                    ? filter === 'En direct'
                      ? 'bg-[#00C853] text-slate-950 font-black shadow'
                      : 'bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] text-white shadow-md shadow-[#0EA5E9]/30'
                    : 'bg-zinc-900/75 backdrop-blur-md text-zinc-200 border border-white/12 hover:text-white'
                }`}
              >
                {filter === 'En direct' && <Radio size={12} />}
                <span>
                  {filter === 'Tous' || filter === 'En direct'
                    ? filter
                    : formatSportWithEmoji(filter)}
                </span>
              </button>
            ))}
          </div>

          {/* FootyLive League-Grouped Matches */}
          {showScoresSkeleton ? (
            <MatchListSkeleton theme="dark" cards={6} groups={2} />
          ) : groupedMatches.length === 0 ? (
            <div className="bg-[#121216]/80 backdrop-blur-md border border-white/12 rounded-2xl p-8 text-center space-y-3">
              <Trophy size={34} className="mx-auto text-zinc-400" />
              <p className="text-sm font-bold text-white">Aucun match disponible</p>
              <p className="text-xs text-zinc-300">
                Aucun pronostic ne correspond à vos filtres pour le moment.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {groupedMatches.map((group) => {
                const isCollapsed = Boolean(collapsedLeagues[group.key]);
                return (
                  <section key={group.key} className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => toggleCollapse(group.key)}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#121216]/85 backdrop-blur-md border border-white/15 hover:border-[#38BDF8]/50 flex items-center justify-between gap-2 transition-colors"
                    >
                      <div className="flex items-center space-x-2 min-w-0">
                        <LeagueLogo leagueName={group.league} sport={group.sport} size="w-5 h-5" />
                        <span className="text-xs font-extrabold text-white truncate">
                          {group.league}
                        </span>
                        <span className="text-[11px] text-zinc-400 shrink-0">
                          · {getSportEmoji(group.sport)}
                        </span>
                      </div>
                      <div className="flex items-center space-x-2 text-[11px] text-zinc-300 font-bold tabular-nums shrink-0">
                        <span>{group.matches.length}</span>
                        {isCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
                      </div>
                    </button>

                    {!isCollapsed && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {group.matches.map((match) => {
                          const demoLocked = isMatchDemoLocked(
                            match,
                            isDemo,
                            demoUnlockedIds,
                            todayKey
                          );
                          const isWon = match.status === 'won';
                          const isLost = match.status === 'lost';
                          const isFavorite = favoriteMatchIds.includes(match.id);
                          const timing = computeMatchTimingState(match, nowMs, liveFeed);
                          const isEnded = isWon || isLost || timing.isFinished;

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
                              className={`p-4 rounded-2xl border backdrop-blur-md cursor-pointer transition-all relative overflow-hidden ${
                                demoLocked
                                  ? 'bg-[#121216]/75 border-zinc-700/80'
                                  : isWon
                                  ? 'bg-[#00C853]/15 border-[#00C853]/70'
                                  : isLost
                                  ? 'bg-red-500/15 border-red-500/55'
                                  : timing.isLiveNow
                                  ? 'bg-[#121216]/85 border-[#38BDF8]/55 hover:border-[#38BDF8]'
                                  : 'bg-[#121216]/80 border-white/14 hover:border-white/30'
                              }`}
                            >
                              <div
                                className={
                                  demoLocked ? 'blur-[7px] select-none pointer-events-none opacity-45' : ''
                                }
                              >
                                {/* Unboxed clean FootyLive top metadata */}
                                <div className="flex justify-between items-center text-[11px] mb-3 gap-2">
                                  <div className="flex items-center space-x-1.5 min-w-0 truncate">
                                    <span className="text-zinc-400 font-semibold tabular-nums">
                                      {demoLocked ? 'Nº***' : `Nº${getMatchBetNumber(match)}`}
                                    </span>
                                    <span className="text-zinc-600" aria-hidden="true">·</span>

                                    {!demoLocked && isEnded ? (
                                      <span className="text-zinc-300 font-bold uppercase">
                                        Terminé
                                      </span>
                                    ) : !demoLocked && timing.isHalfTime ? (
                                      <span className="text-amber-300 font-black inline-flex items-center space-x-1">
                                        <PauseCircle size={11} />
                                        <span>Mi-temps</span>
                                      </span>
                                    ) : !demoLocked && timing.isLiveNow ? (
                                      <span className="text-[#00C853] font-extrabold inline-flex items-center space-x-1 tabular-nums">
                                        <Radio size={11} className="text-[#38BDF8]" />
                                        <span>En direct · {timing.displayClock}</span>
                                      </span>
                                    ) : !demoLocked && match.isPreMatch ? (
                                      <span className="text-[#38BDF8] font-semibold">
                                        Avant-match
                                      </span>
                                    ) : (
                                      <span className="text-zinc-300 font-medium tabular-nums">
                                        {match.time}
                                      </span>
                                    )}

                                    {!demoLocked && timing.hasVar && (
                                      <>
                                        <span className="text-zinc-600" aria-hidden="true">·</span>
                                        <span
                                          title={timing.varLabel || 'Intervention VAR'}
                                          className="text-sky-300 font-black"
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
                                        className="text-zinc-400 font-medium text-[11px]"
                                      />
                                    )}
                                    {!demoLocked && (
                                      <FavoriteHeartButton
                                        isFavorite={isFavorite}
                                        onToggle={() => onToggleFavorite(match.id)}
                                        size={15}
                                        className="p-1.5 -m-1 rounded-full hover:bg-zinc-800 transition-colors"
                                      />
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center space-x-2.5 w-[38%] min-w-0">
                                    <TeamLogo
                                      teamName={demoLocked ? 'WS' : match.team1}
                                      size="w-9 h-9"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <span className="text-xs sm:text-[13px] font-bold text-white truncate block">
                                        {demoLocked ? 'Équipe Domicile' : match.team1}
                                      </span>
                                      {!demoLocked && (timing.homeYellow > 0 || timing.homeRed > 0) && (
                                        <div className="flex items-center space-x-1.5 mt-0.5 text-[10px] font-bold tabular-nums">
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
                                      <div className="text-xs font-black text-zinc-400 tabular-nums">
                                        ?-?
                                      </div>
                                    ) : isEnded ? (
                                      <div className="px-2.5 py-1 rounded-xl bg-zinc-900 border border-white/10 font-display-score text-base font-extrabold text-white tabular-nums">
                                        {timing.liveScore ||
                                          (match.score && match.score !== 'À venir'
                                            ? match.score
                                            : 'FIN')}
                                      </div>
                                    ) : timing.isLiveNow ? (
                                      <div className="px-3 py-1 rounded-xl bg-[#00C853]/15 border border-[#00C853]/40 font-display-score text-lg font-extrabold text-[#00C853] tabular-nums">
                                        {timing.liveScore || '0 - 0'}
                                      </div>
                                    ) : (
                                      <div className="px-2.5 py-1 rounded-xl bg-zinc-900/90 border border-[#38BDF8]/30 font-display-score text-base font-extrabold text-[#38BDF8] tabular-nums">
                                        {match.time}
                                      </div>
                                    )}
                                  </div>

                                  <div className="flex items-center justify-end space-x-2.5 w-[38%] min-w-0">
                                    <div className="min-w-0 flex-1 text-right">
                                      <span className="text-xs sm:text-[13px] font-bold text-white truncate block">
                                        {demoLocked ? 'Équipe Ext.' : match.team2}
                                      </span>
                                      {!demoLocked && (timing.awayYellow > 0 || timing.awayRed > 0) && (
                                        <div className="flex items-center justify-end space-x-1.5 mt-0.5 text-[10px] font-bold tabular-nums">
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
                                    <TeamLogo
                                      teamName={demoLocked ? 'WS' : match.team2}
                                      size="w-9 h-9"
                                    />
                                  </div>
                                </div>

                                {!demoLocked &&
                                  (timing.latestSub ||
                                    timing.subCountHome + timing.subCountAway > 0) && (
                                    <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-emerald-300/95 bg-emerald-950/35 rounded-lg px-2.5 py-1">
                                      <span className="truncate font-semibold">
                                        ⇄{' '}
                                        {timing.latestSub ||
                                          `${timing.subCountHome + timing.subCountAway} changement(s)`}
                                      </span>
                                      {timing.subCountHome + timing.subCountAway > 0 && (
                                        <span className="text-[10px] text-zinc-400 tabular-nums shrink-0">
                                          {timing.subCountHome}-{timing.subCountAway} rempl.
                                        </span>
                                      )}
                                    </div>
                                  )}

                                <div className="flex justify-between items-center mt-3 pt-2.5 border-t border-zinc-800/80 text-[11px] gap-2">
                                  <div className="flex items-center space-x-2 tabular-nums min-w-0 truncate">
                                    {demoLocked ? (
                                      <span className="text-[#38BDF8] font-bold">Verrouillé</span>
                                    ) : isWon ? (
                                      <span className="text-[#00C853] font-extrabold">
                                        GAGNÉ · Cote {match.odds}
                                      </span>
                                    ) : isLost ? (
                                      <span className="text-red-400 font-extrabold">
                                        PERDU · Cote {match.odds}
                                      </span>
                                    ) : (
                                      <>
                                        <span className="text-zinc-400">
                                          Cote <strong className="text-white">{match.odds}</strong>
                                        </span>
                                        {match.points !== undefined && match.points > 0 && (
                                          <span className="text-[#38BDF8] font-bold">
                                            · {match.points} pts
                                          </span>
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
                                        className="px-2 py-1 rounded-lg bg-[#0EA5E9]/20 hover:bg-[#0EA5E9]/35 text-[#7DD3FC] text-[10px] font-extrabold inline-flex items-center space-x-1 whitespace-nowrap"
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
                                      className="text-[11px] font-bold text-[#38BDF8] hover:text-white transition-colors inline-flex items-center space-x-0.5 whitespace-nowrap"
                                    >
                                      <span>Pronostics</span>
                                      <ChevronRight size={13} />
                                    </button>
                                  </div>
                                </div>
                              </div>

                              {demoLocked && (
                                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/35 backdrop-blur-[2px] p-3 text-center">
                                  <div className="w-9 h-9 rounded-full bg-zinc-900/95 border border-[#38BDF8]/60 flex items-center justify-center text-[#38BDF8] shadow-lg mb-1.5">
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
                        })}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
