import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Bell,
  BellRing,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Shield,
  Star,
  Trophy,
  Users,
} from 'lucide-react';
import {
  ClubProfileInfo,
  ClubRatingVote,
  ClubSubscription,
  UserProfile,
} from '../types';
import {
  buildClubSubscriptionId,
  buildDeterministicClubVoteId,
  computeClubAggregatedStats,
  normalizeEntityKey,
} from '../utils/ratingsAndCards';
import { InstagramRingAvatar, TikTokVerifiedBadge } from './VerifiedBadge';
import { isDemoAccount } from '../utils/demo';
import { useToast } from './ToastProvider';
import { EntityProfileSkeleton, usePageSkeleton } from './Skeletons';

export interface ClubTargetDescriptor {
  name: string;
  league?: string;
  sport?: string;
  matchId?: string;
}

interface ClubProfileModalProps {
  club: ClubTargetDescriptor | null;
  currentUser: UserProfile;
  currentUserId: string;
  allClubVotes: ClubRatingVote[];
  allClubSubscriptions: ClubSubscription[];
  onSubmitClubVote: (vote: ClubRatingVote) => Promise<boolean>;
  onToggleClubSubscription: (sub: ClubSubscription, subscribe: boolean) => Promise<boolean>;
  onDemoLockedClick?: () => void;
  onClose: () => void;
}

export function ClubProfileModal({
  club,
  currentUser,
  currentUserId,
  allClubVotes,
  allClubSubscriptions,
  onSubmitClubVote,
  onToggleClubSubscription,
  onDemoLockedClick,
  onClose,
}: ClubProfileModalProps) {
  const [info, setInfo] = useState<ClubProfileInfo | null>(null);
  const [isFetchingInfo, setIsFetchingInfo] = useState(false);
  const [ambiance, setAmbiance] = useState(8);
  const [attack, setAttack] = useState(8);
  const [defense, setDefense] = useState(7.5);
  const [coach, setCoach] = useState(7.5);
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { showToast } = useToast();
  const isDemo = isDemoAccount(currentUser);

  useEffect(() => {
    if (!club) {
      setInfo(null);
      setIsFetchingInfo(false);
      return;
    }
    setInfo(null);
    setIsFetchingInfo(true);
    const controller = new AbortController();
    const params = new URLSearchParams({
      team: club.name,
      league: club.league || '',
      sport: club.sport || 'Football',
    });
    fetch(`/api/club/profile?${params.toString()}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: ClubProfileInfo | null) => {
        if (json && json.ok) setInfo(json);
      })
      .catch(() => {
        // Silent fallback
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsFetchingInfo(false);
        }
      });
    return () => controller.abort();
  }, [club]);

  const showClubSkeleton = usePageSkeleton(
    isFetchingInfo && !info,
    Boolean(club),
    220,
    club?.name
  );

  const stats = useMemo(
    () =>
      club
        ? computeClubAggregatedStats(club.name, allClubVotes, allClubSubscriptions)
        : null,
    [club, allClubVotes, allClubSubscriptions]
  );

  if (!club || !stats || typeof document === 'undefined') return null;

  const cKey = normalizeEntityKey(club.name);
  const subId = buildClubSubscriptionId(club.name, currentUserId);
  const isSubscribed = allClubSubscriptions.some(
    (s) => s.id === subId || (s.clubKey === cKey && s.userId === currentUserId)
  );

  const voteId = buildDeterministicClubVoteId(club.name, currentUserId, club.matchId);
  const existingVote = stats.votes.find((v) => v.id === voteId);

  const handleToggleSub = async () => {
    if (isDemo) {
      onDemoLockedClick?.();
      return;
    }
    const sub: ClubSubscription = {
      id: subId,
      clubKey: cKey,
      clubName: info?.officialName || club.name,
      userId: currentUserId,
      userName: currentUser.name || 'Supporter',
      createdAtMs: Date.now(),
    };
    const ok = await onToggleClubSubscription(sub, !isSubscribed);
    if (ok) {
      showToast({
        title: !isSubscribed
          ? `Abonné à ${club.name} !`
          : `Désabonné de ${club.name}`,
        type: !isSubscribed ? 'success' : 'info',
      });
    }
  };

  const handleVoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      onDemoLockedClick?.();
      return;
    }
    if (existingVote) return;
    setIsSubmitting(true);
    try {
      const now = Date.now();
      const overall = Number(((ambiance + attack + defense + coach) / 4).toFixed(1));
      const vote: ClubRatingVote = {
        id: voteId,
        clubKey: cKey,
        clubName: info?.officialName || club.name,
        matchId: club.matchId,
        userId: currentUserId,
        userName: currentUser.name || 'Supporter',
        userAvatar: currentUser.avatar,
        ambianceScore: ambiance,
        attackScore: attack,
        defenseScore: defense,
        coachScore: coach,
        overallScore: overall,
        comment: comment.trim() || undefined,
        createdAt: new Date(now).toLocaleString('fr-FR', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        }),
        createdAtMs: now,
      };
      const ok = await onSubmitClubVote(vote);
      if (ok) {
        setComment('');
        showToast({
          title: `Note du club publiée : ${overall.toFixed(1)}/10`,
          type: 'success',
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const backdropSrc =
    info?.stadiumPhotoUrl || '/src/assets/images/football_stadium_night_1796045728846.jpg';

  return createPortal(
    <div
      className="fixed inset-0 z-[82] bg-[#070B14] text-white flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Page club ${club.name}`}
    >
      {/* Top Header */}
      <header className="flex-shrink-0 border-b border-white/10 bg-[#0B1220]/95 backdrop-blur-md px-4 h-14 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] pr-2 inline-flex items-center space-x-1.5 text-sm font-bold text-slate-200 hover:text-white"
        >
          <ArrowLeft size={18} />
          <span>Retour</span>
        </button>

        <span className="text-xs font-black uppercase tracking-wider text-sky-300 flex items-center space-x-1.5">
          <Shield size={14} />
          <span>Page Club WeScore</span>
        </span>

        <button
          type="button"
          onClick={() => void handleToggleSub()}
          className={`min-h-[38px] px-3 py-1.5 rounded-xl text-[11px] font-black inline-flex items-center space-x-1.5 transition-all ${
            isSubscribed
              ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-200'
              : 'bg-[#0EA5E9] text-white shadow'
          }`}
        >
          {isSubscribed ? <BellRing size={13} /> : <Bell size={13} />}
          <span>{isSubscribed ? 'Abonné' : "S'abonner"}</span>
        </button>
      </header>

      <div className="flex-1 overflow-y-auto overscroll-y-contain">
        <div className="max-w-2xl mx-auto px-4 py-5 pb-16 space-y-5">
          {showClubSkeleton ? (
            <EntityProfileSkeleton theme="dark" />
          ) : (
            <>
          {/* Club Banner Card: Photo du club, logo, stade, classement */}
          <section className="relative rounded-3xl overflow-hidden border border-sky-400/35 bg-[#0F1E36] shadow-2xl">
            <div className="relative h-36 sm:h-44 w-full overflow-hidden">
              <img
                src={backdropSrc}
                alt={club.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-55"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0F1E36] via-[#0F1E36]/40 to-transparent" />
            </div>

            <div className="relative z-10 px-5 pb-5 -mt-12 space-y-4">
              <div className="flex items-end justify-between gap-3">
                <div className="flex items-end space-x-3.5 min-w-0">
                  <InstagramRingAvatar
                    src={info?.logoUrl}
                    alt={club.name}
                    sizeClass="w-20 h-20"
                    ringClass="p-[3px]"
                    badgeSize={19}
                    verified
                    isClub
                    teamLogoFallback={club.name}
                  />
                  <div className="min-w-0 pb-1">
                    <div className="flex items-center space-x-1.5 min-w-0">
                      <h2 className="text-xl font-black text-white truncate">
                        {info?.officialName || club.name}
                      </h2>
                      <TikTokVerifiedBadge size={18} />
                    </div>
                    <p className="text-xs text-sky-300 font-semibold truncate">
                      {info?.leagueName || club.league || 'Compétition officielle'}
                    </p>
                  </div>
                </div>

                {stats.overallAvg !== null && (
                  <div className="text-right shrink-0 bg-black/40 border border-white/15 rounded-2xl px-3 py-2">
                    <span className="text-[10px] text-amber-300 font-bold uppercase block">
                      Note Club
                    </span>
                    <span className="text-2xl font-black text-white tabular-nums">
                      {stats.overallAvg.toFixed(1)}
                    </span>
                    <span className="text-xs text-slate-400">/10</span>
                  </div>
                )}
              </div>

              {/* Stade, Classement & Abonnés */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3 space-y-0.5">
                  <span className="text-[10px] text-slate-400 font-bold flex items-center space-x-1">
                    <MapPin size={11} className="text-sky-400" />
                    <span>STADE</span>
                  </span>
                  <p className="font-bold text-white truncate">
                    {info?.stadiumName || 'Stade officiel'}
                  </p>
                  {(info?.stadiumCity || info?.stadiumCapacity) && (
                    <p className="text-[10px] text-slate-400 truncate">
                      {[info.stadiumCity, info.stadiumCapacity ? `${info.stadiumCapacity} places` : '']
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>

                <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3 space-y-0.5">
                  <span className="text-[10px] text-slate-400 font-bold flex items-center space-x-1">
                    <Trophy size={11} className="text-amber-400" />
                    <span>CLASSEMENT</span>
                  </span>
                  <p className="font-bold text-white truncate">
                    {info?.standingSummary || 'En compétition'}
                  </p>
                  {info?.coachName && (
                    <p className="text-[10px] text-slate-400 truncate">
                      Coach : {info.coachName}
                    </p>
                  )}
                </div>

                <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3 space-y-0.5">
                  <span className="text-[10px] text-slate-400 font-bold flex items-center space-x-1">
                    <Users size={11} className="text-emerald-400" />
                    <span>ABONNÉS</span>
                  </span>
                  <p className="font-black text-white text-sm tabular-nums">
                    {stats.subscriberCount.toLocaleString('fr-FR')} fan
                    {stats.subscriberCount > 1 ? 's' : ''}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleToggleSub()}
                    className="text-[10px] font-black text-sky-300 hover:underline"
                  >
                    {isSubscribed ? '✓ Abonné au club' : '+ S’abonner maintenant'}
                  </button>
                </div>
              </div>

              {/* 4 Club Axes: Ambiance, Attaque, Défense, Entraîneur */}
              <div className="space-y-2.5 pt-1">
                {[
                  { label: 'Ambiance', val: stats.ambianceAvg, color: 'from-orange-400 to-amber-400' },
                  { label: 'Attaque', val: stats.attackAvg, color: 'from-sky-400 to-cyan-300' },
                  { label: 'Défense', val: stats.defenseAvg, color: 'from-emerald-400 to-teal-400' },
                  { label: 'Entraîneur', val: stats.coachAvg, color: 'from-indigo-400 to-violet-400' },
                ].map((axis) => (
                  <div key={axis.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-200">{axis.label}</span>
                      <span className="font-black text-white tabular-nums">
                        {axis.val !== null ? `${axis.val.toFixed(1)} / 10` : '—'}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        style={{
                          width: `${axis.val !== null ? Math.max(8, axis.val * 10) : 0}%`,
                        }}
                        className={`h-full rounded-full bg-gradient-to-r ${axis.color} transition-all duration-300`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Noter le Club */}
          <section className="rounded-2xl bg-[#111827] border border-white/10 p-4 sm:p-5 space-y-4">
            <h3 className="text-sm font-black text-white flex items-center space-x-2">
              <Star size={16} className="text-amber-400 fill-amber-400" />
              <span>Noter {club.name}</span>
            </h3>

            {existingVote ? (
              <div className="rounded-xl bg-emerald-950/35 border border-emerald-400/40 p-3.5 space-y-1">
                <p className="text-xs font-black text-emerald-300 flex items-center space-x-1.5">
                  <CheckCircle2 size={15} />
                  <span>
                    Votre note a été enregistrée : {existingVote.overallScore.toFixed(1)} / 10
                  </span>
                </p>
                <p className="text-[11px] text-slate-300 tabular-nums">
                  Ambiance {existingVote.ambianceScore} · Attaque {existingVote.attackScore} · Défense{' '}
                  {existingVote.defenseScore} · Entraîneur {existingVote.coachScore}
                </p>
                {existingVote.comment && (
                  <p className="text-xs text-white italic pt-1">
                    &ldquo;{existingVote.comment}&rdquo;
                  </p>
                )}
              </div>
            ) : (
              <form onSubmit={handleVoteSubmit} className="space-y-3">
                {[
                  { label: 'Ambiance', val: ambiance, set: setAmbiance },
                  { label: 'Attaque', val: attack, set: setAttack },
                  { label: 'Défense', val: defense, set: setDefense },
                  { label: 'Entraîneur', val: coach, set: setCoach },
                ].map((s) => (
                  <div key={s.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-slate-200">{s.label}</span>
                      <span className="font-black text-sky-300 tabular-nums">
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
                      className="w-full accent-[#38BDF8]"
                    />
                  </div>
                ))}

                <textarea
                  rows={2}
                  maxLength={240}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Ex: Aujourd'hui la défense était nulle."
                  className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#38BDF8] resize-none"
                />

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white text-xs font-black shadow-lg"
                >
                  Publier ma note ({((ambiance + attack + defense + coach) / 4).toFixed(1)}/10)
                </button>
              </form>
            )}
          </section>

          {/* Commentaires des fans sur le Club */}
          <section className="rounded-2xl bg-[#111827] border border-white/10 p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-black text-white flex items-center space-x-2">
              <MessageCircle size={15} className="text-[#38BDF8]" />
              <span>Avis des Supporters ({stats.votes.length})</span>
            </h3>

            {stats.votes.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                Aucun avis sur ce club pour le moment. Donnez la première note !
              </p>
            ) : (
              <div className="space-y-2.5">
                {stats.votes.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-xl bg-white/[0.04] border border-white/10 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white">{v.userName}</span>
                      <span className="px-2 py-0.5 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-300 font-black tabular-nums">
                        {v.overallScore.toFixed(1)}/10
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 tabular-nums">
                      Ambiance {v.ambianceScore} · Attaque {v.attackScore} · Défense{' '}
                      {v.defenseScore} · Entraîneur {v.coachScore}
                    </p>
                    {v.comment && (
                      <p className="text-xs text-slate-200 leading-relaxed">{v.comment}</p>
                    )}
                    <p className="text-[10px] text-slate-500">{v.createdAt}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
