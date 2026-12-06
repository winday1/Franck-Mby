import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Flame,
  Radio,
  PauseCircle,
  Users,
  Zap,
  Snowflake,
  Sparkles,
  Lock,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Match,
  SportType,
  TribuneReaction,
  TribuneReactionType,
  formatSportWithEmoji,
} from '../types';
import { LiveFeedMatch, computeMatchTimingState } from '../utils/liveMatchSync';
import { computeTribuneHeat, TribuneHeatMetrics } from '../utils/predictionsAndChallenges';
import { TeamLogo } from './TeamLogo';
import { LeagueLogo } from './LeagueLogo';
import { triggerHapticFeedback } from './Confetti';

export interface TribuneLiveMatchItem {
  id: string;
  sport: SportType;
  league: string;
  team1: string;
  team2: string;
  score: string;
  clock: string;
  isHalfTime: boolean;
  isActuallyLive: boolean;
  homeYellow: number;
  awayYellow: number;
  homeRed: number;
  awayRed: number;
  hasVar: boolean;
  varLabel?: string;
  latestSub?: string;
}

interface TribuneLiveViewProps {
  matches: Match[];
  liveFeed?: LiveFeedMatch[];
  reactions: TribuneReaction[];
  nowMs: number;
  selectedMatchId: string | null;
  onSelectMatchId: (id: string | null) => void;
  onSendReaction: (matchId: string, matchLabel: string, type: TribuneReactionType) => void;
}

interface FloatingBurst {
  id: string;
  emoji: string;
  label: string;
  userName: string;
  xOffset: number;
}

const REACTION_META: Record<
  TribuneReactionType,
  { emoji: string; label: string; badgeClass: string; btnClass: string }
> = {
  goal: {
    emoji: '🔥',
    label: 'BUT !',
    badgeClass: 'bg-orange-500/25 border-orange-400/60 text-orange-200',
    btnClass:
      'from-orange-500 via-red-500 to-rose-600 shadow-orange-500/35 border-orange-300/50',
  },
  referee: {
    emoji: '😤',
    label: 'ARBITRE !',
    badgeClass: 'bg-amber-500/25 border-amber-400/60 text-amber-200',
    btnClass:
      'from-amber-500 via-amber-600 to-orange-600 shadow-amber-500/35 border-amber-300/50',
  },
  player: {
    emoji: '💪',
    label: 'QUEL JOUEUR !',
    badgeClass: 'bg-sky-500/25 border-sky-400/60 text-sky-200',
    btnClass:
      'from-[#0284C7] via-[#0EA5E9] to-cyan-500 shadow-[#0EA5E9]/35 border-sky-300/50',
  },
};

function getHeatBarGradient(tone: TribuneHeatMetrics['moodTone']): string {
  switch (tone) {
    case 'fire':
      return 'from-amber-400 via-orange-500 to-red-600';
    case 'hot':
      return 'from-sky-400 via-amber-400 to-orange-500';
    case 'warm':
      return 'from-cyan-400 to-[#0EA5E9]';
    default:
      return 'from-slate-400 to-slate-500';
  }
}

export function TribuneLiveView({
  matches,
  liveFeed,
  reactions,
  nowMs,
  selectedMatchId,
  onSelectMatchId,
  onSendReaction,
}: TribuneLiveViewProps) {
  const [bursts, setBursts] = useState<FloatingBurst[]>([]);

  const { liveItems, upcomingFallbackItems } = useMemo(() => {
    const liveList: TribuneLiveMatchItem[] = [];
    const seenPairs = new Set<string>();

    const pairKey = (a: string, b: string) =>
      [a.trim().toLowerCase(), b.trim().toLowerCase()].sort().join('::');

    // 1. Live matches from local/Supabase matches
    for (const m of matches) {
      if (m.status !== 'pending') continue;
      const timing = computeMatchTimingState(m, nowMs, liveFeed);
      if (!timing.isLiveNow || timing.isFinished) continue;

      seenPairs.add(pairKey(m.team1, m.team2));
      liveList.push({
        id: m.id,
        sport: m.sport,
        league: m.league,
        team1: m.team1,
        team2: m.team2,
        score: timing.liveScore || (m.score && m.score !== 'À venir' ? m.score : '0 - 0'),
        clock: timing.displayClock || 'EN DIRECT',
        isHalfTime: timing.isHalfTime,
        isActuallyLive: true,
        homeYellow: timing.homeYellow,
        awayYellow: timing.awayYellow,
        homeRed: timing.homeRed,
        awayRed: timing.awayRed,
        hasVar: timing.hasVar,
        varLabel: timing.varLabel,
        latestSub: timing.latestSub,
      });
    }

    // 2. Additional live matches directly from external real-time feed
    if (liveFeed && liveFeed.length > 0) {
      for (const feed of liveFeed) {
        if (feed.state !== 'in') continue;
        const pk = pairKey(feed.homeTeam, feed.awayTeam);
        if (seenPairs.has(pk)) continue;
        seenPairs.add(pk);

        liveList.push({
          id: `live_${feed.sport}_${feed.id}`,
          sport: feed.sport,
          league: feed.league,
          team1: feed.homeTeam,
          team2: feed.awayTeam,
          score: feed.score || '0 - 0',
          clock: feed.isHalfTime ? 'Half-time' : feed.clock || 'EN DIRECT',
          isHalfTime: feed.isHalfTime,
          isActuallyLive: true,
          homeYellow: feed.yellowHome || 0,
          awayYellow: feed.yellowAway || 0,
          homeRed: feed.redHome || 0,
          awayRed: feed.redAway || 0,
          hasVar: Boolean(feed.hasVar),
          varLabel: feed.varLabel,
          latestSub: feed.latestSub,
        });
      }
    }

    // 3. Fallback upcoming matches if zero matches are live right now
    const upcoming: TribuneLiveMatchItem[] = [];
    if (liveList.length === 0) {
      for (const m of matches) {
        if (m.status !== 'pending') continue;
        const timing = computeMatchTimingState(m, nowMs, liveFeed);
        if (timing.isFinished) continue;
        upcoming.push({
          id: m.id,
          sport: m.sport,
          league: m.league,
          team1: m.team1,
          team2: m.team2,
          score: m.time,
          clock: `Coup d'envoi ${m.time}`,
          isHalfTime: false,
          isActuallyLive: false,
          homeYellow: 0,
          awayYellow: 0,
          homeRed: 0,
          awayRed: 0,
          hasVar: false,
        });
        if (upcoming.length >= 8) break;
      }
    }

    return { liveItems: liveList, upcomingFallbackItems: upcoming };
  }, [matches, liveFeed, nowMs]);

  const allSelectableItems = useMemo(
    () => (liveItems.length > 0 ? liveItems : upcomingFallbackItems),
    [liveItems, upcomingFallbackItems]
  );

  const activeItem = useMemo(
    () =>
      selectedMatchId
        ? allSelectableItems.find((i) => i.id === selectedMatchId) || null
        : null,
    [allSelectableItems, selectedMatchId]
  );

  const activeHeat = useMemo(
    () =>
      activeItem ? computeTribuneHeat(reactions, activeItem.id, nowMs) : null,
    [activeItem, reactions, nowMs]
  );

  const handleTapReaction = (type: TribuneReactionType) => {
    if (!activeItem || !activeItem.isActuallyLive) return;
    triggerHapticFeedback(30);
    const meta = REACTION_META[type];
    const matchLabel = `${activeItem.team1} vs ${activeItem.team2}`;

    const burstId = `burst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const xOffset = Math.round((Math.random() - 0.5) * 140);
    setBursts((prev) => [
      ...prev.slice(-16),
      {
        id: burstId,
        emoji: meta.emoji,
        label: meta.label,
        userName: 'Vous',
        xOffset,
      },
    ]);
    setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== burstId));
    }, 1500);

    onSendReaction(activeItem.id, matchLabel, type);
  };

  // TikTok-Live Full-Screen Tribune Arena Overlay
  const activeArenaOverlay =
    activeItem && activeHeat && typeof document !== 'undefined'
      ? createPortal(
          <div className="fixed inset-0 z-[75] bg-gradient-to-b from-[#090B10] via-[#0F172A] to-[#05070B] text-white flex flex-col overflow-hidden">
            {/* Top Bar + Quick Match Switcher Strip */}
            <div
              className="flex-shrink-0 border-b border-white/10 bg-black/50 backdrop-blur-md px-3 py-2.5 space-y-2.5"
              style={{ paddingTop: 'max(env(safe-area-inset-top, 0px), 10px)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectMatchId(null)}
                  className="min-h-[44px] px-3 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center space-x-1.5 transition-colors shrink-0"
                >
                  <ArrowLeft size={16} />
                  <span>Matchs Live</span>
                </button>

                <div className="flex items-center space-x-2 min-w-0">
                  <span className="inline-flex items-center space-x-1 text-[11px] font-black text-rose-400 whitespace-nowrap">
                    <Radio size={12} className="animate-pulse" />
                    <span>TRIBUNE LIVE</span>
                  </span>
                  <span className="text-zinc-500">·</span>
                  <span className="inline-flex items-center space-x-1 text-[11px] font-bold text-zinc-300 tabular-nums whitespace-nowrap">
                    <Users size={12} />
                    <span>{Math.max(1, activeHeat.activeSupporters)}</span>
                  </span>
                </div>
              </div>

              {/* Horizontal Switcher Cards if multiple live matches */}
              {allSelectableItems.length > 1 && (
                <div
                  data-no-tab-swipe="true"
                  className="flex items-center space-x-2 overflow-x-auto scrollbar-none pb-0.5"
                >
                  {allSelectableItems.map((item) => {
                    const isSelected = item.id === activeItem.id;
                    const itemHeat = computeTribuneHeat(reactions, item.id, nowMs);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectMatchId(item.id)}
                        className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold whitespace-nowrap flex items-center space-x-2 transition-all shrink-0 ${
                          isSelected
                            ? 'bg-[#0EA5E9] border-[#38BDF8] text-white shadow'
                            : 'bg-white/5 border-white/15 text-zinc-300 hover:bg-white/10'
                        }`}
                      >
                        <span className="truncate max-w-[130px]">
                          {item.team1} - {item.team2}
                        </span>
                        <span className="font-black tabular-nums">{item.score}</span>
                        <span className="text-[10px] opacity-85 tabular-nums">
                          {itemHeat.heatPercent}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Live Match Data Card */}
            <div className="flex-shrink-0 px-4 pt-3 pb-2 space-y-3">
              <div className="bg-white/[0.06] border border-white/10 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-300">
                  <div className="flex items-center space-x-1.5 min-w-0">
                    <LeagueLogo
                      leagueName={activeItem.league}
                      sport={activeItem.sport}
                      size="w-4 h-4"
                    />
                    <span className="font-semibold truncate">{activeItem.league}</span>
                  </div>
                  <div className="flex items-center space-x-2 shrink-0 tabular-nums">
                    {activeItem.hasVar && (
                      <span className="bg-sky-500/25 border border-sky-400/60 text-sky-200 font-black px-1.5 py-0.5 rounded text-[9px]">
                        VAR
                      </span>
                    )}
                    {activeItem.isHalfTime ? (
                      <span className="text-amber-300 font-bold inline-flex items-center space-x-1">
                        <PauseCircle size={11} />
                        <span>Half-time</span>
                      </span>
                    ) : (
                      <span className="text-[#38BDF8] font-black">{activeItem.clock}</span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 items-center gap-2">
                  <div className="flex flex-col items-center text-center space-y-1 min-w-0">
                    <TeamLogo teamName={activeItem.team1} size="w-11 h-11" />
                    <span className="text-xs font-bold text-white truncate w-full">
                      {activeItem.team1}
                    </span>
                  </div>

                  <div className="text-center space-y-0.5">
                    <div className="text-2xl sm:text-3xl font-black text-white tabular-nums tracking-tight">
                      {activeItem.score}
                    </div>
                    {(activeItem.homeYellow > 0 ||
                      activeItem.awayYellow > 0 ||
                      activeItem.homeRed > 0 ||
                      activeItem.awayRed > 0) && (
                      <div className="text-[10px] text-zinc-400 tabular-nums">
                        🟨 {activeItem.homeYellow + activeItem.awayYellow} · 🟥{' '}
                        {activeItem.homeRed + activeItem.awayRed}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-center text-center space-y-1 min-w-0">
                    <TeamLogo teamName={activeItem.team2} size="w-11 h-11" />
                    <span className="text-xs font-bold text-white truncate w-full">
                      {activeItem.team2}
                    </span>
                  </div>
                </div>
              </div>

              {/* Direct Live Stadium Ambiance Gauge */}
              <div className="bg-white/[0.06] border border-white/10 rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center space-x-1.5 font-black">
                    {activeHeat.moodTone === 'fire' ? (
                      <Flame size={15} className="text-orange-400 animate-bounce" />
                    ) : activeHeat.moodTone === 'hot' ? (
                      <Zap size={15} className="text-amber-400" />
                    ) : activeHeat.moodTone === 'warm' ? (
                      <Sparkles size={15} className="text-[#38BDF8]" />
                    ) : (
                      <Snowflake size={15} className="text-slate-400" />
                    )}
                    <span
                      className={
                        activeHeat.moodTone === 'fire'
                          ? 'text-orange-300'
                          : activeHeat.moodTone === 'hot'
                          ? 'text-amber-300'
                          : activeHeat.moodTone === 'warm'
                          ? 'text-[#38BDF8]'
                          : 'text-slate-300'
                      }
                    >
                      {activeHeat.moodLabel}
                    </span>
                  </div>

                  <div className="flex items-center space-x-2 text-[11px] tabular-nums font-bold text-zinc-300">
                    <span>🔥 {activeHeat.goalCount}</span>
                    <span>😤 {activeHeat.refereeCount}</span>
                    <span>💪 {activeHeat.playerCount}</span>
                    <span className="text-white font-black">{activeHeat.heatPercent}%</span>
                  </div>
                </div>

                <div className="h-3.5 w-full rounded-full bg-black/60 border border-white/10 overflow-hidden p-0.5">
                  <motion.div
                    initial={false}
                    animate={{ width: `${Math.max(4, activeHeat.heatPercent)}%` }}
                    transition={{ type: 'spring', stiffness: 220, damping: 24 }}
                    className={`h-full rounded-full bg-gradient-to-r ${getHeatBarGradient(
                      activeHeat.moodTone
                    )} shadow-lg`}
                  />
                </div>
              </div>
            </div>

            {/* TikTok-Live Floating Reactions Stream (NO normal text!) */}
            <div className="flex-1 min-h-0 relative overflow-hidden px-4 py-2 flex flex-col justify-end">
              {/* Rising local burst particles */}
              <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center z-20">
                <AnimatePresence>
                  {bursts.map((b) => (
                    <motion.div
                      key={b.id}
                      initial={{ opacity: 0, y: 10, scale: 0.7, x: b.xOffset }}
                      animate={{ opacity: [0, 1, 1, 0], y: -220, scale: [0.8, 1.25, 1] }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 1.4, ease: 'easeOut' }}
                      className="absolute bottom-0 flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-sm font-black shadow-xl"
                    >
                      <span className="text-lg">{b.emoji}</span>
                      <span>{b.label}</span>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>

              {/* Live Reaction Ticker Stream */}
              <div className="space-y-1.5 overflow-y-auto scrollbar-none max-h-full pr-1">
                {!activeItem.isActuallyLive ? (
                  <div className="h-full flex flex-col items-center justify-center py-8 text-center space-y-2.5 text-zinc-300 px-4">
                    <div className="w-12 h-12 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-[#38BDF8]">
                      <Lock size={22} />
                    </div>
                    <p className="text-xs font-black text-white">
                      Tribune Live fermée avant le coup d&apos;envoi
                    </p>
                    <p className="text-[11px] text-zinc-400 max-w-xs leading-relaxed">
                      Personne ne peut réagir ni écrire avant le début du match. Elle s&apos;ouvrira automatiquement au coup d&apos;envoi ({activeItem.clock}).
                    </p>
                  </div>
                ) : activeHeat.recentReactions.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center py-8 text-center space-y-2 text-zinc-400">
                    <Flame size={28} className="text-zinc-600" />
                    <p className="text-xs font-bold text-zinc-300">
                      Le stade WeScore attend votre réaction !
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Appuyez sur un des 3 boutons ci-dessous pour faire monter l&apos;ambiance
                    </p>
                  </div>
                ) : (
                  activeHeat.recentReactions
                    .slice()
                    .reverse()
                    .map((r) => {
                      const meta = REACTION_META[r.type];
                      return (
                        <motion.div
                          key={r.id}
                          initial={{ opacity: 0, x: -16 }}
                          animate={{ opacity: 1, x: 0 }}
                          className="flex items-center space-x-2"
                        >
                          <div
                            className={`inline-flex items-center space-x-2 px-3 py-1.5 rounded-full border backdrop-blur-sm text-xs font-bold ${meta.badgeClass}`}
                          >
                            <span className="text-white font-black">{r.userName}</span>
                            <span className="text-sm">{meta.emoji}</span>
                            <span className="font-black tracking-wide">{meta.label}</span>
                          </div>
                        </motion.div>
                      );
                    })
                )}
              </div>
            </div>

            {/* Strictly ONLY 3 Reaction Buttons at the Bottom (Locked before kickoff!) */}
            <div
              className="flex-shrink-0 border-t border-white/10 bg-black/75 backdrop-blur-xl px-3 pt-3 pb-3"
              style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 14px)' }}
            >
              {!activeItem.isActuallyLive ? (
                <div className="max-w-xl mx-auto min-h-[64px] rounded-2xl bg-white/5 border border-white/15 flex items-center justify-center space-x-2 px-4 text-center">
                  <Lock size={16} className="text-[#38BDF8] shrink-0" />
                  <span className="text-xs font-bold text-zinc-300">
                    Réactions verrouillées · Ouverture au coup d&apos;envoi
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2.5 max-w-xl mx-auto">
                  {(['goal', 'referee', 'player'] as TribuneReactionType[]).map((type) => {
                    const meta = REACTION_META[type];
                    return (
                      <motion.button
                        key={type}
                        type="button"
                        whileTap={{ scale: 0.91 }}
                        onClick={() => handleTapReaction(type)}
                        className={`min-h-[68px] rounded-2xl bg-gradient-to-b ${meta.btnClass} border shadow-lg flex flex-col items-center justify-center space-y-1 px-2 py-2 text-white active:brightness-110 transition-all select-none`}
                      >
                        <span className="text-2xl leading-none">{meta.emoji}</span>
                        <span className="text-[11px] font-black tracking-wide whitespace-nowrap">
                          {meta.label}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center space-x-2">
          <Radio size={15} className="text-rose-500 animate-pulse" />
          <h3 className="text-xs font-black text-black uppercase tracking-wider">
            {liveItems.length > 0
              ? `Matchs en direct (${liveItems.length})`
              : 'Tribune Live · Prochains matchs'}
          </h3>
        </div>
        <span className="text-[11px] text-slate-500 font-medium">
          Choisis ton stade
        </span>
      </div>

      {allSelectableItems.length === 0 ? (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <Flame size={28} className="mx-auto text-slate-300" />
          <p className="text-xs font-bold text-slate-700">
            Aucun match live ou à suivre disponible pour le moment
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {allSelectableItems.map((item) => {
            const heat = computeTribuneHeat(reactions, item.id, nowMs);
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => onSelectMatchId(item.id)}
                className="w-full text-left bg-white border border-slate-200 hover:border-[#0EA5E9] rounded-2xl p-3.5 shadow-sm transition-all space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <div className="flex items-center space-x-1.5 min-w-0">
                    <LeagueLogo
                      leagueName={item.league}
                      sport={item.sport}
                      size="w-4 h-4"
                    />
                    <span className="font-bold text-slate-700 truncate">
                      {formatSportWithEmoji(item.sport)} · {item.league}
                    </span>
                  </div>
                  {item.isActuallyLive ? (
                    <span className="text-rose-600 font-black inline-flex items-center space-x-1 whitespace-nowrap shrink-0 tabular-nums">
                      <Radio size={10} className="animate-pulse" />
                      <span>{item.clock}</span>
                    </span>
                  ) : (
                    <span className="text-[#0284C7] font-bold whitespace-nowrap shrink-0">
                      {item.clock}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-2 w-[38%] min-w-0">
                    <TeamLogo teamName={item.team1} size="w-7 h-7" />
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {item.team1}
                    </span>
                  </div>

                  <div className="px-2.5 py-1 rounded-xl bg-slate-900 text-white text-xs font-black tabular-nums shrink-0">
                    {item.score}
                  </div>

                  <div className="flex items-center justify-end space-x-2 w-[38%] min-w-0">
                    <span className="text-xs font-bold text-slate-900 truncate text-right">
                      {item.team2}
                    </span>
                    <TeamLogo teamName={item.team2} size="w-7 h-7" />
                  </div>
                </div>

                {/* Live Stadium Ambiance Summary on Card */}
                <div className="pt-1.5 border-t border-slate-100 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span
                      className={`font-bold ${
                        heat.moodTone === 'fire'
                          ? 'text-orange-600'
                          : heat.moodTone === 'hot'
                          ? 'text-amber-600'
                          : heat.moodTone === 'warm'
                          ? 'text-[#0284C7]'
                          : 'text-slate-500'
                      }`}
                    >
                      {heat.moodLabel} ({heat.heatPercent}%)
                    </span>
                    <span className="text-slate-500 tabular-nums font-semibold">
                      🔥 {heat.goalCount} · 😤 {heat.refereeCount} · 💪 {heat.playerCount}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      style={{ width: `${Math.max(4, heat.heatPercent)}%` }}
                      className={`h-full rounded-full bg-gradient-to-r ${getHeatBarGradient(
                        heat.moodTone
                      )} transition-all duration-300`}
                    />
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      )}

      {activeArenaOverlay}
    </div>
  );
}
