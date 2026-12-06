import React, { useMemo, useState } from 'react';
import { Lock, Trophy, Radio, PauseCircle, ChevronRight } from 'lucide-react';
import {
  Match,
  UserProfile,
  ALL_SPORTS,
  SportType,
  formatSportWithEmoji,
  getMatchBetNumber,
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

interface ScoresTabProps {
  matches: Match[];
  liveFeed?: LiveFeedMatch[];
  user: UserProfile;
  favoriteMatchIds: string[];
  onToggleFavorite: (matchId: string) => void;
  onSelectMatch: (match: Match) => void;
  onDemoLockedClick?: () => void;
  onOpenLiveCenter?: () => void;
}

export function ScoresTab({
  matches,
  liveFeed,
  user,
  favoriteMatchIds,
  onToggleFavorite,
  onSelectMatch,
  onDemoLockedClick,
  onOpenLiveCenter,
}: ScoresTabProps) {
  const [selectedDateFilter, setSelectedDateFilter] = useState<'passes' | 'hier' | 'aujourdhui' | 'demain'>('aujourdhui');
  const [typeFilter, setTypeFilter] = useState<'Tous' | 'En direct' | SportType>('Tous');
  const nowMs = useCoarseNowMs(true, 20_000);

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

  // Filter matches by selected date/status (Passés / Hier / Aujourd'hui / Demain) and type/sport
  const filteredMatches = useMemo(
    () =>
      matches.filter((m) => {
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

        if (typeFilter === 'En direct' && !(timing.isLiveNow && !timing.isFinished && m.status === 'pending'))
          return false;
        if (typeFilter !== 'Tous' && typeFilter !== 'En direct') {
          if (m.sport !== typeFilter) return false;
        }
        return true;
      }),
    [matches, nowMs, liveFeed, selectedDateFilter, todayKey, yesterdayKey, tomorrowKey, typeFilter]
  );

  return (
    <div className="relative h-full w-full overflow-hidden">
      <PlayersBackdrop startIndex={0} />
      <div className="relative z-10 h-full w-full overflow-y-auto overscroll-y-contain scrollbar-none">
        <div className="pb-24 pt-3 px-4 sm:px-6 w-full space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-white flex items-center space-x-2 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
              <Trophy className="text-[#38BDF8]" size={22} />
              <span>Scores & Pronostics Live</span>
            </h2>

            {onOpenLiveCenter && (
              <button
                type="button"
                onClick={onOpenLiveCenter}
                className="px-2.5 py-1.5 rounded-xl bg-[#121212]/80 backdrop-blur-md border border-[#38BDF8]/50 text-white text-[11px] font-bold flex items-center space-x-1.5 hover:border-[#7DD3FC] transition-colors flex-shrink-0 shadow"
              >
                <Radio size={12} className="text-[#38BDF8] animate-pulse" />
                <span>Direct Live</span>
                {liveFeedInProgressCount > 0 && (
                  <span className="bg-[#0EA5E9] text-white text-[9px] font-black px-1.5 py-0.2 rounded tabular-nums">
                    {liveFeedInProgressCount}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Date Selector */}
          <div className="grid grid-cols-4 gap-1.5 bg-[#121212]/68 backdrop-blur-md p-1.5 rounded-2xl border border-white/12">
        <button
          onClick={() => setSelectedDateFilter('passes')}
          className={`py-2 text-xs font-bold rounded-xl transition-all ${
            selectedDateFilter === 'passes' ? 'bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white shadow' : 'text-[#A0A0A0] hover:text-white'
          }`}
        >
          Passés
        </button>
        <button
          onClick={() => setSelectedDateFilter('hier')}
          className={`py-2 text-xs font-bold rounded-xl transition-all ${
            selectedDateFilter === 'hier' ? 'bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white shadow' : 'text-[#A0A0A0] hover:text-white'
          }`}
        >
          Hier
        </button>
        <button
          onClick={() => setSelectedDateFilter('aujourdhui')}
          className={`py-2 text-xs font-bold rounded-xl transition-all ${
            selectedDateFilter === 'aujourdhui' ? 'bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white shadow' : 'text-[#A0A0A0] hover:text-white'
          }`}
        >
          Aujourd'hui
        </button>
        <button
          onClick={() => setSelectedDateFilter('demain')}
          className={`py-2 text-xs font-bold rounded-xl transition-all ${
            selectedDateFilter === 'demain' ? 'bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white shadow' : 'text-[#A0A0A0] hover:text-white'
          }`}
        >
          Demain
        </button>
      </div>

      {/* Filters bar */}
      <div className="flex space-x-2 overflow-x-auto pb-1 scrollbar-none">
        {(['Tous', 'En direct', ...ALL_SPORTS] as const).map((filter) => (
          <button
            key={filter}
            onClick={() => setTypeFilter(filter)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center space-x-1 ${
              typeFilter === filter
                ? 'bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] text-white shadow-md shadow-[#0EA5E9]/30'
                : 'bg-zinc-900/70 backdrop-blur-md text-zinc-200 border border-white/12 hover:text-white'
            }`}
          >
            {filter === 'En direct' && <Radio size={11} className="animate-pulse" />}
            <span>
              {filter === 'Tous' || filter === 'En direct'
                ? filter
                : formatSportWithEmoji(filter)}
            </span>
          </button>
        ))}
      </div>

      {/* Matches List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filteredMatches.length === 0 ? (
          <div className="md:col-span-2 bg-[#121212]/68 backdrop-blur-md border border-white/12 rounded-2xl p-8 text-center space-y-3">
            <Trophy size={36} className="mx-auto text-zinc-400" />
            <p className="text-sm font-bold text-white">Aucun match disponible</p>
            <p className="text-xs text-zinc-300">Aucun pronostic ne correspond à vos filtres pour le moment.</p>
          </div>
        ) : (
          filteredMatches.map((match) => {
            const demoLocked = isMatchDemoLocked(match, isDemo, demoUnlockedIds, todayKey);
            const isWon = match.status === 'won';
            const isLost = match.status === 'lost';
            const isFavorite = favoriteMatchIds.includes(match.id);
            const timing = computeMatchTimingState(match, nowMs, liveFeed);

            return (
              <motion.div
                key={match.id}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  if (demoLocked) {
                    onDemoLockedClick?.();
                  } else {
                    onSelectMatch(match);
                  }
                }}
                className={`p-4 rounded-2xl border backdrop-blur-md cursor-pointer transition-all relative overflow-hidden ${
                  demoLocked
                    ? 'bg-[#121212]/68 border-zinc-700/80'
                    : isWon
                    ? 'bg-[#00C853]/18 border-[#00C853]'
                    : isLost
                    ? 'bg-red-500/18 border-red-500/55'
                    : 'bg-[#121212]/68 border-white/14 hover:border-white/25'
                }`}
              >
                <div className={demoLocked ? 'blur-[7px] select-none pointer-events-none opacity-45' : ''}>
                  <div className="flex justify-between items-center text-[10px] mb-3 gap-1.5">
                    <div className="flex items-center space-x-1.5 min-w-0 flex-wrap gap-y-1">
                      <LeagueLogo
                        leagueName={demoLocked ? '' : match.league}
                        sport={match.sport}
                        size="w-6 h-6"
                      />
                      <span className="bg-zinc-900 text-[#38BDF8] font-bold px-2 py-0.5 rounded-md border border-zinc-800 truncate">
                        {formatSportWithEmoji(match.sport)} · {demoLocked ? 'Compétition' : match.league}
                      </span>
                      <span className="bg-zinc-900/95 border border-zinc-700 text-zinc-300 font-bold px-1.5 py-0.5 rounded-md tabular-nums flex-shrink-0">
                        {demoLocked ? 'Nº***********' : `Nº${getMatchBetNumber(match)}`}
                      </span>
                      {!demoLocked && (isWon || isLost || timing.isFinished) && (
                        <span className="bg-zinc-800 border border-zinc-600 text-white font-bold px-1.5 py-0.5 rounded-md uppercase flex-shrink-0">
                          Fin
                        </span>
                      )}
                      {!demoLocked && timing.isHalfTime && !timing.isFinished && match.status === 'pending' && (
                        <span className="bg-amber-500/20 border border-amber-500/50 text-amber-300 font-black px-1.5 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0">
                          <PauseCircle size={9} />
                          <span>Half-time</span>
                        </span>
                      )}
                      {!demoLocked && timing.isLiveNow && !timing.isHalfTime && !timing.isFinished && match.status === 'pending' && (
                        <span className="bg-[#0EA5E9]/20 border border-[#38BDF8]/50 text-[#38BDF8] font-bold px-1.5 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0">
                          <Radio size={9} className="animate-pulse" />
                          <span>EN DIRECT</span>
                        </span>
                      )}
                      {!demoLocked && !timing.isLiveNow && !timing.isFinished && match.isPreMatch && match.status === 'pending' && (
                        <span className="bg-zinc-800 text-zinc-300 font-semibold px-1.5 py-0.5 rounded-md flex-shrink-0">
                          Avant-match
                        </span>
                      )}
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
                          className="p-1.5 -m-1 rounded-full hover:bg-zinc-800 transition-colors"
                        />
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3 w-2/5 min-w-0">
                      <TeamLogo teamName={demoLocked ? 'WS' : match.team1} size="w-9 h-9" />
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

                    <div className="text-center w-1/5">
                      {demoLocked ? (
                        <div className="text-xs font-black text-zinc-400 tabular-nums">?-?</div>
                      ) : isWon || isLost || timing.isFinished ? (
                        <>
                          <div className="text-sm font-black text-white tabular-nums">
                            {timing.liveScore || (match.score && match.score !== 'À venir' ? match.score : 'FIN')}
                          </div>
                          <span className="text-[9px] text-zinc-400 font-semibold block mt-0.5">
                            Score final
                          </span>
                        </>
                      ) : timing.isLiveNow ? (
                        <>
                          <div className="text-sm font-black text-[#00C853] tabular-nums">
                            {timing.liveScore || '0 - 0'}
                          </div>
                          <span className="text-[9px] text-[#38BDF8] font-bold block mt-0.5 tabular-nums">
                            {timing.displayClock}
                          </span>
                        </>
                      ) : (
                        <>
                          <div className="text-xs font-black text-zinc-100 tabular-nums">
                            {match.time}
                          </div>
                          <span className="text-[9px] text-zinc-400 font-semibold block mt-0.5">
                            VS
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center justify-end space-x-3 w-2/5 min-w-0">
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
                      <TeamLogo teamName={demoLocked ? 'WS' : match.team2} size="w-9 h-9" />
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

                  <div className="flex justify-between items-center mt-3 pt-2.5 border-t border-zinc-800/80 text-[11px] gap-2">
                    <div className="flex items-center space-x-2 tabular-nums min-w-0 truncate">
                      {demoLocked ? (
                        <span className="text-[#38BDF8] font-bold">Verrouillé</span>
                      ) : isWon ? (
                        <span className="text-[#00C853] font-bold">GAGNÉ · Cote {match.odds}</span>
                      ) : isLost ? (
                        <span className="text-red-400 font-bold">PERDU · Cote {match.odds}</span>
                      ) : (
                        <>
                          <span className="text-[#A0A0A0]">
                            Cote <strong className="text-white">{match.odds}</strong>
                          </span>
                          {match.points !== undefined && match.points > 0 && (
                            <span className="text-[#38BDF8] font-bold">· {match.points} pts</span>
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
                      className="text-[11px] font-bold text-[#38BDF8] hover:text-white transition-colors inline-flex items-center space-x-0.5 whitespace-nowrap shrink-0"
                    >
                      <span>Voir les pronostics</span>
                      <ChevronRight size={13} />
                    </button>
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
          })
        )}
      </div>
        </div>
      </div>
    </div>
  );
}
