import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Award,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Flame,
  Lock,
  MessageCircle,
  Send,
  Share2,
  Shield,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  LineupPlayer,
  Match,
  PlayerBioInfo,
  PlayerRatingVote,
  PlayerVotePhase,
  RegisteredUserRecord,
  UserProfile,
  VerifiedPlayerReply,
} from '../types';
import {
  buildDeterministicPlayerVoteId,
  buildVerifiedReplyId,
  computePlayerAggregatedStats,
  normalizeEntityKey,
} from '../utils/ratingsAndCards';
import { LiveFeedMatch, computeMatchTimingState } from '../utils/liveMatchSync';
import { isDemoAccount } from '../utils/demo';
import { SuperWeScoreShareModal } from './SuperWeScoreShareModal';
import { InstagramRingAvatar, TikTokVerifiedBadge } from './VerifiedBadge';
import { useToast } from './ToastProvider';
import { EntityProfileSkeleton, usePageSkeleton } from './Skeletons';

export interface PlayerTargetDescriptor {
  id?: string;
  name: string;
  clubName: string;
  league?: string;
  sport?: string;
  position?: string;
  jersey?: string;
  photoUrl?: string;
  fallbackRating?: number;
  lineupPlayer?: LineupPlayer;
  match?: Match;
}

interface PlayerProfileModalProps {
  player: PlayerTargetDescriptor | null;
  currentUser: UserProfile;
  currentUserId: string;
  registeredUsers: RegisteredUserRecord[];
  allPlayerVotes: PlayerRatingVote[];
  allPlayerReplies: VerifiedPlayerReply[];
  liveFeed?: LiveFeedMatch[];
  nowMs: number;
  onSubmitVote: (vote: PlayerRatingVote) => Promise<boolean>;
  onSubmitVerifiedReply: (reply: VerifiedPlayerReply) => Promise<boolean>;
  onOpenClub: (clubName: string, league?: string, sport?: string) => void;
  isFollowingPlayer?: boolean;
  onToggleFollowPlayer?: (playerName: string) => void;
  onDemoLockedClick?: () => void;
  onClose: () => void;
}

export function PlayerProfileModal({
  player,
  currentUser,
  currentUserId,
  registeredUsers,
  allPlayerVotes,
  allPlayerReplies,
  liveFeed,
  nowMs,
  onSubmitVote,
  onSubmitVerifiedReply,
  onOpenClub,
  isFollowingPlayer = false,
  onToggleFollowPlayer,
  onDemoLockedClick,
  onClose,
}: PlayerProfileModalProps) {
  const [bio, setBio] = useState<PlayerBioInfo | null>(null);
  const [isFetchingBio, setIsFetchingBio] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);

  // Voting form states
  const [preScore, setPreScore] = useState<number>(8);
  const [preComment, setPreComment] = useState('');
  const [techScore, setTechScore] = useState<number>(8);
  const [mentalScore, setMentalScore] = useState<number>(8);
  const [impactScore, setImpactScore] = useState<number>(8);
  const [verdictComment, setVerdictComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Verified player single reply UI
  const [replyingToVoteId, setReplyingToVoteId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');

  const { showToast } = useToast();
  const isDemo = isDemoAccount(currentUser);

  useEffect(() => {
    if (!player) {
      setBio(null);
      setIsFetchingBio(false);
      return;
    }
    setBio(null);
    setIsFetchingBio(true);
    const controller = new AbortController();
    const params = new URLSearchParams({
      name: player.name,
      club: player.clubName || '',
      sport: player.sport || 'Football',
    });
    fetch(`/api/player/profile?${params.toString()}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: PlayerBioInfo | null) => {
        if (json && json.ok) setBio(json);
      })
      .catch(() => {
        // Silent fallback to lineup fields
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsFetchingBio(false);
        }
      });
    return () => controller.abort();
  }, [player]);

  const showPlayerSkeleton = usePageSkeleton(
    isFetchingBio && !bio,
    Boolean(player),
    220,
    player?.name
  );

  const stats = useMemo(
    () =>
      player
        ? computePlayerAggregatedStats(
            player.name,
            allPlayerVotes,
            player.fallbackRating ?? player.lineupPlayer?.rating ?? 7.2
          )
        : null,
    [player, allPlayerVotes]
  );

  if (!player || !stats || typeof document === 'undefined') return null;

  const activeMatch = player.match;
  const activeMatchId = activeMatch?.id || `general_${normalizeEntityKey(player.clubName)}`;
  const activeMatchLabel = activeMatch
    ? `${activeMatch.team1} vs ${activeMatch.team2}`
    : `${player.clubName} · Saison`;
  const activeMatchDate = activeMatch?.date || new Date(nowMs).toISOString().slice(0, 10);

  const timing = activeMatch
    ? computeMatchTimingState(activeMatch, nowMs, liveFeed)
    : null;
  const isEnded = activeMatch
    ? activeMatch.status === 'won' ||
      activeMatch.status === 'lost' ||
      Boolean(timing?.isFinished)
    : true;
  const isLiveNow = Boolean(activeMatch && timing?.isLiveNow && !isEnded);
  const isPreMatch = Boolean(activeMatch && !isLiveNow && !isEnded);

  const pKey = normalizeEntityKey(player.name);

  // Check if this player has a "Vérifié par WeScore" account
  const verifiedAccount = registeredUsers.find(
    (u) =>
      u.isVerifiedPlayer &&
      (!u.verifiedPlayerName ||
        normalizeEntityKey(u.verifiedPlayerName) === pKey ||
        normalizeEntityKey(u.name) === pKey)
  );
  const isCurrentUserVerifiedForThisPlayer = Boolean(
    currentUser.isVerifiedPlayer &&
      (!currentUser.verifiedPlayerName ||
        normalizeEntityKey(currentUser.verifiedPlayerName) === pKey ||
        normalizeEntityKey(currentUser.name) === pKey)
  );
  const showVerifiedBadge = Boolean(verifiedAccount || isCurrentUserVerifiedForThisPlayer);

  // Determine user's existing votes for active match
  const preVoteId = buildDeterministicPlayerVoteId('pre', activeMatchId, player.name, currentUserId);
  const liveVoteId = buildDeterministicPlayerVoteId('live60', activeMatchId, player.name, currentUserId);
  const verdictVoteId = buildDeterministicPlayerVoteId('verdict', activeMatchId, player.name, currentUserId);

  const existingPreVote = stats.votes.find((v) => v.id === preVoteId);
  const existingLiveVote = stats.votes.find((v) => v.id === liveVoteId);
  const existingVerdictVote = stats.votes.find((v) => v.id === verdictVoteId);

  // Verified player single reply per match
  const expectedReplyId = buildVerifiedReplyId(activeMatchId, player.name);
  const existingMatchReply = allPlayerReplies.find(
    (r) =>
      r.id === expectedReplyId ||
      (r.matchId === activeMatchId && r.playerKey === pKey)
  );
  const replyByVoteId = new Map(allPlayerReplies.map((r) => [r.targetVoteId, r]));

  const displayPhoto = player.photoUrl || player.lineupPlayer?.photoUrl || bio?.photoUrl;
  const displayClub = player.clubName || bio?.clubName || 'Club';
  const displayPosition = player.position || player.lineupPlayer?.position || bio?.position || 'Joueur';
  const displayJersey = player.jersey || player.lineupPlayer?.jersey || bio?.jersey || '—';
  const displayAge = bio?.age ? `${bio.age} ans` : '—';

  const handleCastVote = async (phase: PlayerVotePhase, overrideStars?: number) => {
    if (isDemo) {
      onDemoLockedClick?.();
      return;
    }
    if (phase === 'verdict' && existingVerdictVote) {
      showToast({
        title: 'Vote déjà enregistré',
        message: 'Vous ne pouvez voter qu’UNE seule fois par match pour le verdict.',
        type: 'warning',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const now = Date.now();
      let overall = 7.5;
      let commentText = '';

      if (phase === 'pre') {
        overall = preScore;
        commentText =
          preComment.trim() || "Je pense qu'il va faire un gros match.";
      } else if (phase === 'live60') {
        const stars = overrideStars ?? 4;
        overall = Math.min(10, Math.max(2, stars * 2));
      } else {
        overall = Number(((techScore + mentalScore + impactScore) / 3).toFixed(1));
        commentText = verdictComment.trim();
      }

      const vote: PlayerRatingVote = {
        id: buildDeterministicPlayerVoteId(phase, activeMatchId, player.name, currentUserId),
        matchId: activeMatchId,
        matchLabel: activeMatchLabel,
        matchDate: activeMatchDate,
        playerKey: pKey,
        playerName: player.name,
        clubName: displayClub,
        position: displayPosition,
        jersey: displayJersey,
        photoUrl: displayPhoto,
        phase,
        userId: currentUserId,
        userName: currentUser.name || 'Supporter',
        userAvatar: currentUser.avatar,
        overallScore: overall,
        techniqueScore: phase === 'verdict' ? techScore : undefined,
        mentalScore: phase === 'verdict' ? mentalScore : undefined,
        impactScore: phase === 'verdict' ? impactScore : undefined,
        liveStars: phase === 'live60' ? overrideStars : undefined,
        comment: commentText || undefined,
        createdAt: new Date(now).toLocaleString('fr-FR', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        }),
        createdAtMs: now,
      };

      const ok = await onSubmitVote(vote);
      if (ok) {
        if (phase === 'pre') setPreComment('');
        if (phase === 'verdict') setVerdictComment('');
        showToast({
          title:
            phase === 'pre'
              ? 'Attente publiée !'
              : phase === 'live60'
              ? `Note en direct enregistrée (${overrideStars}★)`
              : `Verdict enregistré : ${overall.toFixed(1)}/10`,
          type: 'success',
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePostVerifiedReply = async (targetVote: PlayerRatingVote) => {
    if (!isCurrentUserVerifiedForThisPlayer || existingMatchReply) return;
    const clean = replyDraft.trim().slice(0, 280);
    if (!clean) return;
    const now = Date.now();
    const reply: VerifiedPlayerReply = {
      id: buildVerifiedReplyId(targetVote.matchId, player.name),
      matchId: targetVote.matchId,
      playerKey: pKey,
      playerName: player.name,
      playerUserId: currentUserId,
      targetVoteId: targetVote.id,
      targetFanName: targetVote.userName,
      replyText: clean,
      createdAt: new Date(now).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      createdAtMs: now,
    };
    const ok = await onSubmitVerifiedReply(reply);
    if (ok) {
      setReplyingToVoteId(null);
      setReplyDraft('');
      showToast({
        title: 'Réponse officielle publiée !',
        message: `Vous avez répondu à ${targetVote.userName} pour ce match.`,
        type: 'success',
      });
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[82] bg-[#070B14] text-white flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Page joueur ${player.name}`}
    >
      {/* Top Bar */}
      <header className="flex-shrink-0 border-b border-white/10 bg-[#0B1220]/95 backdrop-blur-md px-4 h-14 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] pr-2 inline-flex items-center space-x-1.5 text-sm font-bold text-slate-200 hover:text-white"
        >
          <ArrowLeft size={18} />
          <span>Retour</span>
        </button>

        <span className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center space-x-1.5">
          <Award size={14} />
          <span>Carte Joueur WeScore</span>
        </span>

        <button
          type="button"
          onClick={() => setIsShareOpen(true)}
          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-[11px] font-black inline-flex items-center space-x-1.5 shadow"
        >
          <Share2 size={13} />
          <span>Story</span>
        </button>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto overscroll-y-contain">
        <div className="max-w-2xl mx-auto px-4 py-5 pb-16 space-y-5">
          {showPlayerSkeleton ? (
            <EntityProfileSkeleton theme="dark" />
          ) : (
            <>
          {/* 1. LA PAGE JOUEUR - FIFA-Style Real Fan Card */}
          <section className="relative rounded-3xl overflow-hidden border border-amber-400/40 bg-gradient-to-br from-[#0F2442] via-[#13294B] to-[#0A1324] p-5 shadow-2xl space-y-5">
            <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-sky-400/15 blur-3xl pointer-events-none" />
            <div className="absolute -bottom-16 -left-16 w-48 h-48 rounded-full bg-amber-400/15 blur-3xl pointer-events-none" />

            {/* En haut : Photo ronde (cercle violet Instagram), Nom + Badge bleu TikTok, Club, Poste, Âge, Numéro */}
            <div className="relative z-10 flex items-center gap-4">
              <InstagramRingAvatar
                src={displayPhoto}
                alt={player.name}
                sizeClass="w-20 h-20 sm:w-24 sm:h-24"
                ringClass="p-[3px]"
                badgeSize={20}
                verified
              />

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="text-xl sm:text-2xl font-black text-white leading-tight truncate">
                    {player.name}
                  </h2>
                  <TikTokVerifiedBadge size={19} />
                  {showVerifiedBadge && (
                    <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-sky-500/25 border border-sky-400/70 text-sky-200 text-[10px] font-black">
                      <BadgeCheck size={12} className="text-sky-300" />
                      <span>Vérifié par WeScore</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => onOpenClub(displayClub, activeMatch?.league, player.sport)}
                    className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 font-bold text-sky-300 transition-colors"
                  >
                    <Shield size={12} />
                    <span>{displayClub}</span>
                  </button>
                  <span className="px-2 py-1 rounded-lg bg-amber-400/15 border border-amber-400/40 text-amber-300 font-black tabular-nums">
                    #{displayJersey}
                  </span>
                  <span className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-200 font-semibold">
                    {displayPosition}
                  </span>
                  <span className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-300 font-semibold tabular-nums">
                    {displayAge}
                  </span>
                  {onToggleFollowPlayer && (
                    <button
                      type="button"
                      onClick={() => onToggleFollowPlayer(player.name)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-black transition-colors ${
                        isFollowingPlayer
                          ? 'bg-purple-500/30 border border-purple-400/60 text-purple-200'
                          : 'bg-[#0EA5E9] text-white'
                      }`}
                    >
                      {isFollowingPlayer ? '✓ Suivi' : '+ Suivre'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Au milieu : LA NOTE WESCORE + Noté par X fans + Evolution */}
            <div className="relative z-10 rounded-2xl bg-black/35 border border-white/15 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="text-center sm:text-left">
                <p className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                  LA NOTE WESCORE
                </p>
                <div className="flex items-baseline justify-center sm:justify-start space-x-1.5 mt-0.5">
                  <span className="text-4xl sm:text-5xl font-black text-white tabular-nums tracking-tight">
                    {stats.displayNote.toFixed(1)}
                  </span>
                  <span className="text-lg font-extrabold text-slate-400">/ 10</span>
                </div>
                <p className="text-xs text-slate-300 font-semibold mt-1 tabular-nums">
                  {stats.totalFans > 0
                    ? `Noté par ${stats.totalFans.toLocaleString('fr-FR')} fan${stats.totalFans > 1 ? 's' : ''}`
                    : 'Base match · Soyez le premier fan à noter'}
                </p>
              </div>

              {/* Évolution vs dernier match */}
              <div className="flex flex-col items-center sm:items-end space-y-1.5">
                {stats.evolutionDelta !== null ? (
                  <div
                    className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl border text-xs font-black tabular-nums ${
                      stats.evolutionDelta >= 0
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                        : 'bg-rose-500/20 border-rose-400/50 text-rose-300'
                    }`}
                  >
                    {stats.evolutionDelta >= 0 ? (
                      <TrendingUp size={15} />
                    ) : (
                      <TrendingDown size={15} />
                    )}
                    <span>
                      {stats.evolutionDelta >= 0 ? '🔺 +' : '🔻 '}
                      {stats.evolutionDelta.toFixed(1)} depuis le dernier match
                    </span>
                  </div>
                ) : (
                  <div className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-[11px] font-bold text-sky-200">
                    <Sparkles size={13} className="text-amber-300" />
                    <span>Évolution calculée dès 2 matchs notés</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setIsShareOpen(true)}
                  className="text-[11px] font-black text-amber-300 hover:text-amber-200 underline underline-offset-2 inline-flex items-center space-x-1"
                >
                  <Share2 size={12} />
                  <span>Générer ma carte Super WeScore</span>
                </button>
              </div>
            </div>

            {/* En bas : 3 barres de points (Technique, Mental / Combativité, Impact dans le match) */}
            <div className="relative z-10 space-y-2.5 pt-1">
              {[
                { label: 'Technique', val: stats.techniqueAvg, barClass: 'from-sky-400 to-cyan-300' },
                { label: 'Mental / Combativité', val: stats.mentalAvg, barClass: 'from-amber-400 to-orange-400' },
                { label: 'Impact dans le match', val: stats.impactAvg, barClass: 'from-emerald-400 to-teal-300' },
              ].map((axis) => (
                <div key={axis.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-200">{axis.label}</span>
                    <span className="font-black text-white tabular-nums">
                      {axis.val.toFixed(1)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, Math.max(8, axis.val * 10))}%` }}
                      className={`h-full rounded-full bg-gradient-to-r ${axis.barClass} transition-all duration-300`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 2. COMMENT LES GENS NOTENT ? (3 Moments) */}
          <section className="rounded-2xl bg-[#111827] border border-white/10 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-white flex items-center space-x-2">
                <Star size={16} className="text-amber-400 fill-amber-400" />
                <span>Noter {player.name}</span>
              </h3>
              <span className="text-[11px] font-bold text-sky-300 truncate max-w-[180px]">
                {activeMatchLabel}
              </span>
            </div>

            {/* MOMENT 1: AVANT LE MATCH - "Ton attente" */}
            {(isPreMatch || !activeMatch) && (
              <div className="rounded-xl bg-sky-950/35 border border-sky-400/30 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-black text-sky-300 flex items-center space-x-1.5">
                      <Clock size={13} />
                      <span>AVANT LE MATCH · &ldquo;Ton attente&rdquo;</span>
                    </p>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Je pense qu&apos;il va faire un gros match — Note d&apos;attente de 1 à 10
                    </p>
                  </div>
                  {stats.preExpectationAvg !== null && (
                    <span className="px-2 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 text-xs font-black text-sky-200 tabular-nums shrink-0">
                      Moy. {stats.preExpectationAvg.toFixed(1)}/10
                    </span>
                  )}
                </div>

                {existingPreVote ? (
                  <div className="rounded-xl bg-black/30 border border-sky-400/30 p-2.5 text-xs text-sky-200 font-bold flex items-center space-x-2">
                    <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
                    <span>
                      Votre attente : {existingPreVote.overallScore}/10
                      {existingPreVote.comment ? ` — "${existingPreVote.comment}"` : ''}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300 font-semibold">Note d&apos;attente :</span>
                      <span className="text-base font-black text-sky-300 tabular-nums">
                        {preScore} / 10
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      step={0.5}
                      value={preScore}
                      onChange={(e) => setPreScore(Number(e.target.value))}
                      className="w-full accent-[#38BDF8]"
                    />
                    <input
                      type="text"
                      maxLength={140}
                      value={preComment}
                      onChange={(e) => setPreComment(e.target.value)}
                      placeholder="Ex: Aujourd'hui il doit marquer."
                      className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#38BDF8]"
                    />
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => void handleCastVote('pre')}
                      className="w-full min-h-[42px] rounded-xl bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white text-xs font-black"
                    >
                      Valider mon attente ({preScore}/10)
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* MOMENT 2: PENDANT LE MATCH - "En direct" (quick stars) */}
            {isLiveNow && (
              <div className="rounded-xl bg-orange-950/35 border border-orange-400/40 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-black text-orange-300 flex items-center space-x-1.5">
                    <Flame size={14} className="animate-pulse" />
                    <span>EN DIRECT · Note {player.name} en 2 sec !</span>
                  </p>
                  <span className="text-[10px] font-bold text-orange-200 tabular-nums">
                    {timing?.displayClock}
                  </span>
                </div>

                {existingLiveVote ? (
                  <p className="text-xs font-bold text-emerald-300 flex items-center space-x-1.5">
                    <CheckCircle2 size={14} />
                    <span>
                      Note en direct enregistrée : {existingLiveVote.liveStars || 4} ★ (
                      {existingLiveVote.overallScore}/10)
                    </span>
                  </p>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    {[1, 2, 3, 4, 5].map((starCount) => (
                      <button
                        key={starCount}
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => void handleCastVote('live60', starCount)}
                        className="flex-1 min-h-[44px] rounded-xl bg-white/10 hover:bg-amber-400/25 border border-white/15 hover:border-amber-400 flex flex-col items-center justify-center transition-all"
                      >
                        <Star size={16} className="text-amber-400 fill-amber-400" />
                        <span className="text-[10px] font-black text-white tabular-nums mt-0.5">
                          {starCount * 2}/10
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* MOMENT 3: APRÈS LE MATCH - "Le verdict" (strictly 1 vote per match!) */}
            {isEnded ? (
              <div className="rounded-xl bg-emerald-950/30 border border-emerald-400/35 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-black text-emerald-300 flex items-center space-x-1.5">
                    <Lock size={13} />
                    <span>APRÈS LE MATCH · &ldquo;Le verdict&rdquo; (1 vote unique)</span>
                  </p>
                </div>

                {existingVerdictVote ? (
                  <div className="rounded-xl bg-black/35 border border-emerald-400/40 p-3 space-y-1">
                    <p className="text-xs font-black text-emerald-300 flex items-center space-x-1.5">
                      <CheckCircle2 size={15} />
                      <span>
                        Verdict officiel enregistré : {existingVerdictVote.overallScore.toFixed(1)} / 10
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-300 tabular-nums">
                      Technique {existingVerdictVote.techniqueScore}/10 · Mental{' '}
                      {existingVerdictVote.mentalScore}/10 · Impact{' '}
                      {existingVerdictVote.impactScore}/10
                    </p>
                    {existingVerdictVote.comment && (
                      <p className="text-xs text-white italic pt-1">
                        &ldquo;{existingVerdictVote.comment}&rdquo;
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {[
                      { label: 'Technique', val: techScore, set: setTechScore },
                      { label: 'Mental / Combativité', val: mentalScore, set: setMentalScore },
                      { label: 'Impact dans le match', val: impactScore, set: setImpactScore },
                    ].map((s) => (
                      <div key={s.label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-200 font-semibold">{s.label}</span>
                          <span className="font-black text-emerald-300 tabular-nums">
                            {s.val.toFixed(1)} / 10
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={10}
                          step={0.5}
                          value={s.val}
                          onChange={(e) => s.set(Number(e.target.value))}
                          className="w-full accent-emerald-400"
                        />
                      </div>
                    ))}

                    <textarea
                      rows={2}
                      maxLength={220}
                      value={verdictComment}
                      onChange={(e) => setVerdictComment(e.target.value)}
                      placeholder="Votre verdict sur sa performance (1 seul vote possible par match)..."
                      className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400 resize-none"
                    />

                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => void handleCastVote('verdict')}
                      className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 text-xs font-black shadow-lg"
                    >
                      Valider le Verdict ({((techScore + mentalScore + impactScore) / 3).toFixed(1)}/10)
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 text-[11px] text-slate-400 flex items-center space-x-2">
                <Lock size={13} className="shrink-0 text-slate-500" />
                <span>
                  &ldquo;Le verdict&rdquo; officiel (1 vote unique par fan) s&apos;ouvrira à la fin du match.
                </span>
              </div>
            )}
          </section>

          {/* 3. Avis des fans + Réponse unique "Vérifié par WeScore" */}
          <section className="rounded-2xl bg-[#111827] border border-white/10 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-white flex items-center space-x-2">
                <MessageCircle size={15} className="text-[#38BDF8]" />
                <span>Avis &amp; Notes des Fans ({stats.votes.length})</span>
              </h3>
              {isCurrentUserVerifiedForThisPlayer && (
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/50 text-sky-200">
                  {existingMatchReply
                    ? '1/1 réponse utilisée pour ce match'
                    : 'Vous pouvez répondre à 1 fan'}
                </span>
              )}
            </div>

            {stats.votes.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                Aucune note de fan enregistrée pour ce joueur pour le moment.
              </p>
            ) : (
              <div className="space-y-3">
                {stats.votes.map((vote) => {
                  const officialReply = replyByVoteId.get(vote.id);
                  const canReplyHere =
                    isCurrentUserVerifiedForThisPlayer &&
                    !existingMatchReply &&
                    Boolean(vote.comment);

                  return (
                    <div
                      key={vote.id}
                      className="rounded-xl bg-white/[0.04] border border-white/10 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center space-x-2 min-w-0">
                          <span className="font-bold text-white truncate">{vote.userName}</span>
                          <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-bold uppercase text-slate-300">
                            {vote.phase === 'pre'
                              ? 'Attente'
                              : vote.phase === 'live60'
                              ? 'En direct'
                              : 'Verdict'}
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded-lg bg-amber-400/20 border border-amber-400/40 text-amber-300 font-black tabular-nums shrink-0">
                          {vote.overallScore.toFixed(1)}/10
                        </span>
                      </div>

                      {vote.comment && (
                        <p className="text-xs text-slate-200 leading-relaxed">
                          {vote.comment}
                        </p>
                      )}

                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                        <span>{vote.matchLabel} · {vote.createdAt}</span>
                        {canReplyHere && (
                          <button
                            type="button"
                            onClick={() => {
                              setReplyingToVoteId(
                                replyingToVoteId === vote.id ? null : vote.id
                              );
                              setReplyDraft('');
                            }}
                            className="text-sky-300 hover:text-sky-200 font-black inline-flex items-center space-x-1"
                          >
                            <BadgeCheck size={12} />
                            <span>Répondre (1 fois/match)</span>
                          </button>
                        )}
                      </div>

                      {/* Reply Input for Verified Player */}
                      {replyingToVoteId === vote.id && (
                        <div className="pt-2 border-t border-white/10 flex gap-2">
                          <input
                            type="text"
                            maxLength={280}
                            value={replyDraft}
                            onChange={(e) => setReplyDraft(e.target.value)}
                            placeholder={`Répondre officiellement à ${vote.userName}...`}
                            className="flex-1 bg-slate-900 border border-sky-400/50 rounded-xl px-3 py-1.5 text-xs text-white outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handlePostVerifiedReply(vote)}
                            className="px-3 py-1.5 rounded-xl bg-sky-500 text-white text-xs font-black inline-flex items-center space-x-1"
                          >
                            <Send size={12} />
                            <span>Envoyer</span>
                          </button>
                        </div>
                      )}

                      {/* Official Verified Player Reply Box */}
                      {officialReply && (
                        <div className="mt-2 rounded-xl bg-gradient-to-r from-sky-500/20 to-amber-500/15 border border-sky-400/60 p-2.5 space-y-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-black text-sky-300 inline-flex items-center space-x-1">
                              <BadgeCheck size={12} />
                              <span>{officialReply.playerName} · Vérifié par WeScore</span>
                            </span>
                            <span className="text-slate-400 tabular-nums">
                              {officialReply.createdAt}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-white">
                            {officialReply.replyText}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
            </>
          )}
        </div>
      </div>

      <SuperWeScoreShareModal
        isOpen={isShareOpen}
        playerName={player.name}
        clubName={displayClub}
        position={displayPosition}
        jersey={displayJersey}
        note={stats.displayNote}
        totalFans={stats.totalFans}
        evolutionDelta={stats.evolutionDelta}
        techniqueAvg={stats.techniqueAvg}
        mentalAvg={stats.mentalAvg}
        impactAvg={stats.impactAvg}
        photoUrl={displayPhoto}
        isVerifiedPlayer={showVerifiedBadge}
        onClose={() => setIsShareOpen(false)}
      />
    </div>,
    document.body
  );
}
