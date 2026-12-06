import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  ArrowLeft,
  ArrowLeftRight,
  BarChart3,
  Clock,
  MessageSquare,
  PauseCircle,
  Radio,
  Send,
  ShieldAlert,
  Target,
} from 'lucide-react';
import {
  Match,
  MatchComment,
  MatchEventItem,
  MatchLineupsResponse,
  MatchStatRow,
  UserProfile,
  formatSportWithEmoji,
  getMatchBetNumber,
  isExactScoreMatch,
} from '../types';
import { LeagueLogo } from './LeagueLogo';
import { TeamLogo } from './TeamLogo';
import { FavoriteHeartButton } from './FavoriteHeartButton';
import { MatchCountdown, useSharedNowMs } from './MatchCountdown';
import { LiveFeedMatch, computeMatchTimingState } from '../utils/liveMatchSync';
import { isDemoAccount } from '../utils/demo';
import {
  MatchLineupsPitch,
  fetchMatchLineupsWithCache,
  getCachedMatchLineups,
  getMatchLineupsCacheKey,
} from './MatchLineupsPitch';

interface MatchDetailPageProps {
  match: Match | null;
  liveFeed?: LiveFeedMatch[];
  user: UserProfile;
  isFavorite: boolean;
  comments: MatchComment[];
  onToggleFavorite: (matchId: string) => void;
  onAddComment: (matchId: string, text: string) => Promise<boolean>;
  onDemoLockedClick?: () => void;
  onClose: () => void;
}

function getPitchBackdropImage(sport: string): { src: string; alt: string } {
  if (sport === 'Basketball') {
    return {
      src: '/src/assets/images/basketball_arena_night_1796045728588.jpg',
      alt: 'Terrain de basketball',
    };
  }
  if (sport === 'Tennis') {
    return {
      src: '/src/assets/images/tennis_court_night_1796047034613.jpg',
      alt: 'Court de tennis',
    };
  }
  return {
    src: '/src/assets/images/football_stadium_night_1796045728846.jpg',
    alt: 'Terrain de stade',
  };
}

function PitchFieldLinesSvg({ sport }: { sport: string }) {
  if (sport === 'Basketball') {
    return (
      <svg
        viewBox="0 0 600 320"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none opacity-25"
        aria-hidden="true"
      >
        <rect x="18" y="18" width="564" height="284" rx="8" fill="none" stroke="white" strokeWidth="2" />
        <line x1="300" y1="18" x2="300" y2="302" stroke="white" strokeWidth="2" />
        <circle cx="300" cy="160" r="46" fill="none" stroke="white" strokeWidth="2" />
        <path d="M 18 60 L 125 60 A 100 100 0 0 1 125 260 L 18 260" fill="none" stroke="white" strokeWidth="2" />
        <path d="M 582 60 L 475 60 A 100 100 0 0 0 475 260 L 582 260" fill="none" stroke="white" strokeWidth="2" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 600 320"
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none opacity-30"
      aria-hidden="true"
    >
      <rect x="0" y="0" width="60" height="320" fill="rgba(255,255,255,0.03)" />
      <rect x="120" y="0" width="60" height="320" fill="rgba(255,255,255,0.03)" />
      <rect x="240" y="0" width="60" height="320" fill="rgba(255,255,255,0.03)" />
      <rect x="360" y="0" width="60" height="320" fill="rgba(255,255,255,0.03)" />
      <rect x="480" y="0" width="60" height="320" fill="rgba(255,255,255,0.03)" />
      <rect x="18" y="18" width="564" height="284" fill="none" stroke="white" strokeWidth="2" />
      <line x1="300" y1="18" x2="300" y2="302" stroke="white" strokeWidth="2" />
      <circle cx="300" cy="160" r="46" fill="none" stroke="white" strokeWidth="2" />
      <circle cx="300" cy="160" r="3.5" fill="white" />
      <rect x="18" y="76" width="84" height="168" fill="none" stroke="white" strokeWidth="2" />
      <rect x="18" y="116" width="32" height="88" fill="none" stroke="white" strokeWidth="2" />
      <circle cx="72" cy="160" r="2.5" fill="white" />
      <path d="M 102 122 A 42 42 0 0 1 102 198" fill="none" stroke="white" strokeWidth="2" />
      <rect x="498" y="76" width="84" height="168" fill="none" stroke="white" strokeWidth="2" />
      <rect x="550" y="116" width="32" height="88" fill="none" stroke="white" strokeWidth="2" />
      <circle cx="528" cy="160" r="2.5" fill="white" />
      <path d="M 498 122 A 42 42 0 0 0 498 198" fill="none" stroke="white" strokeWidth="2" />
      <path d="M 18 32 A 14 14 0 0 0 32 18" fill="none" stroke="white" strokeWidth="1.8" />
      <path d="M 568 18 A 14 14 0 0 0 582 32" fill="none" stroke="white" strokeWidth="1.8" />
      <path d="M 32 302 A 14 14 0 0 0 18 288" fill="none" stroke="white" strokeWidth="1.8" />
      <path d="M 582 288 A 14 14 0 0 0 568 302" fill="none" stroke="white" strokeWidth="1.8" />
    </svg>
  );
}

function EventTypeIcon({ event }: { event: MatchEventItem }) {
  if (event.type === 'var') {
    return (
      <span
        className={`px-1.5 py-0.5 rounded text-[9px] font-black tracking-wider border ${
          event.isOverturned
            ? 'bg-red-500/20 border-red-400/60 text-red-300'
            : 'bg-sky-500/20 border-sky-400/60 text-sky-300'
        }`}
      >
        VAR
      </span>
    );
  }
  if (event.type === 'yellow') {
    return <span className="inline-block w-2.5 h-3.5 rounded-[2px] bg-amber-400 border border-black/30" />;
  }
  if (event.type === 'red') {
    return <span className="inline-block w-2.5 h-3.5 rounded-[2px] bg-red-600 border border-white/25" />;
  }
  if (event.type === 'sub') {
    return <ArrowLeftRight size={13} className="text-emerald-400" />;
  }
  return <span className="text-xs leading-none">⚽</span>;
}

function MatchStatsSection({
  stats,
  team1,
  team2,
}: {
  stats: MatchStatRow[];
  team1: string;
  team2: string;
}) {
  if (!stats || stats.length === 0) return null;

  return (
    <section className="bg-[#121215] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center space-x-2">
          <BarChart3 size={16} className="text-[#38BDF8]" />
          <h3 className="text-sm font-bold text-white">Statistiques du Match</h3>
        </div>
        <div className="flex items-center space-x-3 text-[11px] font-bold">
          <span className="text-[#38BDF8] truncate max-w-[110px]">{team1}</span>
          <span className="text-zinc-500">vs</span>
          <span className="text-indigo-400 truncate max-w-[110px]">{team2}</span>
        </div>
      </div>

      <div className="space-y-3">
        {stats.map((row) => {
          const hNum = parseFloat(row.homeValue.replace('%', '')) || 0;
          const aNum = parseFloat(row.awayValue.replace('%', '')) || 0;
          const total = hNum + aNum;
          const homePct = total > 0 ? Math.round((hNum / total) * 100) : 50;
          const awayPct = total > 0 ? 100 - homePct : 50;

          return (
            <div key={row.key} className="space-y-1">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="font-black text-white">{row.homeValue}</span>
                <span className="text-[11px] text-zinc-400 font-medium">{row.label}</span>
                <span className="font-black text-white">{row.awayValue}</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden flex">
                <div
                  style={{ width: `${homePct}%` }}
                  className="h-full bg-gradient-to-r from-[#0284C7] to-[#38BDF8] transition-all duration-300"
                />
                <div
                  style={{ width: `${awayPct}%` }}
                  className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300"
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function MatchDetailPage({
  match,
  liveFeed,
  user,
  isFavorite,
  comments,
  onToggleFavorite,
  onAddComment,
  onDemoLockedClick,
  onClose,
}: MatchDetailPageProps) {
  const [commentText, setCommentText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const nowMs = useSharedNowMs(Boolean(match));

  const cacheKey = match ? getMatchLineupsCacheKey(match) : '';
  const [lineupData, setLineupData] = useState<MatchLineupsResponse | null>(() =>
    match ? getCachedMatchLineups(match) : null
  );
  const [lineupLoading, setLineupLoading] = useState<boolean>(() =>
    match ? !getCachedMatchLineups(match) : false
  );

  useEffect(() => {
    if (!match) {
      setLineupData(null);
      setLineupLoading(false);
      return;
    }

    const cached = getCachedMatchLineups(match);
    if (cached) {
      setLineupData(cached);
      setLineupLoading(false);
      return;
    }

    const controller = new AbortController();
    setLineupData(null);
    setLineupLoading(true);

    fetchMatchLineupsWithCache(match, controller.signal)
      .then((json) => {
        if (!controller.signal.aborted && json) {
          setLineupData(json);
        }
      })
      .catch(() => {
        // Handled cleanly
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLineupLoading(false);
        }
      });

    return () => controller.abort();
  }, [cacheKey, match]);

  if (!match) return null;

  const timing = computeMatchTimingState(match, nowMs, liveFeed);
  const isEnded =
    match.status === 'won' || match.status === 'lost' || timing.isFinished;
  const isDemo = isDemoAccount(user);
  const pitchImage = getPitchBackdropImage(match.sport);

  const pitchGradient =
    match.sport === 'Basketball'
      ? 'from-[#2A1910] via-[#3A2214] to-[#1D110A]'
      : match.sport === 'Tennis'
      ? 'from-[#0E2440] via-[#133359] to-[#0A1A30]'
      : 'from-[#0A301C] via-[#0F4528] to-[#072415]';

  const minuteText = isEnded
    ? "90' · Fin"
    : timing.isHalfTime
    ? "45' · Mi-temps"
    : timing.isLiveNow
    ? timing.displayClock
    : "0' · Avant-match";

  const matchEvents = lineupData?.events || [];
  const matchStats = lineupData?.stats || [];
  const hasVar = Boolean(lineupData?.hasVar || timing.hasVar);
  const varSummary = lineupData?.varSummary || timing.varLabel;
  const totalSubs = matchEvents.filter((e) => e.type === 'sub').length;
  const totalYellows =
    matchEvents.filter((e) => e.type === 'yellow').length ||
    timing.homeYellow + timing.awayYellow;
  const totalReds =
    matchEvents.filter((e) => e.type === 'red').length || timing.homeRed + timing.awayRed;

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      onDemoLockedClick?.();
      return;
    }
    const clean = commentText.trim();
    if (!clean || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const ok = await onAddComment(match.id, clean);
      if (ok) {
        setCommentText('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70] bg-[#09090B] text-white flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`${match.team1} vs ${match.team2}`}
    >
      {/* Top Sticky Bar */}
      <header className="flex-shrink-0 border-b border-white/[0.08] bg-[#0F0F12]/95 backdrop-blur-md px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] pr-2 inline-flex items-center space-x-1.5 text-sm font-semibold text-zinc-200 hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft size={18} />
          <span>Retour</span>
        </button>

        <div className="flex items-center space-x-2 min-w-0">
          <LeagueLogo leagueName={match.league} sport={match.sport} size="w-5 h-5" />
          <p className="text-xs font-semibold text-zinc-200 truncate">
            {match.league}
            <span className="text-zinc-500"> · </span>
            <span className="text-zinc-400 tabular-nums">Nº{getMatchBetNumber(match)}</span>
          </p>
        </div>

        <div className="min-h-[44px] min-w-[44px] flex items-center justify-end shrink-0">
          <FavoriteHeartButton
            isFavorite={isFavorite}
            onToggle={() => onToggleFavorite(match.id)}
            size={18}
          />
        </div>
      </header>

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto overscroll-y-contain">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 pb-12 space-y-6">
          {/* 1. Rectangular Sports Pitch Arena Backdrop with Match, Score, Live Minutes & VAR */}
          <section
            className={`relative rounded-2xl overflow-hidden border border-emerald-500/25 bg-gradient-to-br ${pitchGradient} shadow-2xl min-h-[225px] sm:min-h-[250px] flex flex-col justify-between p-5 sm:p-6`}
          >
            <img
              src={pitchImage.src}
              alt={pitchImage.alt}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-luminosity pointer-events-none"
            />
            <PitchFieldLinesSvg sport={match.sport} />
            <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/25 to-black/60 pointer-events-none" />

            {/* Top bar inside pitch: Sport, Minute Counter & VAR */}
            <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
              <span className="text-zinc-200 font-semibold truncate">
                {formatSportWithEmoji(match.sport)} · {match.date} à {match.time}
              </span>

              <div className="flex items-center space-x-2 shrink-0 tabular-nums font-bold">
                {hasVar && (
                  <span
                    title={varSummary || 'Vérification VAR'}
                    className="bg-sky-500/25 border border-sky-400/70 text-sky-200 font-black px-2 py-0.5 rounded text-[10px] tracking-wider"
                  >
                    VAR
                  </span>
                )}
                {isEnded ? (
                  <span className="text-zinc-100 uppercase tracking-wide">Fin · 90&apos;</span>
                ) : timing.isHalfTime ? (
                  <span className="text-amber-300 inline-flex items-center space-x-1">
                    <PauseCircle size={13} />
                    <span>Mi-temps · 45&apos;</span>
                  </span>
                ) : timing.isLiveNow ? (
                  <span className="text-[#38BDF8] inline-flex items-center space-x-1.5">
                    <Radio size={12} className="animate-pulse" />
                    <span>EN DIRECT · {timing.displayClock}</span>
                  </span>
                ) : (
                  <span className="text-zinc-200 inline-flex items-center space-x-1">
                    <Clock size={12} className="text-[#38BDF8]" />
                    <MatchCountdown match={match} liveFeed={liveFeed} />
                  </span>
                )}
              </div>
            </div>

            {/* Center Matchup */}
            <div className="relative z-10 grid grid-cols-3 items-center gap-3 py-4">
              <div className="flex flex-col items-center text-center space-y-2.5 min-w-0">
                <TeamLogo teamName={match.team1} size="w-14 h-14 sm:w-16 sm:h-16" />
                <h2 className="text-sm sm:text-base font-bold text-white leading-tight line-clamp-2">
                  {match.team1}
                </h2>
              </div>

              <div className="flex flex-col items-center justify-center text-center space-y-1.5">
                {isEnded ? (
                  <div className="text-3xl sm:text-4xl font-black text-white tabular-nums tracking-tight drop-shadow">
                    {timing.liveScore ||
                      lineupData?.score ||
                      (match.score && match.score !== 'À venir' ? match.score : 'FIN')}
                  </div>
                ) : timing.isLiveNow ? (
                  <div className="text-3xl sm:text-4xl font-black text-white tabular-nums tracking-tight drop-shadow">
                    {timing.liveScore || lineupData?.score || '0 - 0'}
                  </div>
                ) : (
                  <div className="text-2xl sm:text-3xl font-black text-white tabular-nums tracking-tight drop-shadow">
                    {match.time}
                  </div>
                )}

                <div className="text-xs font-extrabold tabular-nums px-2.5 py-0.5 rounded-md bg-black/55 border border-white/15 text-emerald-300">
                  {minuteText}
                </div>
              </div>

              <div className="flex flex-col items-center text-center space-y-2.5 min-w-0">
                <TeamLogo teamName={match.team2} size="w-14 h-14 sm:w-16 sm:h-16" />
                <h2 className="text-sm sm:text-base font-bold text-white leading-tight line-clamp-2">
                  {match.team2}
                </h2>
              </div>
            </div>

            {/* Bottom caption with quick cards / subs / VAR counters */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-300/90 tabular-nums">
              <span>{match.league}</span>
              <div className="flex items-center space-x-2.5">
                {totalYellows > 0 && (
                  <span className="inline-flex items-center space-x-1 text-amber-300 font-bold">
                    <span className="inline-block w-2 h-2.5 rounded-[1px] bg-amber-400" />
                    <span>{totalYellows}</span>
                  </span>
                )}
                {totalReds > 0 && (
                  <span className="inline-flex items-center space-x-1 text-red-400 font-bold">
                    <span className="inline-block w-2 h-2.5 rounded-[1px] bg-red-500" />
                    <span>{totalReds}</span>
                  </span>
                )}
                {totalSubs > 0 && (
                  <span className="inline-flex items-center space-x-1 text-emerald-300 font-bold">
                    <ArrowLeftRight size={11} />
                    <span>{totalSubs}</span>
                  </span>
                )}
                <span>
                  {isEnded
                    ? 'Rencontre terminée'
                    : timing.isLiveNow
                    ? `Temps : ${timing.displayClock}`
                    : 'Coup d’envoi à venir'}
                </span>
              </div>
            </div>
          </section>

          {/* 2. Chronologie des Temps Forts (Buts, Cartons, Remplacements & VAR) */}
          {(matchEvents.length > 0 || hasVar) && (
            <section className="bg-[#121215] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center space-x-2">
                  <Activity size={16} className="text-[#38BDF8]" />
                  <h3 className="text-sm font-bold text-white">
                    Temps Forts &amp; Événements du Match
                  </h3>
                </div>
                {hasVar && (
                  <span className="inline-flex items-center space-x-1 bg-sky-500/20 border border-sky-400/60 text-sky-300 font-black px-2 py-0.5 rounded text-[10px]">
                    <ShieldAlert size={11} />
                    <span>VAR Active</span>
                  </span>
                )}
              </div>

              <div className="divide-y divide-white/[0.06]">
                {matchEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className={`py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs ${
                      ev.type === 'var'
                        ? 'bg-sky-950/25 -mx-2 px-2 rounded-lg border border-sky-500/20 my-1'
                        : ''
                    }`}
                  >
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <span className="w-10 text-center font-black text-[#38BDF8] tabular-nums shrink-0">
                        {ev.minute || 'Live'}
                      </span>
                      <div className="w-7 flex items-center justify-center shrink-0">
                        <EventTypeIcon event={ev} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {ev.detailText}
                        </p>
                        {ev.teamName && (
                          <p className="text-[10px] text-zinc-400 truncate">
                            {ev.teamName}
                          </p>
                        )}
                      </div>
                    </div>

                    {ev.side !== 'neutral' && (
                      <span
                        className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                          ev.side === 'home'
                            ? 'bg-[#38BDF8]/15 text-[#7DD3FC]'
                            : 'bg-indigo-500/15 text-indigo-300'
                        }`}
                      >
                        {ev.side === 'home' ? 'DOM' : 'EXT'}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 3. Drawn Tactical Pitch with Lineups, Faces, Positions, Cards, Subs & Points */}
          <MatchLineupsPitch
            match={match}
            lineupData={lineupData}
            loading={lineupLoading}
          />

          {/* 4. Statistiques du Match */}
          <MatchStatsSection
            stats={matchStats}
            team1={match.team1}
            team2={match.team2}
          />

          {/* 5. Pronostic Section */}
          <section className="bg-[#121215] border border-white/[0.08] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2">
                <Target size={16} className="text-[#38BDF8]" />
                <h3 className="text-sm font-bold text-white">
                  {match.prediction
                    ? 'Pronostic du Match'
                    : isExactScoreMatch(match)
                    ? 'Score Exact Analysé'
                    : 'Pronostic & Analyse'}
                </h3>
              </div>

              {match.status === 'won' ? (
                <span className="text-xs font-bold text-[#00C853]">GAGNÉ</span>
              ) : match.status === 'lost' ? (
                <span className="text-xs font-bold text-red-400">PERDU</span>
              ) : isEnded ? (
                <span className="text-xs font-semibold text-zinc-400">Terminé</span>
              ) : (
                <span className="text-xs font-semibold text-[#00C853] tabular-nums">
                  {match.confidence}% Confiance
                </span>
              )}
            </div>

            <div className="bg-zinc-900/90 border border-white/[0.06] rounded-xl p-4 text-center space-y-1.5">
              <span className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider block">
                {match.prediction
                  ? 'Sélection recommandée'
                  : isExactScoreMatch(match)
                  ? 'Score Exact'
                  : 'Estimation'}
              </span>
              <div className="text-2xl sm:text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-[#38BDF8] to-[#7DD3FC]">
                {match.prediction || match.score}
              </div>
              {match.prediction &&
                match.score &&
                match.score !== 'À venir' &&
                match.score !== match.prediction &&
                !timing.isLiveNow &&
                !isEnded && (
                  <p className="text-xs text-zinc-300 tabular-nums pt-0.5">
                    Score projeté haute convergence :{' '}
                    <span className="text-white font-bold">{match.score}</span>
                  </p>
                )}
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="bg-zinc-900/70 p-3 rounded-xl border border-white/[0.06] text-center">
                <span className="text-zinc-400 block">Cote</span>
                <span className="text-white font-bold text-sm tabular-nums mt-0.5 block">
                  {match.odds}
                </span>
              </div>
              <div className="bg-zinc-900/70 p-3 rounded-xl border border-white/[0.06] text-center">
                <span className="text-zinc-400 block">Points</span>
                <span className="text-[#38BDF8] font-bold text-sm tabular-nums mt-0.5 block">
                  {match.points ?? 0} pts
                </span>
              </div>
              <div className="bg-zinc-900/70 p-3 rounded-xl border border-white/[0.06] text-center">
                <span className="text-zinc-400 block">Confiance</span>
                <span className="text-[#00C853] font-bold text-sm tabular-nums mt-0.5 block">
                  {match.confidence}%
                </span>
              </div>
            </div>

            {match.analysisNote && (
              <div className="pt-1 space-y-1">
                <p className="text-xs font-bold text-[#38BDF8]">Analyse d&apos;avant-match</p>
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                  {match.analysisNote}
                </p>
              </div>
            )}
          </section>

          {/* 6. Public Community Comments Section */}
          <section className="bg-[#121215] border border-white/[0.08] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2">
                <MessageSquare size={16} className="text-[#38BDF8]" />
                <h3 className="text-sm font-bold text-white">
                  Commentaires ({comments.length})
                </h3>
              </div>
              <span className="text-[11px] text-zinc-400">Visible par tout le monde</span>
            </div>

            {isDemo ? (
              <div className="bg-zinc-900/80 border border-white/[0.08] rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-zinc-300">
                  Connectez-vous ou créez un compte pour publier un commentaire visible par tous les utilisateurs.
                </p>
                <button
                  type="button"
                  onClick={() => onDemoLockedClick?.()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white text-xs font-bold whitespace-nowrap shrink-0"
                >
                  Créer un compte
                </button>
              </div>
            ) : (
              <form onSubmit={handlePostComment} className="space-y-2.5">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Écrire un commentaire public sur ce match..."
                    className="flex-1 bg-zinc-900/90 border border-white/10 focus:border-[#38BDF8] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-zinc-500 outline-none resize-none"
                  />
                  <button
                    type="submit"
                    disabled={!commentText.trim() || isSubmitting}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#38BDF8] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center justify-center space-x-2 shadow shrink-0 transition-opacity"
                  >
                    <Send size={14} />
                    <span>{isSubmitting ? 'Envoi...' : 'Publier'}</span>
                  </button>
                </div>
                {commentText.length > 280 && (
                  <p className="text-[10px] text-zinc-400 text-right tabular-nums">
                    {commentText.length}/400 caractères
                  </p>
                )}
              </form>
            )}

            <div className="space-y-3 pt-1">
              {comments.length === 0 ? (
                <p className="text-xs text-zinc-400 py-4 text-center">
                  Aucun commentaire pour le moment. Soyez le premier à réagir sur ce match.
                </p>
              ) : (
                comments.map((comment) => (
                  <div
                    key={comment.id}
                    className="border-b border-white/[0.06] last:border-0 pb-3 last:pb-0 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center space-x-1.5 min-w-0">
                        <span className="font-bold text-white truncate">
                          {comment.authorName}
                        </span>
                        {comment.authorCountry && (
                          <span className="text-zinc-500 truncate">· {comment.authorCountry}</span>
                        )}
                      </div>
                      <span className="text-zinc-500 tabular-nums shrink-0">
                        {comment.createdAt}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed whitespace-pre-wrap break-words">
                      {comment.text}
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>,
    document.body
  );
}
