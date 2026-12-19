import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Lock,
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

function splitScorePair(rawScore?: string | null): [string, string] | null {
  if (!rawScore) return null;
  const m = String(rawScore).trim().match(/(\d+)\s*[-:–]\s*(\d+)/);
  if (!m) return null;
  return [m[1], m[2]];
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
    240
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
    <div className="relative h-full w-full overflow-hidden bg-[#F2F4F7]">
      <div className="h-full w-full overflow-y-auto overscroll-y-contain scrollbar-none">
        {/* Sticky BeSoccer White Date Sub-Header */}
        <div className="sticky top-0 z-20 bg-white border-b border-slate-200 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="max-w-5xl mx-auto">
            <div className="grid grid-cols-4 border-b border-slate-100">
              {(
                [
                  { id: 'passes', label: 'Passés' },
                  { id: 'hier', label: 'Hier' },
                  { id: 'aujourdhui', label: "Aujourd'hui" },
                  { id: 'demain', label: 'Demain' },
                ] as const
              ).map((d) => {
                const active = selectedDateFilter === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedDateFilter(d.id)}
                    className={`relative h-10 text-[11.5px] font-extrabold uppercase tracking-tight transition-colors whitespace-nowrap ${
                      active ? 'text-[#009E40]' : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    {d.label}
                    {active && (
                      <span className="absolute bottom-0 left-2 right-2 h-[2.5px] bg-[#009E40]" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="px-3 py-2 flex items-center justify-between gap-2">
              <div
                data-no-tab-swipe="true"
                className="flex items-center space-x-1.5 overflow-x-auto scrollbar-none flex-1 min-w-0"
              >
                {(['Tous', 'En direct', ...ALL_SPORTS] as const).map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setTypeFilter(filter)}
                    className={`h-7 px-2.5 rounded-md text-[11px] font-bold whitespace-nowrap border transition-colors inline-flex items-center space-x-1 ${
                      typeFilter === filter
                        ? filter === 'En direct'
                          ? 'bg-[#009E40] border-[#009E40] text-white'
                          : 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {filter === 'En direct' && <Radio size={11} />}
                    <span>
                      {filter === 'Tous' || filter === 'En direct'
                        ? filter
                        : formatSportWithEmoji(filter)}
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex items-center space-x-1.5 shrink-0">
                {onOpenLiveStream && (
                  <button
                    type="button"
                    onClick={() => onOpenLiveStream()}
                    className="h-7 px-2.5 rounded-md bg-[#0052A5] text-white text-[10.5px] font-extrabold inline-flex items-center space-x-1 whitespace-nowrap"
                  >
                    <Tv size={11} />
                    <span>TV</span>
                  </button>
                )}
                {onOpenLiveCenter && (
                  <button
                    type="button"
                    onClick={onOpenLiveCenter}
                    className="h-7 px-2.5 rounded-md bg-[#009E40] text-white text-[10.5px] font-extrabold inline-flex items-center space-x-1 whitespace-nowrap tabular-nums"
                  >
                    <Radio size={11} />
                    <span>Live{liveFeedInProgressCount > 0 ? ` ${liveFeedInProgressCount}` : ''}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Competition Tables Stream */}
        <div className="max-w-5xl mx-auto pb-24 pt-2.5 sm:px-3 space-y-2.5">
          {showScoresSkeleton ? (
            <div className="px-3 sm:px-0">
              <MatchListSkeleton theme="light" cards={6} groups={2} />
            </div>
          ) : groupedMatches.length === 0 ? (
            <div className="mx-3 sm:mx-0 bg-white border border-slate-200 rounded-lg p-8 text-center space-y-2.5">
              <Trophy size={32} className="mx-auto text-slate-300" />
              <p className="text-sm font-bold text-slate-900">Aucun match disponible</p>
              <p className="text-xs text-slate-500">
                Aucun résultat ne correspond à vos filtres pour cette période.
              </p>
            </div>
          ) : (
            groupedMatches.map((group) => {
              const isCollapsed = Boolean(collapsedLeagues[group.key]);
              return (
                <section
                  key={group.key}
                  className="bg-white border-y sm:border sm:rounded-lg border-slate-200 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleCollapse(group.key)}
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
                        const scorePair = splitScorePair(
                          timing.liveScore ||
                            (match.score && match.score !== 'À venir' ? match.score : null)
                        );

                        return (
                          <div
                            key={match.id}
                            onClick={() => {
                              if (demoLocked) onDemoLockedClick?.();
                              else onSelectMatch(match);
                            }}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                if (demoLocked) onDemoLockedClick?.();
                                else onSelectMatch(match);
                              }
                            }}
                            className={`relative px-3 py-2.5 cursor-pointer transition-colors ${
                              demoLocked
                                ? 'bg-slate-50/70'
                                : isWon
                                ? 'bg-emerald-50/55 hover:bg-emerald-50'
                                : isLost
                                ? 'bg-red-50/45 hover:bg-red-50/80'
                                : 'bg-white hover:bg-slate-50'
                            } ${
                              timing.isLiveNow && !isEnded && !demoLocked
                                ? 'border-l-[3px] border-l-[#009E40]'
                                : ''
                            }`}
                          >
                            <div
                              className={`flex items-center gap-2.5 ${
                                demoLocked ? 'blur-[6px] select-none pointer-events-none opacity-45' : ''
                              }`}
                            >
                              {/* Left Time / Live Status */}
                              <div className="w-[46px] shrink-0 flex flex-col items-center justify-center text-center">
                                {demoLocked ? (
                                  <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                                    --:--
                                  </span>
                                ) : isEnded ? (
                                  <span className="text-[11px] font-extrabold text-slate-500 uppercase">
                                    FIN
                                  </span>
                                ) : timing.isHalfTime ? (
                                  <span className="text-[11px] font-black text-amber-600">
                                    MT
                                  </span>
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
                                )}
                                {!demoLocked && timing.hasVar && (
                                  <span className="text-[9px] font-black text-[#0052A5] mt-0.5">
                                    VAR
                                  </span>
                                )}
                              </div>

                              {/* Center Stacked Teams */}
                              <div className="flex-1 min-w-0 border-l border-slate-100 pl-2.5 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center space-x-2 min-w-0">
                                    <TeamLogo
                                      teamName={demoLocked ? 'WS' : match.team1}
                                      size="w-5 h-5"
                                    />
                                    <span className="text-[13px] font-semibold text-slate-900 truncate">
                                      {demoLocked ? 'Équipe Domicile' : match.team1}
                                    </span>
                                  </div>
                                  {!demoLocked && scorePair && (isEnded || timing.isLiveNow) ? (
                                    <span
                                      className={`font-display-score text-[17px] leading-none font-extrabold tabular-nums w-5 text-right shrink-0 ${
                                        timing.isLiveNow && !isEnded
                                          ? 'text-[#009E40]'
                                          : 'text-slate-900'
                                      }`}
                                    >
                                      {scorePair[0]}
                                    </span>
                                  ) : (
                                    <span className="text-[11px] text-slate-300 w-5 text-right shrink-0">
                                      -
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center space-x-2 min-w-0">
                                    <TeamLogo
                                      teamName={demoLocked ? 'WS' : match.team2}
                                      size="w-5 h-5"
                                    />
                                    <span className="text-[13px] font-semibold text-slate-900 truncate">
                                      {demoLocked ? 'Équipe Ext.' : match.team2}
                                    </span>
                                  </div>
                                  {!demoLocked && scorePair && (isEnded || timing.isLiveNow) ? (
                                    <span
                                      className={`font-display-score text-[17px] leading-none font-extrabold tabular-nums w-5 text-right shrink-0 ${
                                        timing.isLiveNow && !isEnded
                                          ? 'text-[#009E40]'
                                          : 'text-slate-900'
                                      }`}
                                    >
                                      {scorePair[1]}
                                    </span>
                                  ) : (
                                    <span className="text-[11px] text-slate-300 w-5 text-right shrink-0">
                                      -
                                    </span>
                                  )}
                                </div>

                                {!demoLocked && (
                                  <div className="flex items-center space-x-1.5 text-[10px] text-slate-500 tabular-nums pt-0.5 truncate">
                                    {isWon ? (
                                      <span className="font-extrabold text-[#009E40]">GAGNÉ</span>
                                    ) : isLost ? (
                                      <span className="font-extrabold text-red-600">PERDU</span>
                                    ) : !isEnded && !timing.isLiveNow ? (
                                      <MatchCountdown
                                        match={match}
                                        liveFeed={liveFeed}
                                        demoLocked={demoLocked}
                                        className="text-slate-500 font-medium text-[10px]"
                                      />
                                    ) : null}
                                    <span>
                                      · Cote <strong className="text-slate-700">{match.odds}</strong>
                                    </span>
                                    {match.points !== undefined && match.points > 0 && (
                                      <span className="text-[#0052A5] font-bold">
                                        · {match.points} pts
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>

                              {/* Right TV & Heart */}
                              <div className="flex items-center space-x-0.5 shrink-0">
                                {!demoLocked && !isEnded && onOpenLiveStream && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenLiveStream(`${match.team1} ${match.team2}`);
                                    }}
                                    aria-label="Regarder en TV Live"
                                    className="w-8 h-8 rounded-full hover:bg-sky-50 text-[#0052A5] flex items-center justify-center"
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
                              <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-white/75 px-3">
                                <Lock size={14} className="text-[#0052A5]" />
                                <span className="text-xs font-extrabold text-slate-900">
                                  Match verrouillé
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
