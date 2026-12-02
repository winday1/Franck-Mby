import React, { useMemo, useState } from 'react';
import { Lock, Trophy, Radio, PauseCircle } from 'lucide-react';
import {
  Match,
  UserProfile,
  ALL_SPORTS,
  SportType,
  formatSportWithEmoji,
  getMatchBetNumber,
  isExactScoreMatch,
} from '../types';
import { TeamLogo } from '../components/TeamLogo';
import { LeagueLogo } from '../components/LeagueLogo';
import { MatchCountdown, useSharedNowMs } from '../components/MatchCountdown';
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
  onGoToVip: () => void;
  onSelectMatch: (match: Match) => void;
  onDemoLockedClick?: () => void;
  onOpenBeSoccerLive?: () => void;
}

export function ScoresTab({
  matches,
  liveFeed,
  user,
  favoriteMatchIds,
  onToggleFavorite,
  onGoToVip,
  onSelectMatch,
  onDemoLockedClick,
  onOpenBeSoccerLive,
}: ScoresTabProps) {
  const [selectedDateFilter, setSelectedDateFilter] = useState<'passes' | 'hier' | 'aujourdhui' | 'demain'>('aujourdhui');
  const [typeFilter, setTypeFilter] = useState<'Tous' | 'En direct' | 'Gratuit' | 'VIP' | SportType>('Tous');
  const nowMs = useSharedNowMs(true);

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
  const filteredMatches = matches.filter((m) => {
    if (selectedDateFilter === 'passes') {
      if (m.status !== 'won' && m.status !== 'lost' && m.date >= todayKey) return false;
    } else if (selectedDateFilter === 'hier') {
      if (m.date !== yesterdayKey) return false;
    } else if (selectedDateFilter === 'demain') {
      if (m.date !== tomorrowKey) return false;
    } else {
      // Aujourd'hui: uniquement les matchs du jour non terminés (les matchs Fin passent dans Passés)
      if (m.date !== todayKey || m.status !== 'pending') return false;
    }

    const timing = computeMatchTimingState(m, nowMs, liveFeed);
    if (typeFilter === 'En direct' && !(timing.isLiveNow && m.status === 'pending')) return false;
    if (typeFilter === 'Gratuit' && m.isVip) return false;
    if (typeFilter === 'VIP' && !m.isVip) return false;
    if (
      typeFilter !== 'Tous' &&
      typeFilter !== 'En direct' &&
      typeFilter !== 'Gratuit' &&
      typeFilter !== 'VIP'
    ) {
      if (m.sport !== typeFilter) return false;
    }
    return true;
  });

  return (
    <div className="relative h-full w-full overflow-hidden">
      <PlayersBackdrop startIndex={0} />
      <div className="relative z-10 h-full w-full overflow-y-auto overscroll-y-contain scrollbar-none">
        <div className="pb-24 pt-3 px-4 sm:px-6 w-full space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-white flex items-center space-x-2 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
              <Trophy className="text-[#FF2D00]" size={22} />
              <span>Scores & Pronostics Live</span>
            </h2>

            {onOpenBeSoccerLive && (
              <button
                type="button"
                onClick={onOpenBeSoccerLive}
                className="px-2.5 py-1.5 rounded-xl bg-[#121212]/80 backdrop-blur-md border border-[#FF2D00]/50 text-white text-[11px] font-bold flex items-center space-x-1.5 hover:border-[#FF7A00] transition-colors flex-shrink-0 shadow"
              >
                <Radio size={12} className="text-[#FF2D00] animate-pulse" />
                <span>BeSoccer Direct</span>
                {liveFeedInProgressCount > 0 && (
                  <span className="bg-[#FF2D00] text-white text-[9px] font-black px-1.5 py-0.2 rounded tabular-nums">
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
            selectedDateFilter === 'passes' ? 'bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white shadow' : 'text-[#A0A0A0] hover:text-white'
          }`}
        >
          Passés
        </button>
        <button
          onClick={() => setSelectedDateFilter('hier')}
          className={`py-2 text-xs font-bold rounded-xl transition-all ${
            selectedDateFilter === 'hier' ? 'bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white shadow' : 'text-[#A0A0A0] hover:text-white'
          }`}
        >
          Hier
        </button>
        <button
          onClick={() => setSelectedDateFilter('aujourdhui')}
          className={`py-2 text-xs font-bold rounded-xl transition-all ${
            selectedDateFilter === 'aujourdhui' ? 'bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white shadow' : 'text-[#A0A0A0] hover:text-white'
          }`}
        >
          Aujourd'hui
        </button>
        <button
          onClick={() => setSelectedDateFilter('demain')}
          className={`py-2 text-xs font-bold rounded-xl transition-all ${
            selectedDateFilter === 'demain' ? 'bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white shadow' : 'text-[#A0A0A0] hover:text-white'
          }`}
        >
          Demain
        </button>
      </div>

      {/* Filters bar */}
      <div className="flex space-x-2 overflow-x-auto pb-1 scrollbar-none">
        {(['Tous', 'En direct', 'Gratuit', 'VIP', ...ALL_SPORTS] as const).map((filter) => (
          <button
            key={filter}
            onClick={() => setTypeFilter(filter)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center space-x-1 ${
              typeFilter === filter
                ? 'bg-[#FF2D00] text-white shadow-md shadow-[#FF2D00]/30'
                : 'bg-zinc-900/70 backdrop-blur-md text-zinc-200 border border-white/12 hover:text-white'
            }`}
          >
            {filter === 'En direct' && <Radio size={11} className="animate-pulse" />}
            <span>
              {filter === 'Tous' || filter === 'En direct' || filter === 'Gratuit' || filter === 'VIP'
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
            const isLocked = !demoLocked && match.isVip && !user.isVip;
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
                  } else if (isLocked) {
                    onGoToVip();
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
                    ? 'bg-[#FF2D00]/18 border-[#FF2D00]/55'
                    : match.isVip
                    ? 'bg-[#121212]/68 border-amber-500/45'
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
                      <span className="bg-zinc-900 text-[#FF7A00] font-bold px-2 py-0.5 rounded-md border border-zinc-800 truncate">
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
                        <span className="bg-zinc-800 text-zinc-300 font-semibold px-1.5 py-0.5 rounded-md flex-shrink-0">
                          Avant-match
                        </span>
                      )}
                    </div>
                    <div className="flex items-center space-x-2 flex-shrink-0">
                      {match.isVip && (
                        <span className="bg-amber-500/20 text-amber-400 font-bold px-2 py-0.5 rounded-full flex items-center space-x-1">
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
                          className="p-1.5 -m-1 rounded-full hover:bg-zinc-800 transition-colors"
                        />
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3 w-2/5">
                      <TeamLogo teamName={demoLocked ? 'WD' : match.team1} size="w-9 h-9" />
                      <span className="text-xs font-bold text-white truncate">
                        {demoLocked ? 'Équipe Domicile' : match.team1}
                      </span>
                    </div>

                    <div className="text-center w-1/5">
                      <span className="text-[10px] text-[#A0A0A0] block font-bold mb-0.5">
                        {demoLocked
                          ? 'SCORE'
                          : match.prediction
                          ? 'PRONO'
                          : isExactScoreMatch(match)
                          ? 'SCORE EXACT'
                          : 'SCORE'}
                      </span>
                      {demoLocked ? (
                        <div className="px-2.5 py-1 rounded-xl text-xs font-black inline-block bg-zinc-800 text-zinc-400">
                          ?-?
                        </div>
                      ) : isLocked ? (
                        <div className="flex items-center justify-center space-x-1 bg-red-500/20 text-red-500 px-2 py-1 rounded-xl text-xs font-bold">
                          <Lock size={12} />
                          <span>VIP</span>
                        </div>
                      ) : (
                        <>
                          <div
                            className={`px-2.5 py-1 rounded-xl text-xs font-black inline-block max-w-full truncate ${
                              isWon
                                ? 'bg-[#00C853] text-white'
                                : isLost
                                ? 'bg-[#FF2D00] text-white'
                                : 'bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white'
                            }`}
                          >
                            {match.prediction || match.score}
                          </div>
                          {timing.liveScore && timing.isLiveNow && match.status === 'pending' && (
                            <span className="text-[10px] text-[#00C853] font-black block mt-0.5 tabular-nums">
                              Direct : {timing.liveScore}
                            </span>
                          )}
                          {match.prediction && match.score && match.score !== match.prediction && match.score !== 'À venir' && (
                            <span className="text-[10px] text-zinc-300 font-semibold block mt-0.5 tabular-nums">
                              {match.isPreMatch && match.status === 'pending' ? `Score exact : ${match.score}` : match.score}
                            </span>
                          )}
                        </>
                      )}
                    </div>

                    <div className="flex items-center justify-end space-x-3 w-2/5">
                      <span className="text-xs font-bold text-white truncate text-right">
                        {demoLocked ? 'Équipe Ext.' : match.team2}
                      </span>
                      <TeamLogo teamName={demoLocked ? 'WD' : match.team2} size="w-9 h-9" />
                    </div>
                  </div>

                  {isLocked && !demoLocked && (
                    <div className="mt-3 pt-2.5 border-t border-zinc-800 flex justify-between items-center">
                      <span className="text-[11px] text-amber-400 font-medium">Pronostic VIP verrouillé</span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onGoToVip();
                        }}
                        className="px-3 py-1 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-[11px] font-bold rounded-lg shadow"
                      >
                        Débloquer VIP
                      </button>
                    </div>
                  )}

                  {!isLocked && (
                    <div className="flex justify-between items-center mt-3 pt-2 border-t border-zinc-800/80 text-[11px]">
                      <div className="flex items-center space-x-2.5 tabular-nums">
                        <span className="text-[#A0A0A0]">
                          Cote: <strong className="text-white">{demoLocked ? '?.??' : match.odds}</strong>
                        </span>
                        {!demoLocked && match.points !== undefined && match.points > 0 && (
                          <span className="text-[#FF7A00] font-bold">{match.points} pts</span>
                        )}
                      </div>
                      {demoLocked ? (
                        <span className="text-[#FF7A00] font-bold">Verrouillé</span>
                      ) : isWon ? (
                        <span className="text-[#00C853] font-bold">✅ GAGNÉ</span>
                      ) : isLost ? (
                        <span className="text-[#FF2D00] font-bold">❌ PERDU</span>
                      ) : (
                        <span className="text-[#00C853] font-semibold">{match.confidence}% Confiance</span>
                      )}
                    </div>
                  )}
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
          })
        )}
      </div>
        </div>
      </div>
    </div>
  );
}
