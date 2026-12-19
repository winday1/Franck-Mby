import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  ArrowLeft,
  ArrowLeftRight,
  BarChart3,
  Clock,
  Flame,
  Lock,
  MessageSquare,
  PauseCircle,
  Radio,
  Send,
  ShieldAlert,
  Sparkles,
  Swords,
  Target,
  Star,
  Shield,
  Award,
  CheckCircle2,
  Tv,
} from 'lucide-react';
import {
  FaceOffChallenge,
  LineupPlayer,
  LockedPrediction,
  Match,
  MatchComment,
  MatchEventItem,
  MatchLineupsResponse,
  MatchStatRow,
  PlayerRatingVote,
  RegisteredUserRecord,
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
  canLockPredictionForMatch,
  getEffectiveUserIdentity,
  parseScorePair,
} from '../utils/predictionsAndChallenges';
import {
  buildDeterministicPlayerVoteId,
  computePlayerAggregatedStats,
  extractMatchClockMinute,
  normalizeEntityKey,
} from '../utils/ratingsAndCards';
import { LockedPredictionCard } from './LockedPredictionCard';
import { LockPredictionModal } from './LockPredictionModal';
import { ChallengeModal } from './ChallengeModal';
import { PlayerTargetDescriptor } from './PlayerProfileModal';
import { ClubTargetDescriptor } from './ClubProfileModal';
import {
  MatchLineupsPitch,
  fetchMatchLineupsWithCache,
  getCachedMatchLineups,
  getMatchLineupsCacheKey,
} from './MatchLineupsPitch';
import { MatchDetailSkeleton, usePageSkeleton } from './Skeletons';

interface MatchDetailPageProps {
  match: Match | null;
  liveFeed?: LiveFeedMatch[];
  user: UserProfile;
  registeredUsers?: RegisteredUserRecord[];
  isFavorite: boolean;
  comments: MatchComment[];
  matchLockedPredictions?: LockedPrediction[];
  allLockedPredictions?: LockedPrediction[];
  challenges?: FaceOffChallenge[];
  onToggleFavorite: (matchId: string) => void;
  onAddComment: (matchId: string, text: string) => Promise<boolean>;
  onLockPrediction?: (params: {
    match: Match;
    homeScore: number;
    awayScore: number;
    rawText: string;
    contextMatchId?: string;
  }) => Promise<LockedPrediction | null>;
  onCreateChallenge?: (params: {
    opponent: Pick<RegisteredUserRecord, 'id' | 'name' | 'avatar'>;
    match: Match;
    homeScore: number;
    awayScore: number;
    penaltyType: 'jersey' | 'pseudo';
    tauntText: string;
    recipientId?: string;
    contextMatchId?: string;
  }) => Promise<FaceOffChallenge | null>;
  onOpenTribuneLive?: (matchId: string) => void;
  onOpenLiveStream?: (matchLabel: string) => void;
  allPlayerVotes?: PlayerRatingVote[];
  currentUserId?: string;
  onQuickPlayerVote?: (vote: PlayerRatingVote) => Promise<boolean>;
  onOpenPlayerPage?: (player: PlayerTargetDescriptor) => void;
  onOpenClubPage?: (club: ClubTargetDescriptor) => void;
  onDemoLockedClick?: () => void;
  onClose: () => void;
}

type MatchSheetTab = 'apercu' | 'compos' | 'stats' | 'chat';

function EventTypeIcon({ event }: { event: MatchEventItem }) {
  if (event.type === 'var') {
    return (
      <span
        className={`px-1.5 py-0.5 rounded text-[9px] font-black tracking-wider border ${
          event.isOverturned
            ? 'bg-red-50 border-red-300 text-red-700'
            : 'bg-sky-50 border-sky-300 text-[#0052A5]'
        }`}
      >
        VAR
      </span>
    );
  }
  if (event.type === 'yellow') {
    return <span className="inline-block w-2.5 h-3.5 rounded-[1px] bg-amber-400 border border-amber-500/40" />;
  }
  if (event.type === 'red') {
    return <span className="inline-block w-2.5 h-3.5 rounded-[1px] bg-red-600" />;
  }
  if (event.type === 'sub') {
    return <ArrowLeftRight size={13} className="text-[#009E40]" />;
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
  if (!stats || stats.length === 0) {
    return (
      <section className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-2">
        <BarChart3 size={28} className="mx-auto text-slate-300" />
        <p className="text-sm font-bold text-slate-900">Statistiques indisponibles</p>
        <p className="text-xs text-slate-500">
          Les données détaillées s&apos;affichent dès le coup d&apos;envoi.
        </p>
      </section>
    );
  }

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
        <div className="flex items-center space-x-2">
          <BarChart3 size={15} className="text-[#009E40]" />
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
            Statistiques
          </h3>
        </div>
        <div className="flex items-center space-x-2 text-[11px] font-bold">
          <span className="text-[#009E40] truncate max-w-[100px]">{team1}</span>
          <span className="text-slate-300">vs</span>
          <span className="text-[#0052A5] truncate max-w-[100px]">{team2}</span>
        </div>
      </div>

      <div className="space-y-3.5">
        {stats.map((row) => {
          const hNum = parseFloat(row.homeValue.replace('%', '')) || 0;
          const aNum = parseFloat(row.awayValue.replace('%', '')) || 0;
          const total = hNum + aNum;
          const homePct = total > 0 ? Math.round((hNum / total) * 100) : 50;
          const awayPct = total > 0 ? 100 - homePct : 50;

          return (
            <div key={row.key} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="font-black text-slate-900 w-12 text-left">{row.homeValue}</span>
                <span className="text-[11px] text-slate-600 font-semibold text-center flex-1">
                  {row.label}
                </span>
                <span className="font-black text-slate-900 w-12 text-right">{row.awayValue}</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden flex gap-0.5">
                <div
                  style={{ width: `${homePct}%` }}
                  className="h-full bg-[#009E40] transition-all duration-300 rounded-l-full"
                />
                <div
                  style={{ width: `${awayPct}%` }}
                  className="h-full bg-[#0052A5] transition-all duration-300 rounded-r-full"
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
  registeredUsers = [],
  isFavorite,
  comments,
  matchLockedPredictions = [],
  allLockedPredictions = [],
  challenges = [],
  onToggleFavorite,
  onAddComment,
  onLockPrediction,
  onCreateChallenge,
  onOpenTribuneLive,
  onOpenLiveStream,
  allPlayerVotes = [],
  currentUserId = '',
  onQuickPlayerVote,
  onOpenPlayerPage,
  onOpenClubPage,
  onDemoLockedClick,
  onClose,
}: MatchDetailPageProps) {
  const [activeTab, setActiveTab] = useState<MatchSheetTab>('apercu');
  const [commentText, setCommentText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLockModalOpen, setIsLockModalOpen] = useState(false);
  const [quickPromptIdx, setQuickPromptIdx] = useState(0);
  const [challengeOpponent, setChallengeOpponent] = useState<Pick<
    RegisteredUserRecord,
    'id' | 'name' | 'avatar'
  > | null>(null);
  const nowMs = useSharedNowMs(Boolean(match));

  const cacheKey = match ? getMatchLineupsCacheKey(match) : '';
  const [lineupData, setLineupData] = useState<MatchLineupsResponse | null>(() =>
    match ? getCachedMatchLineups(match) : null
  );
  const [lineupLoading, setLineupLoading] = useState<boolean>(() =>
    match ? !getCachedMatchLineups(match) : false
  );
  const [aiAnalysis, setAiAnalysis] = useState<{
    summary: string;
    tacticalKey: string;
    keyFactors: string[];
    suggestedPick: string;
    riskLevel: 'Faible' | 'Modéré' | 'Élevé';
    confidenceNote: string;
  } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab('apercu');
    setAiAnalysis(null);
    setAiError(null);
    setAiLoading(false);
  }, [match?.id]);

  const handleRequestAiAnalysis = async () => {
    if (!match || aiLoading) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/analyze-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          match: {
            team1: match.team1,
            team2: match.team2,
            league: match.league,
            sport: match.sport,
            date: match.date,
            time: match.time,
            score: match.score,
            prediction: match.prediction,
            odds: match.odds,
            confidence: match.confidence,
            status: match.status,
            analysisNote: match.analysisNote,
          },
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        analysis?: {
          summary: string;
          tacticalKey: string;
          keyFactors: string[];
          suggestedPick: string;
          riskLevel: 'Faible' | 'Modéré' | 'Élevé';
          confidenceNote: string;
        };
        error?: string;
      };
      if (!res.ok || !data?.ok || !data?.analysis) {
        setAiError(data?.error || "Impossible de générer l'analyse IA pour le moment.");
        return;
      }
      setAiAnalysis(data.analysis);
    } catch {
      setAiError('Connexion au serveur interrompue. Réessayez.');
    } finally {
      setAiLoading(false);
    }
  };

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

  const showDetailSkeleton = usePageSkeleton(
    lineupLoading && !lineupData,
    Boolean(match),
    220,
    match?.id
  );

  if (!match) return null;

  const timing = computeMatchTimingState(match, nowMs, liveFeed);
  const isEnded =
    match.status === 'won' || match.status === 'lost' || timing.isFinished;
  const isDemo = isDemoAccount(user);

  const minuteText = isEnded
    ? "FIN · 90'"
    : timing.isHalfTime
    ? "MT · 45'"
    : timing.isLiveNow
    ? timing.displayClock
    : match.date;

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

  const allStarters: Array<{ player: LineupPlayer; clubName: string }> = [
    ...(lineupData?.home.starters || []).map((p) => ({
      player: p,
      clubName: lineupData?.home.teamName || match.team1,
    })),
    ...(lineupData?.away.starters || []).map((p) => ({
      player: p,
      clubName: lineupData?.away.teamName || match.team2,
    })),
  ].sort(
    (a, b) =>
      b.player.goals * 3 + b.player.rating - (a.player.goals * 3 + a.player.rating)
  );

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

  const tabs: Array<{ id: MatchSheetTab; label: string; count?: number }> = [
    { id: 'apercu', label: 'Aperçu' },
    { id: 'compos', label: 'Compos' },
    { id: 'stats', label: 'Stats' },
    { id: 'chat', label: 'Chat', count: comments.length + matchLockedPredictions.length },
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-[70] bg-[#F2F4F7] text-slate-900 flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`${match.team1} vs ${match.team2}`}
    >
      {/* Top BeSoccer Emerald-to-Blue Header */}
      <header className="flex-shrink-0 bg-gradient-to-r from-[#054A25] via-[#007D34] to-[#0052A5] text-white px-3 sm:px-4 h-12 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[40px] pr-2 inline-flex items-center space-x-1 text-xs font-extrabold text-white hover:opacity-85 whitespace-nowrap shrink-0"
        >
          <ArrowLeft size={18} />
          <span>Retour</span>
        </button>

        <div className="flex items-center space-x-1.5 min-w-0">
          <LeagueLogo leagueName={match.league} sport={match.sport} size="w-4 h-4" />
          <p className="text-[11.5px] font-extrabold uppercase tracking-tight truncate">
            {match.league}
            <span className="opacity-65"> · Nº{getMatchBetNumber(match)}</span>
          </p>
        </div>

        <div className="min-h-[40px] min-w-[40px] flex items-center justify-end shrink-0">
          <FavoriteHeartButton
            isFavorite={isFavorite}
            onToggle={() => onToggleFavorite(match.id)}
            size={18}
          />
        </div>
      </header>

      {/* Main Scrollable BeSoccer Match Sheet */}
      <div className="flex-1 overflow-y-auto overscroll-y-contain">
        {showDetailSkeleton ? (
          <MatchDetailSkeleton />
        ) : (
          <>
            {/* Deep Emerald-Navy Match Scoreboard Hero */}
            <section className="bg-gradient-to-b from-[#063A1F] via-[#082B36] to-[#0B1F33] text-white px-4 py-4">
              <div className="max-w-3xl mx-auto space-y-3">
                <div className="flex items-center justify-between text-[10.5px] text-emerald-100/85">
                  <span className="truncate font-semibold">
                    {formatSportWithEmoji(match.sport)} · {match.date} à {match.time}
                  </span>
                  <div className="flex items-center space-x-2 shrink-0 font-bold tabular-nums">
                    {hasVar && (
                      <span
                        title={varSummary || 'Vérification VAR'}
                        className="bg-sky-500/30 border border-sky-300/60 text-sky-100 font-black px-1.5 py-0.5 rounded text-[9px]"
                      >
                        VAR
                      </span>
                    )}
                    {isEnded ? (
                      <span className="uppercase">Terminé</span>
                    ) : timing.isHalfTime ? (
                      <span className="text-amber-300 inline-flex items-center space-x-1">
                        <PauseCircle size={12} />
                        <span>Mi-temps</span>
                      </span>
                    ) : timing.isLiveNow ? (
                      <span className="text-[#4ADE80] inline-flex items-center space-x-1">
                        <Radio size={11} className="animate-pulse" />
                        <span>DIRECT</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center space-x-1">
                        <Clock size={11} />
                        <MatchCountdown match={match} liveFeed={liveFeed} />
                      </span>
                    )}
                  </div>
                </div>

                {/* Main Scoreboard Grid */}
                <div className="grid grid-cols-3 items-center gap-2 py-1">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenClubPage?.({
                        name: match.team1,
                        league: match.league,
                        sport: match.sport,
                        matchId: match.id,
                      })
                    }
                    className="flex flex-col items-center text-center space-y-1.5 min-w-0 group"
                  >
                    <TeamLogo teamName={match.team1} size="w-12 h-12 sm:w-14 sm:h-14" />
                    <h2 className="text-xs sm:text-sm font-extrabold text-white leading-tight line-clamp-2 group-hover:text-[#4ADE80]">
                      {match.team1}
                    </h2>
                    {onOpenClubPage && (
                      <span className="text-[9.5px] font-bold text-sky-300 inline-flex items-center space-x-0.5">
                        <Shield size={9} />
                        <span>Page Club</span>
                      </span>
                    )}
                  </button>

                  <div className="flex flex-col items-center justify-center text-center space-y-1">
                    {isEnded ? (
                      <div className="font-display-score text-4xl sm:text-5xl font-extrabold text-white tabular-nums leading-none">
                        {timing.liveScore ||
                          lineupData?.score ||
                          (match.score && match.score !== 'À venir' ? match.score : 'FIN')}
                      </div>
                    ) : timing.isLiveNow ? (
                      <div className="font-display-score text-4xl sm:text-5xl font-extrabold text-white tabular-nums leading-none">
                        {timing.liveScore || lineupData?.score || '0 - 0'}
                      </div>
                    ) : (
                      <div className="font-display-score text-3xl sm:text-4xl font-extrabold text-white tabular-nums leading-none">
                        {match.time}
                      </div>
                    )}
                    <span
                      className={`text-[10.5px] font-black px-2 py-0.5 rounded tabular-nums ${
                        timing.isLiveNow && !isEnded
                          ? 'bg-[#009E40] text-white'
                          : 'bg-white/15 text-emerald-100'
                      }`}
                    >
                      {minuteText}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenClubPage?.({
                        name: match.team2,
                        league: match.league,
                        sport: match.sport,
                        matchId: match.id,
                      })
                    }
                    className="flex flex-col items-center text-center space-y-1.5 min-w-0 group"
                  >
                    <TeamLogo teamName={match.team2} size="w-12 h-12 sm:w-14 sm:h-14" />
                    <h2 className="text-xs sm:text-sm font-extrabold text-white leading-tight line-clamp-2 group-hover:text-[#4ADE80]">
                      {match.team2}
                    </h2>
                    {onOpenClubPage && (
                      <span className="text-[9.5px] font-bold text-sky-300 inline-flex items-center space-x-0.5">
                        <Shield size={9} />
                        <span>Page Club</span>
                      </span>
                    )}
                  </button>
                </div>

                {(totalYellows > 0 || totalReds > 0 || totalSubs > 0) && (
                  <div className="flex items-center justify-center space-x-4 text-[10.5px] font-bold text-emerald-100/85 tabular-nums pt-1 border-t border-white/10">
                    {totalYellows > 0 && (
                      <span className="inline-flex items-center space-x-1">
                        <span className="w-2 h-2.5 rounded-[1px] bg-amber-400" />
                        <span>{totalYellows}</span>
                      </span>
                    )}
                    {totalReds > 0 && (
                      <span className="inline-flex items-center space-x-1">
                        <span className="w-2 h-2.5 rounded-[1px] bg-red-500" />
                        <span>{totalReds}</span>
                      </span>
                    )}
                    {totalSubs > 0 && (
                      <span className="inline-flex items-center space-x-1">
                        <ArrowLeftRight size={11} className="text-[#4ADE80]" />
                        <span>{totalSubs}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Sticky White BeSoccer 4-Tab Bar */}
            <nav className="sticky top-0 z-20 bg-white border-b border-slate-200 shadow-xs">
              <div className="max-w-3xl mx-auto grid grid-cols-4">
                {tabs.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative h-11 text-[11.5px] font-extrabold uppercase tracking-tight flex items-center justify-center space-x-1 transition-colors whitespace-nowrap ${
                        active ? 'text-[#009E40]' : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {tab.count !== undefined && tab.count > 0 && (
                        <span className="text-[10px] opacity-75 tabular-nums">({tab.count})</span>
                      )}
                      {active && (
                        <span className="absolute bottom-0 left-2 right-2 h-[2.5px] bg-[#009E40]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </nav>

            {/* Tab Content Area */}
            <div className="max-w-3xl mx-auto px-3 sm:px-4 py-3.5 pb-12 space-y-3">
              {/* TAB 1: APERÇU */}
              {activeTab === 'apercu' && (
                <>
                  {/* Tribune Live Banner when match is live */}
                  {timing.isLiveNow && !isEnded && onOpenTribuneLive && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = match.id;
                        onClose();
                        onOpenTribuneLive(targetId);
                      }}
                      className="w-full min-h-[48px] rounded-lg bg-gradient-to-r from-rose-600 via-orange-500 to-amber-500 p-3 flex items-center justify-between gap-3 text-white shadow-xs"
                    >
                      <div className="flex items-center space-x-2 text-left min-w-0">
                        <Flame size={17} className="shrink-0 animate-pulse" />
                        <div className="min-w-0">
                          <p className="text-xs font-black truncate">Tribune Live</p>
                          <p className="text-[10.5px] text-white/90 truncate">
                            Réactions en direct des supporters
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-black px-2.5 py-1 rounded bg-black/25 shrink-0">
                        Entrer
                      </span>
                    </button>
                  )}

                  {/* TV Live Streaming Button */}
                  {!isEnded && onOpenLiveStream && (
                    <button
                      type="button"
                      onClick={() => onOpenLiveStream(`${match.team1} ${match.team2}`)}
                      className="w-full min-h-[46px] rounded-lg bg-white border border-slate-200 hover:border-[#0052A5] px-3 py-2.5 flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-center space-x-2.5 text-left min-w-0">
                        <div className="w-8 h-8 rounded-md bg-sky-50 text-[#0052A5] flex items-center justify-center shrink-0">
                          <Tv size={16} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-slate-900 truncate">
                            TV &amp; Streaming Live
                          </p>
                          <p className="text-[10.5px] text-slate-500 truncate">
                            HLS (.m3u8), M3U, Xtream &amp; GameDay
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-extrabold px-2.5 py-1 rounded bg-[#0052A5] text-white shrink-0">
                        Regarder
                      </span>
                    </button>
                  )}

                  {/* Pronostic Card */}
                  <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <div className="flex items-center space-x-1.5">
                        <Target size={15} className="text-[#009E40]" />
                        <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                          {match.prediction
                            ? 'Pronostic'
                            : isExactScoreMatch(match)
                            ? 'Score Exact'
                            : 'Analyse'}
                        </h3>
                      </div>

                      {match.status === 'won' ? (
                        <span className="text-[11px] font-black text-[#009E40]">GAGNÉ</span>
                      ) : match.status === 'lost' ? (
                        <span className="text-[11px] font-black text-red-600">PERDU</span>
                      ) : isEnded ? (
                        <span className="text-[11px] font-bold text-slate-500">Terminé</span>
                      ) : (
                        <span className="text-[11px] font-extrabold text-[#009E40] tabular-nums">
                          {match.confidence}% Confiance
                        </span>
                      )}
                    </div>

                    <div className="bg-[#F6F8FA] border border-slate-100 rounded-lg p-3.5 text-center space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                        Sélection recommandée
                      </span>
                      <div className="text-2xl font-black text-[#0052A5]">
                        {match.prediction || match.score}
                      </div>
                      {match.prediction &&
                        match.score &&
                        match.score !== 'À venir' &&
                        match.score !== match.prediction &&
                        !timing.isLiveNow &&
                        !isEnded && (
                          <p className="text-[11px] text-slate-600 tabular-nums">
                            Score projeté : <strong className="text-slate-900">{match.score}</strong>
                          </p>
                        )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="bg-[#F6F8FA] p-2.5 rounded-lg text-center">
                        <span className="text-[10px] text-slate-500 block">Cote</span>
                        <span className="text-slate-900 font-black text-sm tabular-nums">
                          {match.odds}
                        </span>
                      </div>
                      <div className="bg-[#F6F8FA] p-2.5 rounded-lg text-center">
                        <span className="text-[10px] text-slate-500 block">Points</span>
                        <span className="text-[#0052A5] font-black text-sm tabular-nums">
                          {match.points ?? 0}
                        </span>
                      </div>
                      <div className="bg-[#F6F8FA] p-2.5 rounded-lg text-center">
                        <span className="text-[10px] text-slate-500 block">Confiance</span>
                        <span className="text-[#009E40] font-black text-sm tabular-nums">
                          {match.confidence}%
                        </span>
                      </div>
                    </div>

                    {match.analysisNote && (
                      <div className="pt-1 border-t border-slate-100 space-y-1">
                        <p className="text-[11px] font-extrabold text-[#0052A5]">
                          Analyse d&apos;avant-match
                        </p>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {match.analysisNote}
                        </p>
                      </div>
                    )}

                    {/* Live WeScore IA Match Breakdown */}
                    <div className="pt-2 border-t border-slate-100 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center space-x-1.5">
                          <Sparkles size={14} className="text-[#009E40]" />
                          <span className="text-[11px] font-extrabold uppercase tracking-wide text-slate-900">
                            Analyse WeScore IA
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleRequestAiAnalysis()}
                          disabled={aiLoading}
                          className="min-h-[34px] px-3 rounded-lg bg-gradient-to-r from-[#009E40] to-[#0052A5] text-white text-[11px] font-bold flex items-center space-x-1.5 hover:opacity-95 active:scale-95 transition-all disabled:opacity-50"
                        >
                          <Sparkles size={12} />
                          <span>
                            {aiLoading
                              ? 'Analyse...'
                              : aiAnalysis
                              ? 'Actualiser'
                              : 'Analyser ce match'}
                          </span>
                        </button>
                      </div>

                      {aiError && (
                        <div className="bg-red-50 border border-red-200 rounded-lg p-2.5 text-[11px] text-red-700 font-medium">
                          {aiError}
                        </div>
                      )}

                      {aiLoading && !aiAnalysis && (
                        <div className="bg-[#F6F8FA] border border-slate-200 rounded-lg p-3 space-y-2 animate-pulse">
                          <div className="h-3 bg-slate-200 rounded w-5/6" />
                          <div className="h-3 bg-slate-200 rounded w-2/3" />
                          <div className="h-3 bg-slate-200 rounded w-1/2" />
                        </div>
                      )}

                      {aiAnalysis && (
                        <div className="bg-gradient-to-br from-emerald-50/70 to-sky-50/70 border border-emerald-200/80 rounded-xl p-3 space-y-2.5">
                          <p className="text-xs text-slate-800 leading-relaxed font-medium">
                            {aiAnalysis.summary}
                          </p>
                          <div className="bg-white/90 border border-slate-200/80 rounded-lg p-2.5 space-y-1">
                            <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#0052A5]">
                              Clé tactique
                            </p>
                            <p className="text-xs text-slate-700 leading-relaxed">
                              {aiAnalysis.tacticalKey}
                            </p>
                          </div>
                          {aiAnalysis.keyFactors.length > 0 && (
                            <ul className="space-y-1">
                              {aiAnalysis.keyFactors.map((factor, idx) => (
                                <li
                                  key={`${idx}-${factor.slice(0, 12)}`}
                                  className="text-[11px] text-slate-700 flex items-start space-x-1.5"
                                >
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#009E40] mt-1.5 shrink-0" />
                                  <span>{factor}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-emerald-200/60">
                            <div className="text-[11px]">
                              <span className="text-slate-500">Orientation IA : </span>
                              <span className="font-extrabold text-[#0052A5]">
                                {aiAnalysis.suggestedPick}
                              </span>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-black border ${
                                aiAnalysis.riskLevel === 'Faible'
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                  : aiAnalysis.riskLevel === 'Élevé'
                                  ? 'bg-red-100 text-red-800 border-red-300'
                                  : 'bg-amber-100 text-amber-800 border-amber-300'
                              }`}
                            >
                              Risque {aiAnalysis.riskLevel}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 italic">
                            {aiAnalysis.confidenceNote}
                          </p>
                        </div>
                      )}
                    </div>
                  </section>

                  {/* Timeline Events */}
                  {(matchEvents.length > 0 || hasVar) && (
                    <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                        <div className="flex items-center space-x-1.5">
                          <Activity size={15} className="text-[#009E40]" />
                          <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                            Temps Forts
                          </h3>
                        </div>
                        {hasVar && (
                          <span className="inline-flex items-center space-x-1 bg-sky-50 border border-sky-200 text-[#0052A5] font-black px-2 py-0.5 rounded text-[10px]">
                            <ShieldAlert size={11} />
                            <span>VAR</span>
                          </span>
                        )}
                      </div>

                      <div className="divide-y divide-slate-100">
                        {matchEvents.map((ev) => (
                          <div
                            key={ev.id}
                            className={`py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs ${
                              ev.type === 'var' ? 'bg-sky-50/70 -mx-2 px-2 rounded' : ''
                            }`}
                          >
                            <div className="flex items-center space-x-2.5 min-w-0">
                              <span className="w-9 text-center font-black text-[#009E40] tabular-nums shrink-0">
                                {ev.minute || 'Live'}
                              </span>
                              <div className="w-6 flex items-center justify-center shrink-0">
                                <EventTypeIcon event={ev} />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 truncate">
                                  {ev.detailText}
                                </p>
                                {ev.teamName && (
                                  <p className="text-[10px] text-slate-500 truncate">
                                    {ev.teamName}
                                  </p>
                                )}
                              </div>
                            </div>

                            {ev.side !== 'neutral' && (
                              <span
                                className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded shrink-0 ${
                                  ev.side === 'home'
                                    ? 'bg-emerald-50 text-[#009E40]'
                                    : 'bg-sky-50 text-[#0052A5]'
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
                </>
              )}

              {/* TAB 2: COMPOS */}
              {activeTab === 'compos' && (
                <>
                  {(() => {
                    if (allStarters.length === 0) return null;
                    const clockNum = extractMatchClockMinute(
                      lineupData?.matchClock || timing.displayClock
                    );
                    const showLivePrompt = timing.isLiveNow && !isEnded && onQuickPlayerVote;
                    const targetEntry = allStarters[quickPromptIdx % allStarters.length];
                    const liveVoteId = buildDeterministicPlayerVoteId(
                      'live60',
                      match.id,
                      targetEntry.player.name,
                      currentUserId
                    );
                    const existingLiveVote = allPlayerVotes.find((v) => v.id === liveVoteId);

                    return (
                      <>
                        {showLivePrompt && (
                          <section className="rounded-lg bg-amber-50 border border-amber-300 p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center space-x-1.5 min-w-0">
                                <Star size={15} className="text-amber-500 fill-amber-500 shrink-0" />
                                <p className="text-xs font-black text-slate-900 truncate">
                                  {clockNum >= 60 ? `${clockNum}' · ` : ''}
                                  Note {targetEntry.player.shortName} en direct ?
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setQuickPromptIdx((prev) => prev + 1)}
                                className="text-[11px] font-bold text-[#0052A5] whitespace-nowrap shrink-0"
                              >
                                Autre ↻
                              </button>
                            </div>

                            {existingLiveVote ? (
                              <div className="flex items-center justify-between text-xs text-[#009E40] font-bold">
                                <span className="inline-flex items-center space-x-1">
                                  <CheckCircle2 size={14} />
                                  <span>Noté {existingLiveVote.overallScore}/10</span>
                                </span>
                                {onOpenPlayerPage && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenPlayerPage({
                                        id: targetEntry.player.id,
                                        name: targetEntry.player.name,
                                        clubName: targetEntry.clubName,
                                        league: match.league,
                                        sport: match.sport,
                                        position: targetEntry.player.position,
                                        jersey: targetEntry.player.jersey,
                                        photoUrl: targetEntry.player.photoUrl,
                                        fallbackRating: targetEntry.player.rating,
                                        lineupPlayer: targetEntry.player,
                                        match,
                                      })
                                    }
                                    className="text-[#0052A5] underline font-bold"
                                  >
                                    Voir fiche
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                {[1, 2, 3, 4, 5].map((stars) => (
                                  <button
                                    key={stars}
                                    type="button"
                                    onClick={() => {
                                      if (isDemo) {
                                        onDemoLockedClick?.();
                                        return;
                                      }
                                      const now = Date.now();
                                      void onQuickPlayerVote({
                                        id: liveVoteId,
                                        matchId: match.id,
                                        matchLabel: `${match.team1} vs ${match.team2}`,
                                        matchDate: match.date,
                                        playerKey: normalizeEntityKey(targetEntry.player.name),
                                        playerName: targetEntry.player.name,
                                        clubName: targetEntry.clubName,
                                        position: targetEntry.player.position,
                                        jersey: targetEntry.player.jersey,
                                        photoUrl: targetEntry.player.photoUrl,
                                        phase: 'live60',
                                        userId: currentUserId,
                                        userName: user.name || 'Supporter',
                                        userAvatar: user.avatar,
                                        overallScore: stars * 2,
                                        liveStars: stars,
                                        createdAt: new Date(now).toLocaleTimeString('fr-FR', {
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        }),
                                        createdAtMs: now,
                                      });
                                    }}
                                    className="flex-1 h-9 rounded-md bg-white border border-amber-300 hover:bg-amber-100 flex items-center justify-center space-x-1"
                                  >
                                    <span className="text-xs font-black text-slate-900">{stars}</span>
                                    <Star size={12} className="text-amber-500 fill-amber-500" />
                                  </button>
                                ))}
                              </div>
                            )}
                          </section>
                        )}

                        {onOpenPlayerPage && (
                          <section className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 flex items-center space-x-1.5">
                                <Award size={14} className="text-[#009E40]" />
                                <span>Notes Joueurs</span>
                              </h3>
                              <span className="text-[10px] text-slate-500">Touchez pour noter</span>
                            </div>

                            <div className="flex space-x-2 overflow-x-auto scrollbar-none pb-0.5">
                              {allStarters.slice(0, 12).map(({ player: lp, clubName }) => {
                                const pStats = computePlayerAggregatedStats(
                                  lp.name,
                                  allPlayerVotes,
                                  lp.rating
                                );
                                return (
                                  <button
                                    key={`${clubName}_${lp.id}_${lp.name}`}
                                    type="button"
                                    onClick={() =>
                                      onOpenPlayerPage({
                                        id: lp.id,
                                        name: lp.name,
                                        clubName,
                                        league: match.league,
                                        sport: match.sport,
                                        position: lp.position,
                                        jersey: lp.jersey,
                                        photoUrl: lp.photoUrl,
                                        fallbackRating: lp.rating,
                                        lineupPlayer: lp,
                                        match,
                                      })
                                    }
                                    className="w-[112px] shrink-0 rounded-lg bg-[#F6F8FA] border border-slate-200 hover:border-[#009E40] p-2 text-center space-y-1 transition-colors"
                                  >
                                    <div className="w-10 h-10 mx-auto rounded-full overflow-hidden border border-slate-200 bg-white flex items-center justify-center">
                                      {lp.photoUrl ? (
                                        <img
                                          src={lp.photoUrl}
                                          alt={lp.name}
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover object-top"
                                        />
                                      ) : (
                                        <span className="text-[10px] font-black text-[#0052A5]">
                                          {lp.shortName.slice(0, 2).toUpperCase()}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[10.5px] font-bold text-slate-900 truncate">
                                      {lp.shortName}
                                    </p>
                                    <span className="inline-block px-1.5 py-0.5 rounded bg-[#009E40] text-white text-[10px] font-black tabular-nums">
                                      {pStats.displayNote.toFixed(1)}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </section>
                        )}
                      </>
                    );
                  })()}

                  <div className="rounded-lg overflow-hidden border border-slate-200 bg-[#0A301C]">
                    <MatchLineupsPitch
                      match={match}
                      lineupData={lineupData}
                      loading={lineupLoading}
                      onOpenPlayer={
                        onOpenPlayerPage
                          ? (lp, clubName) =>
                              onOpenPlayerPage({
                                id: lp.id,
                                name: lp.name,
                                clubName,
                                league: match.league,
                                sport: match.sport,
                                position: lp.position,
                                jersey: lp.jersey,
                                photoUrl: lp.photoUrl,
                                fallbackRating: lp.rating,
                                lineupPlayer: lp,
                                match,
                              })
                          : undefined
                      }
                      onOpenClub={
                        onOpenClubPage
                          ? (clubName) =>
                              onOpenClubPage({
                                name: clubName,
                                league: match.league,
                                sport: match.sport,
                                matchId: match.id,
                              })
                          : undefined
                      }
                    />
                  </div>
                </>
              )}

              {/* TAB 3: STATS */}
              {activeTab === 'stats' && (
                <MatchStatsSection
                  stats={matchStats}
                  team1={match.team1}
                  team2={match.team2}
                />
              )}

              {/* TAB 4: CHAT */}
              {activeTab === 'chat' && (
                <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap pb-2 border-b border-slate-100">
                    <div className="flex items-center space-x-1.5">
                      <MessageSquare size={15} className="text-[#009E40]" />
                      <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                        Chat ({comments.length + matchLockedPredictions.length})
                      </h3>
                    </div>

                    {onLockPrediction && canLockPredictionForMatch(match, nowMs, liveFeed).allowed && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isDemo) {
                            onDemoLockedClick?.();
                            return;
                          }
                          setIsLockModalOpen(true);
                        }}
                        className="h-8 px-2.5 rounded-md bg-[#0052A5] hover:bg-[#00448A] text-white text-[10.5px] font-black inline-flex items-center space-x-1 whitespace-nowrap"
                      >
                        <Lock size={12} />
                        <span>Verrouiller prono</span>
                      </button>
                    )}
                  </div>

                  {matchLockedPredictions.length > 0 && (
                    <div className="space-y-2">
                      {matchLockedPredictions.map((pred) => (
                        <LockedPredictionCard
                          key={pred.id}
                          prediction={pred}
                          compact
                          onAuthorClick={() => {
                            if (
                              onCreateChallenge &&
                              pred.userName.trim().toLowerCase() !==
                                (user.name || '').trim().toLowerCase()
                            ) {
                              if (isDemo) {
                                onDemoLockedClick?.();
                                return;
                              }
                              const found = registeredUsers.find(
                                (u) =>
                                  u.id === pred.userId ||
                                  u.name.trim().toLowerCase() === pred.userName.trim().toLowerCase()
                              );
                              setChallengeOpponent(
                                found || {
                                  id: pred.userId,
                                  name: pred.userName,
                                  avatar: pred.userAvatar,
                                }
                              );
                            }
                          }}
                        />
                      ))}
                    </div>
                  )}

                  {isDemo ? (
                    <div className="bg-[#F6F8FA] border border-slate-200 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <p className="text-xs text-slate-600">
                        Connectez-vous pour verrouiller un prono ou commenter ce match.
                      </p>
                      <button
                        type="button"
                        onClick={() => onDemoLockedClick?.()}
                        className="h-9 px-3.5 rounded-md bg-[#009E40] text-white text-xs font-bold whitespace-nowrap shrink-0"
                      >
                        Créer un compte
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handlePostComment} className="space-y-2">
                      {(() => {
                        const parsedDraft = parseScorePair(commentText);
                        const canLock =
                          Boolean(onLockPrediction) &&
                          canLockPredictionForMatch(match, nowMs, liveFeed).allowed &&
                          Boolean(parsedDraft);
                        if (!canLock || !parsedDraft) return null;
                        return (
                          <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs">
                            <span className="text-[#007A33] font-bold truncate">
                              Score ({parsedDraft.home}-{parsedDraft.away}) détecté !
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!onLockPrediction) return;
                                const locked = await onLockPrediction({
                                  match,
                                  homeScore: parsedDraft.home,
                                  awayScore: parsedDraft.away,
                                  rawText: commentText.trim(),
                                  contextMatchId: match.id,
                                });
                                if (locked) setCommentText('');
                              }}
                              className="px-2.5 py-1 rounded bg-[#009E40] text-white text-[10.5px] font-black inline-flex items-center space-x-1 whitespace-nowrap shrink-0"
                            >
                              <Lock size={11} />
                              <span>Verrouiller</span>
                            </button>
                          </div>
                        );
                      })()}

                      <div className="flex flex-col sm:flex-row gap-2">
                        <textarea
                          rows={2}
                          maxLength={400}
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          placeholder={`Ex: ${match.team1} 2-1 ${match.team2} ou votre avis...`}
                          className="flex-1 bg-[#F6F8FA] border border-slate-200 focus:border-[#009E40] focus:bg-white rounded-lg px-3 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none resize-none"
                        />
                        <button
                          type="submit"
                          disabled={!commentText.trim() || isSubmitting}
                          className="h-10 px-4 rounded-lg bg-[#009E40] hover:bg-[#008837] disabled:opacity-45 text-white text-xs font-extrabold inline-flex items-center justify-center space-x-1.5 shrink-0"
                        >
                          <Send size={13} />
                          <span>{isSubmitting ? 'Envoi...' : 'Publier'}</span>
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="divide-y divide-slate-100 pt-1">
                    {comments.length === 0 ? (
                      <p className="text-xs text-slate-400 py-5 text-center">
                        Aucun commentaire pour le moment.
                      </p>
                    ) : (
                      comments.map((comment) => {
                        const matchedUser = registeredUsers.find(
                          (u) =>
                            (comment.authorId && u.id === comment.authorId) ||
                            u.name.trim().toLowerCase() === comment.authorName.trim().toLowerCase()
                        );
                        const authorIdentity = matchedUser
                          ? getEffectiveUserIdentity(
                              matchedUser,
                              allLockedPredictions,
                              challenges,
                              nowMs
                            )
                          : null;
                        const isSelf =
                          comment.authorName.trim().toLowerCase() ===
                          (user.name || '').trim().toLowerCase();
                        const isGold = Boolean(authorIdentity?.isCertifiedSeer);

                        return (
                          <div
                            key={comment.id}
                            className={`py-3 first:pt-1 last:pb-0 space-y-1 ${
                              isGold ? 'bg-amber-50/70 -mx-2 px-2 rounded-lg border border-amber-200 my-1' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <div className="flex items-center space-x-1.5 min-w-0">
                                <span
                                  className={`font-extrabold truncate ${
                                    isGold ? 'text-amber-900' : 'text-slate-900'
                                  }`}
                                >
                                  {authorIdentity?.displayName || comment.authorName}
                                </span>
                                {isGold && (
                                  <span className="inline-flex items-center space-x-0.5 text-[9px] font-black text-amber-900 bg-amber-200 px-1.5 py-0.5 rounded shrink-0">
                                    <Sparkles size={9} />
                                    <span>Devin</span>
                                  </span>
                                )}
                                {comment.authorCountry && (
                                  <span className="text-slate-400 truncate">
                                    · {comment.authorCountry}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center space-x-2 shrink-0">
                                {!isSelf && onCreateChallenge && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isDemo) {
                                        onDemoLockedClick?.();
                                        return;
                                      }
                                      setChallengeOpponent(
                                        matchedUser || {
                                          id: comment.authorId || comment.authorName,
                                          name: comment.authorName,
                                        }
                                      );
                                    }}
                                    className="text-[10px] font-black text-orange-600 hover:underline inline-flex items-center space-x-0.5"
                                  >
                                    <Swords size={11} />
                                    <span>Défier</span>
                                  </button>
                                )}
                                <span className="text-slate-400 tabular-nums">
                                  {comment.createdAt}
                                </span>
                              </div>
                            </div>
                            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap break-words">
                              {comment.text}
                            </p>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              )}
            </div>
          </>
        )}
      </div>

      {onLockPrediction && (
        <LockPredictionModal
          isOpen={isLockModalOpen}
          matches={[match]}
          liveFeed={liveFeed}
          nowMs={nowMs}
          initialMatch={match}
          initialHomeScore={parseScorePair(commentText)?.home ?? 2}
          initialAwayScore={parseScorePair(commentText)?.away ?? 1}
          initialRawText={commentText.trim()}
          onClose={() => setIsLockModalOpen(false)}
          onConfirmLock={async (params) => {
            const locked = await onLockPrediction({
              ...params,
              contextMatchId: match.id,
            });
            if (locked) setCommentText('');
          }}
        />
      )}

      {onCreateChallenge && (
        <ChallengeModal
          isOpen={Boolean(challengeOpponent)}
          opponent={challengeOpponent}
          challengerName={user.name}
          matches={[match]}
          liveFeed={liveFeed}
          nowMs={nowMs}
          initialMatch={match}
          onClose={() => setChallengeOpponent(null)}
          onSendChallenge={async (params) => {
            if (!challengeOpponent) return;
            await onCreateChallenge({
              opponent: challengeOpponent,
              ...params,
              recipientId: challengeOpponent.id,
              contextMatchId: match.id,
            });
          }}
        />
      )}
    </div>,
    document.body
  );
}
