import React, { useMemo, useState } from 'react';
import {
  User,
  Phone,
  LogOut,
  Edit3,
  BarChart3,
  Globe,
  ChevronRight,
  Sparkles,
  Lock,
  Swords,
  Clock,
  BadgeCheck,
  Shield,
  Bell,
  BellRing,
  CheckCircle2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  CartesianGrid,
} from 'recharts';
import {
  ClubSubscription,
  DEFAULT_NOTIFICATION_PREFS,
  FaceOffChallenge,
  LockedPrediction,
  Match,
  NotificationPreferences,
  UserProfile,
} from '../types';
import { Country } from '../data/countries';
import { CountryPickerModal } from '../components/CountryPickerModal';
import { verifyAccountNameWithServer } from '../utils/restrictedNames';
import { useToast } from '../components/ToastProvider';
import { buildUserIdentityKeys, getEffectiveUserIdentity } from '../utils/predictionsAndChallenges';
import { LockedPredictionCard } from '../components/LockedPredictionCard';
import { ChallengeCard } from '../components/ChallengeCard';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { getNotificationPermissionState } from '../utils/pushNotifications';
import { ProfileTabSkeleton, usePageSkeleton } from '../components/Skeletons';

interface ProfileTabProps {
  user: UserProfile;
  matches: Match[];
  lockedPredictions?: LockedPrediction[];
  challenges?: FaceOffChallenge[];
  clubSubscriptions?: ClubSubscription[];
  extraKnownClubs?: string[];
  extraKnownPlayers?: string[];
  nowMs?: number;
  isLoadingData?: boolean;
  isActiveTab?: boolean;
  onAcceptChallenge?: (challengeId: string, opponentHomeScore: number, opponentAwayScore: number) => void;
  onDeclineChallenge?: (challengeId: string) => void;
  onOpenMyVerifiedPlayerPage?: () => void;
  onOpenClub?: (clubName: string) => void;
  onUpdateUser: (updated: Partial<UserProfile>) => void;
  onUpdateNotificationPrefs?: (prefs: NotificationPreferences) => void;
  onOpenFavoriteClubPicker?: () => void;
  onRequestEnablePush?: () => void;
  onSendTestNotification?: () => void;
  onLogout: () => void;
  onOpenRobotGuide?: () => void;
}

interface DayPerformance {
  dateKey: string;
  label: string;
  fullDate: string;
  winRate: number;
  won: number;
  lost: number;
  resolved: number;
}

const FRENCH_SHORT_DAYS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

function formatLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function ProfileTab({
  user,
  matches,
  lockedPredictions = [],
  challenges = [],
  clubSubscriptions = [],
  extraKnownClubs = [],
  extraKnownPlayers = [],
  nowMs = Date.now(),
  isLoadingData = false,
  isActiveTab = false,
  onAcceptChallenge,
  onDeclineChallenge,
  onOpenMyVerifiedPlayerPage,
  onOpenClub,
  onUpdateUser,
  onUpdateNotificationPrefs,
  onOpenFavoriteClubPicker,
  onRequestEnablePush,
  onSendTestNotification,
  onLogout,
  onOpenRobotGuide,
}: ProfileTabProps) {
  const showProfileSkeleton = usePageSkeleton(
    Boolean(isLoadingData && matches.length === 0),
    isActiveTab,
    250
  );
  const notifPrefs: NotificationPreferences = user.notificationPrefs || DEFAULT_NOTIFICATION_PREFS;
  const pushPermission = getNotificationPermissionState();
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(user.name);
  const [whatsapp, setWhatsApp] = useState(user.whatsapp);
  const [promoCode, setPromoCode] = useState(user.promoCode || '');
  const [country, setCountry] = useState(user.country || '');
  const [countryCode, setCountryCode] = useState(user.countryCode || '');
  const [isCountryPickerOpen, setIsCountryPickerOpen] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [isCheckingName, setIsCheckingName] = useState(false);
  const { showToast } = useToast();

  const myKeys = useMemo(
    () => buildUserIdentityKeys(user.name, user.whatsapp),
    [user.name, user.whatsapp]
  );

  const effectiveIdentity = useMemo(
    () => getEffectiveUserIdentity(user, lockedPredictions, challenges, nowMs),
    [user, lockedPredictions, challenges, nowMs]
  );

  const myLockedPredictions = useMemo(
    () =>
      lockedPredictions.filter(
        (lp) =>
          myKeys.has(lp.userId.trim().toLowerCase()) ||
          myKeys.has(lp.userName.trim().toLowerCase())
      ),
    [lockedPredictions, myKeys]
  );

  const myChallenges = useMemo(
    () =>
      challenges.filter(
        (c) =>
          myKeys.has(c.challengerId.trim().toLowerCase()) ||
          myKeys.has(c.challengerName.trim().toLowerCase()) ||
          myKeys.has(c.opponentId.trim().toLowerCase()) ||
          myKeys.has(c.opponentName.trim().toLowerCase())
      ),
    [challenges, myKeys]
  );

  const mySubscribedClubs = useMemo(
    () =>
      clubSubscriptions.filter(
        (s) =>
          myKeys.has(s.userId.trim().toLowerCase()) ||
          myKeys.has(s.userName.trim().toLowerCase())
      ),
    [clubSubscriptions, myKeys]
  );

  const handleSelectCountry = (selected: Country) => {
    setCountry(selected.name);
    setCountryCode(selected.code);
    setIsCountryPickerOpen(false);
  };

  const handleToggleEdit = () => {
    setEditError(null);
    if (isEditing) {
      setName(user.name);
      setWhatsApp(user.whatsapp);
      setPromoCode(user.promoCode || '');
      setCountry(user.country || '');
      setCountryCode(user.countryCode || '');
    }
    setIsEditing(!isEditing);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCheckingName) return;
    setEditError(null);

    if (!name.trim()) {
      const msg = 'Veuillez entrer votre nom ou pseudo.';
      setEditError(msg);
      showToast({ title: 'Nom requis', message: msg, type: 'warning' });
      return;
    }

    setIsCheckingName(true);
    try {
      const nameCheck = await verifyAccountNameWithServer(name, {
        extraKnownClubs,
        extraKnownPlayers,
      });
      if (nameCheck.blocked) {
        const msg =
          nameCheck.message ||
          "Nom refusé : vous ne pouvez pas utiliser le nom d'un joueur ou d'un club.";
        setEditError(msg);
        showToast({ title: 'Nom refusé', message: msg, type: 'error' });
        return;
      }
    } finally {
      setIsCheckingName(false);
    }

    onUpdateUser({
      name: name.trim(),
      whatsapp,
      promoCode: promoCode.trim() ? promoCode.trim().toUpperCase() : undefined,
      country: country || undefined,
      countryCode: countryCode || undefined,
    });
    setIsEditing(false);
  };

  const { chartData, totalWon, totalLost, totalResolved, overallWinRate } = useMemo(() => {
    const today = new Date();
    const days: DayPerformance[] = [];

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const dateKey = formatLocalDateKey(d);
      const dayMatches = matches.filter((m) => m.date === dateKey);
      const won = dayMatches.filter((m) => m.status === 'won').length;
      const lost = dayMatches.filter((m) => m.status === 'lost').length;
      const resolved = won + lost;
      const winRate = resolved > 0 ? Math.round((won / resolved) * 100) : 0;

      days.push({
        dateKey,
        label: offset === 0 ? 'Auj.' : FRENCH_SHORT_DAYS[d.getDay()],
        fullDate: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
        winRate,
        won,
        lost,
        resolved,
      });
    }

    const wonSum = days.reduce((acc, d) => acc + d.won, 0);
    const lostSum = days.reduce((acc, d) => acc + d.lost, 0);
    const resolvedSum = wonSum + lostSum;
    const rate = resolvedSum > 0 ? Math.round((wonSum / resolvedSum) * 100) : 0;

    return {
      chartData: days,
      totalWon: wonSum,
      totalLost: lostSum,
      totalResolved: resolvedSum,
      overallWinRate: rate,
    };
  }, [matches]);

  return (
    <div className="pb-24 pt-3 px-3 sm:px-4 w-full max-w-4xl mx-auto space-y-3 bg-[#F2F4F7] min-h-full">
      <h2 className="text-sm font-black uppercase tracking-tight text-slate-900 flex items-center space-x-2">
        <User className="text-[#009E40]" size={18} />
        <span>Mon Profil WeScore</span>
      </h2>

      {showProfileSkeleton ? (
        <ProfileTabSkeleton />
      ) : (
        <>
      {/* User Card */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 text-center space-y-3 relative overflow-hidden">
        <div
          className={`absolute top-0 left-0 right-0 h-1 ${
            effectiveIdentity.isCertifiedSeer
              ? 'bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-500'
              : 'bg-gradient-to-r from-[#009E40] to-[#0052A5]'
          }`}
        />

        <div className="relative w-20 h-20 mx-auto">
          <div
            className={`w-20 h-20 rounded-full p-1 shadow-lg ${
              effectiveIdentity.activePenalty?.penaltyType === 'jersey'
                ? 'bg-gradient-to-tr from-amber-500 to-orange-600 shadow-orange-500/25'
                : effectiveIdentity.isCertifiedSeer
                ? 'bg-gradient-to-tr from-amber-400 to-yellow-500 shadow-amber-400/25'
                : 'bg-gradient-to-tr from-[#0284C7] to-[#38BDF8] shadow-[#0EA5E9]/25'
            }`}
          >
            {effectiveIdentity.displayAvatar ? (
              <img
                src={effectiveIdentity.displayAvatar}
                alt={effectiveIdentity.displayName}
                className="w-full h-full rounded-full object-cover"
              />
            ) : (
              <div className="w-full h-full rounded-full bg-slate-100 flex items-center justify-center text-slate-900 text-2xl font-black uppercase">
                {effectiveIdentity.displayName
                  ? effectiveIdentity.displayName.substring(0, 2)
                  : 'WS'}
              </div>
            )}
          </div>
          <span className="absolute bottom-0.5 right-0.5 w-4 h-4 bg-emerald-500 border-2 border-white rounded-full" />
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <h3 className="text-base font-bold text-slate-900">
              {effectiveIdentity.displayName}
            </h3>
            {typeof user.points === 'number' && user.points > 0 && (
              <span className="text-[11px] font-bold text-[#0284C7] tabular-nums">
                · {user.points} pts
              </span>
            )}
          </div>

          {effectiveIdentity.isCertifiedSeer && (
            <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-amber-100 to-yellow-100 border border-amber-400 text-amber-900 text-[11px] font-black shadow-sm">
              <Sparkles size={13} className="text-amber-600" />
              <span>
                Devin Certifié · {effectiveIdentity.certifiedSeerCount} prono
                {effectiveIdentity.certifiedSeerCount > 1 ? 's' : ''} exact
                {effectiveIdentity.certifiedSeerCount > 1 ? 's' : ''}
              </span>
            </div>
          )}

          {user.isVerifiedPlayer && (
            <div className="flex flex-col items-center gap-1.5 pt-1">
              <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-sky-50 border border-sky-400 text-[#0284C7] text-[11px] font-black shadow-sm">
                <BadgeCheck size={14} className="text-[#0EA5E9]" />
                <span>Vérifié par WeScore · Joueur Officiel</span>
              </div>
              {onOpenMyVerifiedPlayerPage && (
                <button
                  type="button"
                  onClick={onOpenMyVerifiedPlayerPage}
                  className="text-[11px] font-black text-amber-700 hover:underline"
                >
                  Ouvrir ma Carte &amp; Super WeScore Story →
                </button>
              )}
            </div>
          )}

          {effectiveIdentity.activePenalty && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 text-[11px] text-rose-800 font-bold flex items-center justify-center space-x-1.5">
              <Clock size={13} className="text-rose-600 flex-shrink-0" />
              <span>
                {effectiveIdentity.activePenalty.penaltyType === 'jersey'
                  ? `Gage 24h actif : Maillot ${effectiveIdentity.activePenalty.winningTeam} (${effectiveIdentity.penaltyRemainingText})`
                  : `Gage 24h actif : Pseudo "Perdant de ${effectiveIdentity.activePenalty.winnerName}" (${effectiveIdentity.penaltyRemainingText})`}
              </span>
            </div>
          )}

          <p className="text-xs text-slate-500 flex items-center justify-center space-x-1 mt-0.5">
            <Phone size={12} />
            <span>{user.whatsapp || 'Aucun numéro WhatsApp'}</span>
          </p>
        </div>
      </div>

      {/* Réglages des Notifications & Club Préféré */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3.5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-1.5">
            <Bell size={14} className="text-[#0284C7]" />
            <span>Réglages Notifications</span>
          </h4>
          {pushPermission === 'granted' ? (
            <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
              <CheckCircle2 size={11} />
              <span>Actives en arrière-plan</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={onRequestEnablePush}
              className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full bg-[#0284C7] text-white text-[10px] font-bold shadow-sm hover:opacity-90"
            >
              <BellRing size={11} />
              <span>Autoriser</span>
            </button>
          )}
        </div>

        {/* Club préféré */}
        <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
              Club préféré
            </p>
            <p className="text-xs font-black text-slate-900 truncate">
              {user.favoriteClub || 'Aucun club choisi'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenFavoriteClubPicker}
            className="px-2.5 py-1.5 rounded-lg bg-white border border-sky-200 text-[11px] font-bold text-[#0284C7] hover:bg-sky-50 flex-shrink-0"
          >
            {user.favoriteClub ? 'Changer' : 'Choisir'}
          </button>
        </div>

        {/* Interrupteurs des 4 catégories */}
        <div className="space-y-2">
          {(
            [
              {
                key: 'goals',
                label: '⚽ Buts en direct (<3s)',
                desc: 'Dès qu’un but est marqué + lien direct vers le chat',
              },
              {
                key: 'ratings',
                label: '⭐ Notes de mes joueurs préférés',
                desc: 'Variations de note FIFA & progression de ton club',
              },
              {
                key: 'chat',
                label: '💬 Messages du chat & Défis',
                desc: 'Réponses avec photo de profil & défis face-à-face',
              },
              {
                key: 'prematch',
                label: '⏰ Rappels avant-match (15 min)',
                desc: 'Viens noter les joueurs et verrouiller ton prono',
              },
              {
                key: 'general',
                label: '📢 Infos générales',
                desc: 'Annonces WeScore non urgentes (désactivé par défaut)',
              },
            ] as Array<{ key: keyof NotificationPreferences; label: string; desc: string }>
          ).map((item) => {
            const enabled = Boolean(notifPrefs[item.key]);
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 last:border-b-0"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">{item.label}</p>
                  <p className="text-[10px] text-slate-500">{item.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => {
                    onUpdateNotificationPrefs?.({
                      ...notifPrefs,
                      [item.key]: !enabled,
                    });
                  }}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                    enabled ? 'bg-[#0EA5E9]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ${
                      enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col space-y-2 pt-1">
          {onSendTestNotification && (
            <button
              type="button"
              onClick={onSendTestNotification}
              className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
            >
              Tester une alerte but en direct ⚽
            </button>
          )}
          <PWAInstallButton />
        </div>
      </div>

      {/* Mes Clubs Abonnés */}
      {mySubscribedClubs.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5 shadow-sm">
          <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center space-x-1.5">
            <Shield size={14} className="text-[#0284C7]" />
            <span>Mes Clubs Abonnés ({mySubscribedClubs.length})</span>
          </h4>
          <div className="flex flex-wrap gap-2">
            {mySubscribedClubs.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => onOpenClub?.(sub.clubName)}
                className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 hover:border-[#0EA5E9] text-xs font-bold text-[#0284C7] transition-colors"
              >
                {sub.clubName}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Mes Pronos Verrouillés ("J'l'avais dit") */}
      {myLockedPredictions.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center space-x-1.5">
              <Lock size={14} className="text-[#0284C7]" />
              <span>Mes Pronos &ldquo;J&apos;l&apos;avais dit&rdquo; ({myLockedPredictions.length})</span>
            </h4>
          </div>
          <div className="space-y-2.5">
            {myLockedPredictions.slice(0, 4).map((pred) => (
              <LockedPredictionCard key={pred.id} prediction={pred} compact />
            ))}
          </div>
        </div>
      )}

      {/* Mes Défis Face-à-Face */}
      {myChallenges.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center space-x-1.5">
              <Swords size={14} className="text-orange-600" />
              <span>Mes Défis Face-à-Face ({myChallenges.length})</span>
            </h4>
          </div>
          <div className="space-y-2.5">
            {myChallenges.slice(0, 4).map((ch) => (
              <ChallengeCard
                key={ch.id}
                challenge={ch}
                currentUserKeys={myKeys}
                nowMs={nowMs}
                onAcceptChallenge={onAcceptChallenge}
                onDeclineChallenge={onDeclineChallenge}
              />
            ))}
          </div>
        </div>
      )}

      {/* 7-Day Predictions Performance Chart */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider flex items-center space-x-1.5">
            <BarChart3 size={14} className="text-[#0284C7]" />
            <span>Performances 7 jours</span>
          </h4>
          <div className="flex items-center space-x-2 text-xs tabular-nums">
            <span className={totalResolved > 0 ? 'text-[#00A846] font-bold' : 'text-slate-500 font-semibold'}>
              Taux de gain : {overallWinRate}%
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="text-slate-500 text-[11px]">
              {totalWon}G / {totalLost}P
            </span>
          </div>
        </div>

        <div className="h-36 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
              <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#64748b', fontSize: 10 }}
              />
              <YAxis
                domain={[0, 100]}
                ticks={[0, 50, 100]}
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#64748b', fontSize: 10 }}
                tickFormatter={(val) => `${val}%`}
              />
              <Tooltip
                cursor={{ fill: 'rgba(14, 165, 233, 0.08)' }}
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const item = payload[0].payload as DayPerformance;
                  return (
                    <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-[11px] shadow-xl tabular-nums">
                      <p className="font-bold text-slate-900">{item.label} ({item.fullDate})</p>
                      <p className="text-[#00A846] font-semibold mt-0.5">
                        Taux de gain : {item.winRate}%
                      </p>
                      <p className="text-slate-500">
                        {item.won} gagné{item.won > 1 ? 's' : ''} · {item.lost} perdu{item.lost > 1 ? 's' : ''}
                      </p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="winRate" radius={[6, 6, 0, 0]} maxBarSize={24}>
                {chartData.map((entry) => (
                  <Cell
                    key={entry.dateKey}
                    fill={
                      entry.resolved === 0
                        ? '#e2e8f0'
                        : entry.winRate >= 50
                        ? '#00C853'
                        : '#0EA5E9'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {totalResolved === 0 && (
          <p className="text-[11px] text-slate-500 text-center">
            Aucun pronostic terminé sur les 7 derniers jours.
          </p>
        )}
      </div>

      {/* Edit Form or Info */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-sm">
        <div className="flex justify-between items-center">
          <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider">Informations Personnelles</h4>
          <button
            onClick={handleToggleEdit}
            className="text-xs text-[#0284C7] font-bold flex items-center space-x-1 hover:underline"
          >
            <Edit3 size={14} />
            <span>{isEditing ? 'Annuler' : 'Modifier'}</span>
          </button>
        </div>

        {isEditing ? (
          <form onSubmit={handleSave} className="space-y-3">
            <div>
              <label className="text-[11px] text-slate-500 block mb-1">Nom / Pseudo</label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (editError) setEditError(null);
                }}
                className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl p-2.5 text-xs focus:border-[#0EA5E9] outline-none"
                required
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-500 block mb-1">Pays</label>
              <button
                type="button"
                onClick={() => setIsCountryPickerOpen(true)}
                className="w-full bg-slate-50 border border-slate-300 hover:border-[#0EA5E9] text-slate-900 rounded-xl p-2.5 text-xs flex items-center justify-between transition-colors text-left"
              >
                <span className="flex items-center space-x-2 min-w-0">
                  <Globe size={14} className="text-[#0284C7] flex-shrink-0" />
                  {country ? (
                    <span className="truncate font-medium">
                      {countryCode ? `${countryCode} · ` : ''}
                      {country}
                    </span>
                  ) : (
                    <span className="text-slate-400">Sélectionner un pays</span>
                  )}
                </span>
                <ChevronRight size={15} className="text-slate-400 flex-shrink-0" />
              </button>
            </div>
            <div>
              <label className="text-[11px] text-slate-500 block mb-1">Numéro WhatsApp</label>
              <input
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsApp(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl p-2.5 text-xs focus:border-[#0EA5E9] outline-none"
                required
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-500 block mb-1">Code Promo / Parrain (Optionnel)</label>
              <input
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                placeholder="Ex: WESCORE2026"
                className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl p-2.5 text-xs uppercase focus:border-[#0EA5E9] outline-none"
              />
            </div>
            {editError && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2 font-medium">
                {editError}
              </p>
            )}
            <button
              type="submit"
              disabled={isCheckingName}
              className="w-full py-2.5 bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white text-xs font-bold rounded-xl shadow disabled:opacity-60"
            >
              {isCheckingName ? 'Vérification du nom...' : 'Enregistrer les modifications'}
            </button>
          </form>
        ) : (
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Nom</span>
              <span className="text-slate-900 font-medium">{user.name}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Pays</span>
              <span className="text-slate-900 font-medium">
                {user.country
                  ? `${user.countryCode ? `${user.countryCode} · ` : ''}${user.country}`
                  : 'Non renseigné'}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">WhatsApp</span>
              <span className="text-slate-900 font-medium">{user.whatsapp}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Code Promo</span>
              <span className="text-[#0284C7] font-bold uppercase">{user.promoCode || 'Aucun'}</span>
            </div>
          </div>
        )}
      </div>

      {onOpenRobotGuide && (
        <button
          type="button"
          onClick={onOpenRobotGuide}
          className="w-full py-3 bg-white border border-slate-200 hover:border-[#0EA5E9]/60 text-slate-800 hover:text-black text-xs font-bold rounded-xl flex items-center justify-center space-x-2 transition-all shadow-sm"
        >
          <span>Revoir le guide WeScore Bot</span>
        </button>
      )}

      {/* Logout */}
      <button
        onClick={onLogout}
        className="w-full py-3 bg-red-50 border border-red-200 text-red-600 hover:bg-red-100 text-xs font-bold rounded-xl flex items-center justify-center space-x-2 transition-all"
      >
        <LogOut size={16} />
        <span>Se déconnecter</span>
      </button>

      </>
      )}

      <CountryPickerModal
        isOpen={isCountryPickerOpen}
        selectedCountryName={country}
        onSelect={handleSelectCountry}
        onClose={() => setIsCountryPickerOpen(false)}
      />
    </div>
  );
}
