import React, { useState } from 'react';
import {
  X,
  Plus,
  ShieldAlert,
  Trash2,
  CheckCircle,
  XCircle,
  Radio,
  Clock,
  Layers,
  Award,
  Pencil,
  Check,
  Crown,
  ZoomIn,
  Users,
  Phone,
  Globe,
  UserCheck,
  Copy,
  RefreshCw,
  Database,
  Target,
  Ticket,
  PauseCircle,
} from 'lucide-react';
import {
  Match,
  Coupon,
  ALL_SPORTS,
  SportType,
  VipPaymentRequest,
  RegisteredUserRecord,
  formatSportWithEmoji,
  getMatchBetNumber,
  getCouponNumber,
  isExactScoreMatch,
} from '../types';
import { SUPABASE_SETUP_SQL, SupabaseSyncStatus, RemoteMutationResult } from '../db/remoteDb';
import { useToast } from './ToastProvider';
import { LiveFeedMatch, computeMatchTimingState } from '../utils/liveMatchSync';
import { useSharedNowMs } from './MatchCountdown';
import { copyToClipboard } from '../utils/couponLink';

export interface DraftCouponMatch extends Omit<Match, 'id' | 'status'> {
  existingId?: string;
}

export interface CouponPublishMetadata {
  bookingCode?: string;
  bookmaker?: string;
  description?: string;
  isVip?: boolean;
  totalOddsOverride?: string;
  totalPointsOverride?: number;
  date?: string;
}

const BOOKMAKERS = [
  '1xBet',
  'Betwinner',
  'Melbet',
  'PremierBet',
  'Megapari',
  '22Bet',
  'Autre',
] as const;

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  matches: Match[];
  coupons: Coupon[];
  vipRequests: VipPaymentRequest[];
  registeredUsers: RegisteredUserRecord[];
  liveFeed?: LiveFeedMatch[];
  supabaseStatus?: SupabaseSyncStatus;
  onRetrySync?: () => Promise<void>;
  isAutoSyncing?: boolean;
  onTriggerAutoSync?: () => Promise<{ addedCount: number; updatedCount: number }>;
  onAddMatch: (match: Omit<Match, 'id' | 'status'>) => Promise<RemoteMutationResult>;
  onAddCoupon: (
    title: string,
    couponMatches: DraftCouponMatch[],
    metadata?: CouponPublishMetadata
  ) => Promise<RemoteMutationResult>;
  onUpdateMatchStatus: (matchId: string, status: 'pending' | 'won' | 'lost') => void;
  onToggleMatchLive: (matchId: string) => void;
  onUpdateMatchScore: (matchId: string, newScore: string) => void;
  onDeleteMatch: (matchId: string) => void;
  onDeleteCoupon: (couponId: string) => void;
  onApproveVipRequest: (reqId: string) => void;
  onRejectVipRequest: (reqId: string) => void;
  onDeleteVipRequest: (reqId: string) => void;
  onDeleteRegisteredUser: (userId: string) => void;
}

export function AdminModal({
  isOpen,
  onClose,
  matches,
  coupons,
  vipRequests,
  registeredUsers,
  liveFeed,
  supabaseStatus = 'connected',
  onRetrySync,
  isAutoSyncing = false,
  onTriggerAutoSync,
  onAddMatch,
  onAddCoupon,
  onUpdateMatchStatus,
  onToggleMatchLive,
  onUpdateMatchScore,
  onDeleteMatch,
  onDeleteCoupon,
  onApproveVipRequest,
  onRejectVipRequest,
  onDeleteVipRequest,
  onDeleteRegisteredUser,
}: AdminModalProps) {
  const [activeTab, setActiveTab] = useState<'add' | 'codes' | 'manage' | 'vip' | 'users'>('add');
  const [publishType, setPublishType] = useState<'simple' | 'coupon'>('simple');
  const [zoomedPhoto, setZoomedPhoto] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [sqlCopied, setSqlCopied] = useState(false);
  const [isSyncingNow, setIsSyncingNow] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { showToast } = useToast();

  const getLocalTodayDate = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  // Match form fields
  const [sport, setSport] = useState<SportType>('Football');
  const [date, setDate] = useState(getLocalTodayDate);
  const [time, setTime] = useState('21:00');
  const [league, setLeague] = useState('UEFA Champions League');
  const [team1, setTeam1] = useState('');
  const [team2, setTeam2] = useState('');
  const [matchPhase, setMatchPhase] = useState<'prematch' | 'live'>('prematch');
  const [betCategory, setBetCategory] = useState<'classic' | 'exact'>('classic');
  const [prediction, setPrediction] = useState('');
  const [score, setScore] = useState('');
  const [odds, setOdds] = useState('1.85');
  const [points, setPoints] = useState('20');
  const [confidence, setConfidence] = useState('90');
  const [isVip, setIsVip] = useState(false);

  // Coupon (Combiné) fields
  const [couponTitle, setCouponTitle] = useState('Super Combiné du Jour');
  const [couponBookingCode, setCouponBookingCode] = useState('');
  const [couponBookmaker, setCouponBookmaker] = useState<string>('1xBet');
  const [couponDraftMatches, setCouponDraftMatches] = useState<DraftCouponMatch[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  // Standalone Coupon & Bet Code fields ('codes' tab)
  const [codeTitle, setCodeTitle] = useState('Coupon Code du Jour');
  const [codeValue, setCodeValue] = useState('');
  const [codeBookmaker, setCodeBookmaker] = useState<string>('1xBet');
  const [codeCustomBookmaker, setCodeCustomBookmaker] = useState('');
  const [codeOdds, setCodeOdds] = useState('');
  const [codePoints, setCodePoints] = useState('30');
  const [codeDate, setCodeDate] = useState(getLocalTodayDate);
  const [codeDescription, setCodeDescription] = useState('');
  const [codeIsVip, setCodeIsVip] = useState(false);
  const [codeFormError, setCodeFormError] = useState<string | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  // Manage tab inline score editing
  const [editingScoreId, setEditingScoreId] = useState<string | null>(null);
  const [editingScoreVal, setEditingScoreVal] = useState('');

  const manageNowMs = useSharedNowMs(isOpen && activeTab === 'manage');

  if (!isOpen) return null;

  const buildCurrentMatchPayload = (): DraftCouponMatch => {
    const cleanScore = score.trim();
    const cleanPred = prediction.trim();
    const isExactOnly = betCategory === 'exact';
    return {
      date,
      time,
      league: league.trim() || 'Compétition',
      team1: team1.trim(),
      team2: team2.trim(),
      score: cleanScore || (isExactOnly ? '0-0' : cleanPred ? cleanPred : 'À venir'),
      prediction: isExactOnly ? undefined : cleanPred || undefined,
      odds: odds.trim() || '1.00',
      points: Math.max(0, Number(points) || 0),
      confidence: Math.min(100, Math.max(1, Number(confidence) || 85)),
      isVip,
      isLive: matchPhase === 'live',
      isPreMatch: matchPhase === 'prematch',
      isExactScore: isExactOnly,
      sport,
      isCarousel: publishType === 'simple' && !isExactOnly,
    };
  };

  const resetMatchInputs = () => {
    setTeam1('');
    setTeam2('');
    setPrediction('');
    setScore('');
    setOdds('1.85');
    setPoints('20');
  };

  const handleAddToCouponDraft = () => {
    if (!team1.trim() || !team2.trim()) {
      const msg = 'Veuillez renseigner les deux équipes avant d’ajouter le match au combiné.';
      setFormError(msg);
      showToast({ title: 'Équipes manquantes', message: msg, type: 'warning' });
      return;
    }
    if (betCategory === 'exact' && !score.trim()) {
      const msg = 'Veuillez saisir le score exact (ex: 2-1).';
      setFormError(msg);
      showToast({ title: 'Score exact manquant', message: msg, type: 'warning' });
      return;
    }
    setFormError(null);
    const payload = buildCurrentMatchPayload();
    setCouponDraftMatches((prev) => [...prev, { ...payload, isCarousel: false }]);
    showToast({
      title: 'Match ajouté au combiné',
      message: `${payload.team1} vs ${payload.team2}`,
      type: 'success',
      duration: 2400,
    });
    resetMatchInputs();
  };

  const handleImportExistingToCoupon = (existingMatch: Match) => {
    if (couponDraftMatches.some((m) => m.existingId === existingMatch.id)) {
      return;
    }
    setFormError(null);
    setCouponDraftMatches((prev) => [
      ...prev,
      {
        existingId: existingMatch.id,
        date: existingMatch.date,
        time: existingMatch.time,
        league: existingMatch.league,
        team1: existingMatch.team1,
        team2: existingMatch.team2,
        score: existingMatch.score,
        prediction: existingMatch.prediction,
        odds: existingMatch.odds,
        points: existingMatch.points ?? 20,
        confidence: existingMatch.confidence,
        isVip: existingMatch.isVip,
        isLive: existingMatch.isLive,
        isPreMatch: existingMatch.isPreMatch,
        isExactScore: existingMatch.isExactScore,
        sport: existingMatch.sport,
        isCarousel: false,
      },
    ]);
  };

  const handleUpdateDraftPoints = (index: number, newPts: string) => {
    const parsed = Math.max(0, Number(newPts) || 0);
    setCouponDraftMatches((prev) =>
      prev.map((m, idx) => (idx === index ? { ...m, points: parsed } : m))
    );
  };

  const handleRemoveFromCouponDraft = (index: number) => {
    setCouponDraftMatches((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Compute totals for the combiné (including current filled form preview if draft empty)
  const totalCouponPoints = couponDraftMatches.reduce(
    (sum, m) => sum + (Number(m.points) || 0),
    0
  );
  const totalCouponOdds =
    couponDraftMatches.length > 0
      ? couponDraftMatches
          .reduce((prod, m) => prod * (parseFloat(m.odds.replace(',', '.')) || 1), 1)
          .toFixed(2)
      : '0.00';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);

    if (publishType === 'simple') {
      if (!team1.trim() || !team2.trim()) {
        const msg = 'Veuillez renseigner les deux équipes.';
        setFormError(msg);
        showToast({ title: 'Équipes manquantes', message: msg, type: 'warning' });
        return;
      }
      if (betCategory === 'exact' && !score.trim()) {
        const msg = 'Veuillez saisir le score exact (ex: 2-1).';
        setFormError(msg);
        showToast({ title: 'Score exact manquant', message: msg, type: 'warning' });
        return;
      }
      const payload = buildCurrentMatchPayload();
      setIsSubmitting(true);
      try {
        const res = await onAddMatch(payload);
        if (!res.ok) {
          const msg = res.error || "Erreur lors de l'envoi vers Supabase.";
          setFormError(msg);
          showToast({ title: 'Publication refusée', message: msg, type: 'error' });
          return;
        }
        resetMatchInputs();
        onClose();
      } finally {
        setIsSubmitting(false);
      }
    } else {
      const finalMatches = [...couponDraftMatches];
      if (team1.trim() && team2.trim()) {
        if (betCategory === 'exact' && !score.trim()) {
          const msg = 'Veuillez saisir le score exact (ex: 2-1).';
          setFormError(msg);
          showToast({ title: 'Score exact manquant', message: msg, type: 'warning' });
          return;
        }
        finalMatches.push({ ...buildCurrentMatchPayload(), isCarousel: false });
      }
      if (finalMatches.length === 0) {
        const msg = 'Ajoutez au moins un match pour publier ce pari combiné.';
        setFormError(msg);
        showToast({ title: 'Combiné vide', message: msg, type: 'warning' });
        return;
      }
      setIsSubmitting(true);
      try {
        const cleanCode = couponBookingCode.trim().toUpperCase();
        const res = await onAddCoupon(
          couponTitle.trim() || 'Coupon Combiné WinDay',
          finalMatches,
          cleanCode
            ? {
                bookingCode: cleanCode,
                bookmaker: couponBookmaker,
                date,
              }
            : { date }
        );
        if (!res.ok) {
          const msg = res.error || "Erreur lors de l'envoi vers Supabase.";
          setFormError(msg);
          showToast({ title: 'Publication refusée', message: msg, type: 'error' });
          return;
        }
        setCouponDraftMatches([]);
        setCouponBookingCode('');
        resetMatchInputs();
        onClose();
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const handlePublishCodeCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setCodeFormError(null);

    const cleanCode = codeValue.trim().toUpperCase();
    if (!cleanCode) {
      const msg = 'Veuillez saisir un code de pari à publier (ex: XK84P).';
      setCodeFormError(msg);
      showToast({ title: 'Code de pari manquant', message: msg, type: 'warning' });
      return;
    }

    const resolvedBookmaker =
      codeBookmaker === 'Autre'
        ? codeCustomBookmaker.trim() || 'Bookmaker'
        : codeBookmaker;

    setIsSubmitting(true);
    try {
      const res = await onAddCoupon(
        codeTitle.trim() || `Coupon ${resolvedBookmaker}`,
        [],
        {
          bookingCode: cleanCode,
          bookmaker: resolvedBookmaker,
          description: codeDescription.trim() || undefined,
          isVip: codeIsVip,
          totalOddsOverride: codeOdds.trim() || undefined,
          totalPointsOverride: Math.max(0, Number(codePoints) || 0),
          date: codeDate || getLocalTodayDate(),
        }
      );

      if (!res.ok) {
        const msg = res.error || "Erreur lors de l'envoi vers Supabase.";
        setCodeFormError(msg);
        showToast({ title: 'Publication refusée', message: msg, type: 'error' });
        return;
      }

      setCodeValue('');
      setCodeOdds('');
      setCodeDescription('');
      setCodeIsVip(false);
      showToast({
        title: 'Code de pari publié !',
        message: `${resolvedBookmaker} · ${cleanCode}`,
        type: 'success',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const codeCoupons = coupons.filter((c) => Boolean(c.bookingCode) || c.matches.length === 0);

  const pendingImportableMatches = matches.filter(
    (m) => m.status === 'pending' && !couponDraftMatches.some((d) => d.existingId === m.id)
  );

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <div className="bg-[#141414] border border-zinc-800 w-full max-w-lg rounded-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-4 border-b border-zinc-800 flex justify-between items-center bg-[#1A1A1A]">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-xl bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white">
              <ShieldAlert size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Espace Admin WinDay</h2>
              <p className="text-[10px] text-[#A0A0A0]">
                Pronostics avant-match, direct & paris combinés
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-zinc-800 text-zinc-400 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex border-b border-zinc-800 bg-[#1A1A1A]/50 px-2 pt-2 gap-1 overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveTab('add')}
            className={`flex-1 py-2.5 px-2 text-[11px] font-bold border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'add' ? 'border-[#FF2D00] text-[#FF7A00]' : 'border-transparent text-[#A0A0A0]'
            }`}
          >
            Publier
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('codes')}
            className={`flex-1 py-2.5 px-2 text-[11px] font-bold border-b-2 transition-colors flex items-center justify-center space-x-1 whitespace-nowrap ${
              activeTab === 'codes' ? 'border-[#FF2D00] text-[#FF7A00]' : 'border-transparent text-[#A0A0A0]'
            }`}
          >
            <Ticket size={12} />
            <span>Codes ({codeCoupons.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('manage')}
            className={`flex-1 py-2.5 px-2 text-[11px] font-bold border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'manage' ? 'border-[#FF2D00] text-[#FF7A00]' : 'border-transparent text-[#A0A0A0]'
            }`}
          >
            Gérer ({matches.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('vip')}
            className={`flex-1 py-2.5 px-2 text-[11px] font-bold border-b-2 transition-colors flex items-center justify-center space-x-1 whitespace-nowrap ${
              activeTab === 'vip' ? 'border-[#FF2D00] text-[#FF7A00]' : 'border-transparent text-[#A0A0A0]'
            }`}
          >
            <span>VIP</span>
            {vipRequests.filter((r) => r.status === 'pending').length > 0 && (
              <span className="bg-[#FF2D00] text-white text-[9px] font-black px-1.5 py-0.2 rounded-full">
                {vipRequests.filter((r) => r.status === 'pending').length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`flex-1 py-2.5 px-2 text-[11px] font-bold border-b-2 transition-colors flex items-center justify-center space-x-1 whitespace-nowrap ${
              activeTab === 'users' ? 'border-[#FF2D00] text-[#FF7A00]' : 'border-transparent text-[#A0A0A0]'
            }`}
          >
            <Users size={12} />
            <span>Membres ({registeredUsers.length})</span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {(supabaseStatus === 'missing_table' || supabaseStatus === 'error') && (
            <div className="bg-amber-500/10 border border-amber-500/40 rounded-2xl p-3 space-y-2">
              <div className="flex items-start space-x-2">
                <Database size={16} className="text-amber-400 flex-shrink-0 mt-0.5" />
                <div className="text-[11px] text-zinc-200 space-y-1">
                  <p className="font-bold text-amber-300">
                    {supabaseStatus === 'missing_table'
                      ? 'Table Supabase winday_data introuvable'
                      : 'Connexion Supabase interrompue'}
                  </p>
                  <p className="text-zinc-300 leading-relaxed">
                    Toutes les données passent uniquement par votre Supabase. Exécutez ce script
                    dans <span className="font-bold text-white">Supabase → SQL Editor</span> puis
                    cliquez sur Vérifier :
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(SUPABASE_SETUP_SQL);
                    setSqlCopied(true);
                    showToast({
                      title: 'Script SQL copié !',
                      message: 'Collez-le dans Supabase → SQL Editor.',
                      type: 'success',
                    });
                    setTimeout(() => setSqlCopied(false), 2500);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 text-black text-[11px] font-bold flex items-center space-x-1.5 hover:opacity-95"
                >
                  {sqlCopied ? <Check size={13} /> : <Copy size={13} />}
                  <span>{sqlCopied ? 'Script SQL copié !' : 'Copier le script SQL Supabase'}</span>
                </button>
                {onRetrySync && (
                  <button
                    type="button"
                    disabled={isSyncingNow}
                    onClick={async () => {
                      setIsSyncingNow(true);
                      try {
                        await onRetrySync();
                        showToast({
                          title: 'Synchronisation vérifiée',
                          type: 'info',
                          duration: 2500,
                        });
                      } finally {
                        setIsSyncingNow(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-zinc-800 border border-zinc-700 text-white text-[11px] font-bold flex items-center space-x-1.5 hover:border-amber-400 disabled:opacity-50"
                  >
                    <RefreshCw size={12} className={isSyncingNow ? 'animate-spin' : ''} />
                    <span>Vérifier Supabase</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {activeTab === 'add' && (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Type de publication */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPublishType('simple');
                    setFormError(null);
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all flex items-center justify-center space-x-1.5 ${
                    publishType === 'simple'
                      ? 'bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] border-transparent text-white shadow'
                      : 'bg-zinc-900 border-zinc-800 text-[#A0A0A0] hover:text-white'
                  }`}
                >
                  <Plus size={14} />
                  <span>Match Simple</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPublishType('coupon');
                    setFormError(null);
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all flex items-center justify-center space-x-1.5 ${
                    publishType === 'coupon'
                      ? 'bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] border-transparent text-white shadow'
                      : 'bg-zinc-900 border-zinc-800 text-[#A0A0A0] hover:text-white'
                  }`}
                >
                  <Layers size={14} />
                  <span>Pari Combiné ({couponDraftMatches.length})</span>
                </button>
              </div>

              {publishType === 'coupon' && (
                <div className="space-y-3 bg-zinc-900/50 border border-zinc-800 rounded-2xl p-3">
                  <div>
                    <label className="text-[11px] text-[#A0A0A0] block mb-1">Titre du Pari Combiné</label>
                    <input
                      type="text"
                      value={couponTitle}
                      onChange={(e) => setCouponTitle(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#FF2D00] outline-none"
                      placeholder="Ex: Combiné Champions League"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-[#A0A0A0] block mb-1">
                        Code de pari (optionnel)
                      </label>
                      <input
                        type="text"
                        value={couponBookingCode}
                        onChange={(e) => setCouponBookingCode(e.target.value.toUpperCase())}
                        className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2 text-xs font-mono font-bold uppercase focus:border-[#FF7A00] outline-none"
                        placeholder="Ex: XK84P"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-[#A0A0A0] block mb-1">Bookmaker</label>
                      <select
                        value={couponBookmaker}
                        onChange={(e) => setCouponBookmaker(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2 text-xs focus:border-[#FF7A00] outline-none"
                      >
                        {BOOKMAKERS.filter((b) => b !== 'Autre').map((bk) => (
                          <option key={bk} value={bk}>
                            {bk}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Quick import from existing matches */}
                  {pendingImportableMatches.length > 0 && (
                    <div>
                      <label className="text-[10px] text-[#A0A0A0] uppercase font-bold block mb-1.5">
                        Ajouter rapidement un match déjà publié :
                      </label>
                      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                        {pendingImportableMatches.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => handleImportExistingToCoupon(m)}
                            className="text-[10px] bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700 px-2 py-1 rounded-lg flex items-center space-x-1 transition-colors"
                          >
                            <Plus size={11} className="text-[#FF7A00]" />
                            <span>
                              {m.team1} - {m.team2} ({m.points ?? 20} pts)
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Draft Matches inside Combiné */}
                  {couponDraftMatches.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <div className="flex justify-between items-center text-[11px]">
                        <span className="font-bold text-white">
                          Matchs dans le combiné ({couponDraftMatches.length})
                        </span>
                        <span className="text-[#FF7A00] font-bold tabular-nums">
                          Total : {totalCouponPoints} pts · Cote {totalCouponOdds}
                        </span>
                      </div>

                      <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                        {couponDraftMatches.map((m, idx) => (
                          <div
                            key={`${m.team1}-${m.team2}-${idx}`}
                            className="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center space-x-1.5">
                                <span className="text-[10px] text-[#FF7A00] font-bold">#{idx + 1}</span>
                                {m.isLive ? (
                                  <span className="text-[9px] bg-[#FF2D00]/20 text-[#FF2D00] font-bold px-1.5 py-0.5 rounded uppercase">
                                    En direct
                                  </span>
                                ) : (
                                  <span className="text-[9px] bg-zinc-800 text-zinc-300 font-semibold px-1.5 py-0.5 rounded">
                                    Avant-match
                                  </span>
                                )}
                                <span className="text-[10px] text-zinc-400 truncate">{formatSportWithEmoji(m.sport)}</span>
                              </div>
                              <p className="text-xs font-bold text-white truncate mt-0.5">
                                {m.team1} vs {m.team2}
                              </p>
                              <p className="text-[10px] text-[#A0A0A0] truncate">
                                {m.prediction ? (
                                  <>
                                    Prono: <span className="text-white font-semibold">{m.prediction}</span>
                                    {m.score && m.score !== m.prediction && m.score !== 'À venir' && (
                                      <> · {m.isPreMatch ? 'Score exact' : 'Score'}: <span className="text-white font-semibold">{m.score}</span></>
                                    )}
                                  </>
                                ) : (
                                  <>
                                    {m.isPreMatch ? 'Score exact' : 'Score'}: <span className="text-white font-semibold">{m.score}</span>
                                  </>
                                )}{' '}
                                · Cote {m.odds}
                              </p>
                            </div>

                            <div className="flex items-center space-x-1.5 flex-shrink-0">
                              <div className="flex items-center bg-zinc-900 border border-zinc-700 rounded-lg px-1.5 py-1">
                                <input
                                  type="number"
                                  min={0}
                                  value={m.points ?? 0}
                                  onChange={(e) => handleUpdateDraftPoints(idx, e.target.value)}
                                  className="w-10 bg-transparent text-white text-[11px] font-bold text-center outline-none tabular-nums"
                                  title="Points de ce match"
                                />
                                <span className="text-[9px] text-[#FF7A00] font-bold">pts</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveFromCouponDraft(idx)}
                                className="p-1.5 bg-zinc-900 border border-zinc-800 text-red-400 rounded-lg hover:bg-red-500/20"
                                title="Retirer ce match"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Match Editor Card */}
              <div className="space-y-3 bg-zinc-900/30 border border-zinc-800/80 rounded-2xl p-3">
                {publishType === 'coupon' && (
                  <p className="text-[11px] font-bold text-[#FF7A00] uppercase tracking-wider">
                    + Ajouter un match au combiné
                  </p>
                )}

                {/* Timing toggle: Avant-match vs En direct */}
                <div>
                  <label className="text-[11px] text-[#A0A0A0] block mb-1.5">État du match</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setMatchPhase('prematch')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center space-x-1.5 transition-all ${
                        matchPhase === 'prematch'
                          ? 'bg-zinc-800 border-[#FF7A00] text-white'
                          : 'bg-zinc-900 border-zinc-800 text-[#A0A0A0] hover:text-white'
                      }`}
                    >
                      <Clock size={13} className="text-[#FF7A00]" />
                      <span>Avant-match</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMatchPhase('live')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center space-x-1.5 transition-all ${
                        matchPhase === 'live'
                          ? 'bg-[#FF2D00]/20 border-[#FF2D00] text-[#FF2D00]'
                          : 'bg-zinc-900 border-zinc-800 text-[#A0A0A0] hover:text-white'
                      }`}
                    >
                      <Radio size={13} className={matchPhase === 'live' ? 'animate-pulse text-[#FF2D00]' : ''} />
                      <span>En direct</span>
                    </button>
                  </div>
                </div>

                {/* Type de pari: Pronostic Classique vs Score Exact uniquement */}
                <div>
                  <label className="text-[11px] text-[#A0A0A0] block mb-1.5">Type de pronostic</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setBetCategory('classic')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center space-x-1.5 transition-all ${
                        betCategory === 'classic'
                          ? 'bg-zinc-800 border-[#FF7A00] text-white'
                          : 'bg-zinc-900 border-zinc-800 text-[#A0A0A0] hover:text-white'
                      }`}
                    >
                      <Layers size={13} className="text-[#FF7A00]" />
                      <span>Pronostic Classique</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBetCategory('exact')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center space-x-1.5 transition-all ${
                        betCategory === 'exact'
                          ? 'bg-gradient-to-r from-[#FF2D00]/25 to-[#FF7A00]/25 border-[#FF7A00] text-[#FF7A00]'
                          : 'bg-zinc-900 border-zinc-800 text-[#A0A0A0] hover:text-white'
                      }`}
                    >
                      <Target size={13} className="text-[#FF7A00]" />
                      <span>Score Exact uniquement</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-[#A0A0A0] block mb-1">Sport</label>
                    <select
                      value={sport}
                      onChange={(e) => setSport(e.target.value as SportType)}
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#FF2D00] outline-none"
                    >
                      {ALL_SPORTS.map((s) => (
                        <option key={s} value={s}>
                          {formatSportWithEmoji(s)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-[#A0A0A0] block mb-1">Ligue / Compétition</label>
                    <input
                      type="text"
                      value={league}
                      onChange={(e) => setLeague(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#FF2D00] outline-none"
                      placeholder="Ex: Champions League"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-[#A0A0A0] block mb-1">Date</label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#FF2D00] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#A0A0A0] block mb-1">Heure</label>
                    <input
                      type="text"
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#FF2D00] outline-none"
                      placeholder="21:00"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-[#A0A0A0] block mb-1">Équipe 1 (Domicile)</label>
                    <input
                      type="text"
                      value={team1}
                      onChange={(e) => setTeam1(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#FF2D00] outline-none"
                      placeholder="Real Madrid"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#A0A0A0] block mb-1">Équipe 2 (Extérieur)</label>
                    <input
                      type="text"
                      value={team2}
                      onChange={(e) => setTeam2(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#FF2D00] outline-none"
                      placeholder="Manchester City"
                    />
                  </div>
                </div>

                {/* Pronostic & Score exact */}
                {betCategory === 'exact' ? (
                  <div className="bg-[#FF7A00]/10 border border-[#FF7A00]/35 rounded-xl p-2.5 space-y-1.5">
                    <label className="text-[11px] text-[#FF7A00] font-bold flex items-center space-x-1.5">
                      <Target size={12} />
                      <span>Score Exact uniquement</span>
                    </label>
                    <input
                      type="text"
                      value={score}
                      onChange={(e) => setScore(e.target.value)}
                      className="w-full bg-zinc-900 border border-[#FF7A00]/50 text-white rounded-xl p-2.5 text-xs font-bold focus:border-[#FF2D00] outline-none tabular-nums"
                      placeholder="Ex: 2-1, 1-0, 3-2"
                    />
                    {publishType === 'simple' && (
                      <p className="text-[10px] text-zinc-300">
                        Ce match apparaîtra dans le carrousel <span className="text-[#FF7A00] font-bold">Scores Exacts</span> sur l'accueil.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-[#A0A0A0] block mb-1">
                        Pronostic {matchPhase === 'prematch' ? '(Avant-match)' : ''}
                      </label>
                      <input
                        type="text"
                        value={prediction}
                        onChange={(e) => setPrediction(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#FF2D00] outline-none"
                        placeholder="Ex: V1, 1X, +2.5 Buts"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-[#A0A0A0] block mb-1">
                        {matchPhase === 'prematch' ? 'Score exact (optionnel)' : 'Score en direct'}
                      </label>
                      <input
                        type="text"
                        value={score}
                        onChange={(e) => setScore(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#FF2D00] outline-none"
                        placeholder={matchPhase === 'prematch' ? 'Ex: 2-1, 1-0, 3-1' : 'Ex: 1-0'}
                      />
                    </div>
                  </div>
                )}

                {/* Cote, Points, Confiance */}
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-[#A0A0A0] block mb-1">Cote</label>
                    <input
                      type="text"
                      value={odds}
                      onChange={(e) => setOdds(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#FF2D00] outline-none tabular-nums"
                      placeholder="1.85"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#FF7A00] font-semibold block mb-1">Points</label>
                    <input
                      type="number"
                      min={0}
                      value={points}
                      onChange={(e) => setPoints(e.target.value)}
                      className="w-full bg-zinc-900 border border-[#FF7A00]/50 text-white rounded-xl p-2.5 text-xs focus:border-[#FF2D00] outline-none tabular-nums font-bold"
                      placeholder="20"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#A0A0A0] block mb-1">Confiance %</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={confidence}
                      onChange={(e) => setConfidence(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#FF2D00] outline-none tabular-nums"
                      placeholder="90"
                    />
                  </div>
                </div>

                <div className="flex items-center space-x-3 bg-zinc-900/60 p-2.5 rounded-xl border border-zinc-800">
                  <input
                    type="checkbox"
                    id="isVip"
                    checked={isVip}
                    onChange={(e) => setIsVip(e.target.checked)}
                    className="w-4 h-4 accent-[#FF2D00] rounded cursor-pointer"
                  />
                  <label htmlFor="isVip" className="text-xs text-white font-medium cursor-pointer">
                    🔒 Réservé aux abonnés VIP
                  </label>
                </div>

                {publishType === 'coupon' && (
                  <button
                    type="button"
                    onClick={handleAddToCouponDraft}
                    className="w-full py-2.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-white text-xs font-bold rounded-xl transition-all flex items-center justify-center space-x-1.5"
                  >
                    <Plus size={15} className="text-[#FF7A00]" />
                    <span>Ajouter ce match au combiné</span>
                  </button>
                )}
              </div>

              {/* Combined Total Summary */}
              {publishType === 'coupon' && (
                <div className="bg-gradient-to-r from-[#FF2D00]/15 to-[#FF7A00]/15 border border-[#FF7A00]/40 rounded-2xl p-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Award size={18} className="text-[#FF7A00]" />
                    <div>
                      <p className="text-[10px] text-zinc-300 uppercase font-bold">Total Combiné</p>
                      <p className="text-xs text-white font-bold tabular-nums">
                        {couponDraftMatches.length} match{couponDraftMatches.length > 1 ? 's' : ''} sélectionné
                        {couponDraftMatches.length > 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="text-sm font-black text-[#FF7A00]">
                      {totalCouponPoints} pts
                    </p>
                    <p className="text-[11px] text-zinc-300 font-semibold">
                      Cote Totale : {totalCouponOdds}
                    </p>
                  </div>
                </div>
              )}

              {formError && (
                <p className="text-xs text-[#FF2D00] bg-[#FF2D00]/10 border border-[#FF2D00]/30 rounded-xl px-3 py-2 font-medium">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold rounded-xl shadow-lg shadow-[#FF2D00]/30 hover:opacity-95 disabled:opacity-60 transition-all flex items-center justify-center space-x-2"
              >
                <Plus size={16} />
                <span>
                  {isSubmitting
                    ? 'Envoi vers Supabase...'
                    : publishType === 'simple'
                    ? 'Publier le Pronostic & Notifier'
                    : `Publier le Combiné (${
                        couponDraftMatches.length + (team1.trim() && team2.trim() ? 1 : 0)
                      } matchs · ${
                        totalCouponPoints + (team1.trim() && team2.trim() ? Number(points) || 0 : 0)
                      } pts)`}
                </span>
              </button>
            </form>
          )}

          {activeTab === 'codes' && (
            <div className="space-y-4">
              <form
                onSubmit={handlePublishCodeCoupon}
                className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-3.5 space-y-3"
              >
                <div className="flex items-center space-x-2">
                  <div className="p-2 rounded-xl bg-gradient-to-r from-[#FF2D00]/20 to-[#FF7A00]/20 text-[#FF7A00]">
                    <Ticket size={16} />
                  </div>
                  <div>
                    <h3 className="text-xs font-black text-white">
                      Publier un Coupon & Code de Pari
                    </h3>
                    <p className="text-[10px] text-[#A0A0A0]">
                      Les utilisateurs pourront copier le code en un clic
                    </p>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] text-[#FF7A00] font-bold block mb-1">
                    Code de Pari *
                  </label>
                  <input
                    type="text"
                    value={codeValue}
                    onChange={(e) => setCodeValue(e.target.value.toUpperCase())}
                    className="w-full bg-zinc-950 border border-[#FF7A00]/60 text-white rounded-xl p-3 text-base font-mono font-black tracking-widest uppercase focus:border-[#FF2D00] outline-none"
                    placeholder="EX: X8K4P"
                    required
                  />
                </div>

                <div>
                  <label className="text-[11px] text-[#A0A0A0] block mb-1.5">
                    Bookmaker / Plateforme
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {BOOKMAKERS.map((bk) => (
                      <button
                        key={bk}
                        type="button"
                        onClick={() => setCodeBookmaker(bk)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all ${
                          codeBookmaker === bk
                            ? 'bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] border-transparent text-white shadow'
                            : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-zinc-500'
                        }`}
                      >
                        {bk}
                      </button>
                    ))}
                  </div>
                  {codeBookmaker === 'Autre' && (
                    <input
                      type="text"
                      value={codeCustomBookmaker}
                      onChange={(e) => setCodeCustomBookmaker(e.target.value)}
                      className="mt-2 w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2 text-xs focus:border-[#FF2D00] outline-none"
                      placeholder="Nom du bookmaker..."
                    />
                  )}
                </div>

                <div>
                  <label className="text-[11px] text-[#A0A0A0] block mb-1">Titre du Coupon</label>
                  <input
                    type="text"
                    value={codeTitle}
                    onChange={(e) => setCodeTitle(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#FF2D00] outline-none"
                    placeholder="Ex: Coupon Code VIP Cote 10+"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-[#A0A0A0] block mb-1">Date</label>
                    <input
                      type="date"
                      value={codeDate}
                      onChange={(e) => setCodeDate(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2 text-xs focus:border-[#FF2D00] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#A0A0A0] block mb-1">Cote (opt.)</label>
                    <input
                      type="text"
                      value={codeOdds}
                      onChange={(e) => setCodeOdds(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2 text-xs tabular-nums focus:border-[#FF2D00] outline-none"
                      placeholder="Ex: 12.50"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#FF7A00] font-semibold block mb-1">
                      Points
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={codePoints}
                      onChange={(e) => setCodePoints(e.target.value)}
                      className="w-full bg-zinc-900 border border-[#FF7A00]/50 text-white rounded-xl p-2 text-xs font-bold tabular-nums focus:border-[#FF2D00] outline-none"
                      placeholder="30"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] text-[#A0A0A0] block mb-1">
                    Notes / Instructions (optionnel)
                  </label>
                  <input
                    type="text"
                    value={codeDescription}
                    onChange={(e) => setCodeDescription(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#FF2D00] outline-none"
                    placeholder="Ex: 5 sélections · Valable avant 20h00"
                  />
                </div>

                <div className="flex items-center space-x-3 bg-zinc-900/70 p-2.5 rounded-xl border border-zinc-800">
                  <input
                    type="checkbox"
                    id="codeIsVip"
                    checked={codeIsVip}
                    onChange={(e) => setCodeIsVip(e.target.checked)}
                    className="w-4 h-4 accent-[#FF2D00] rounded cursor-pointer"
                  />
                  <label htmlFor="codeIsVip" className="text-xs text-white font-medium cursor-pointer">
                    🔒 Code réservé aux abonnés VIP
                  </label>
                </div>

                {codeFormError && (
                  <p className="text-xs text-[#FF2D00] bg-[#FF2D00]/10 border border-[#FF2D00]/30 rounded-xl px-3 py-2 font-medium">
                    {codeFormError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold rounded-xl shadow-lg shadow-[#FF2D00]/30 hover:opacity-95 disabled:opacity-60 transition-all flex items-center justify-center space-x-2"
                >
                  <Plus size={16} />
                  <span>
                    {isSubmitting ? 'Publication sur Supabase...' : 'Publier le Code de Pari'}
                  </span>
                </button>
              </form>

              {/* Liste des coupons codes publiés */}
              <div className="space-y-2.5">
                <h4 className="text-[11px] font-bold text-[#A0A0A0] uppercase tracking-wider">
                  Codes de Pari Publiés ({codeCoupons.length})
                </h4>
                {codeCoupons.length === 0 ? (
                  <p className="text-center text-xs text-[#A0A0A0] py-6 bg-zinc-900/40 rounded-2xl border border-zinc-800/70">
                    Aucun code de pari publié pour le moment.
                  </p>
                ) : (
                  codeCoupons.map((c) => {
                    const isCopied = copiedCodeId === c.id;
                    return (
                      <div
                        key={c.id}
                        className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center flex-wrap gap-1.5">
                            {c.bookmaker && (
                              <span className="text-[10px] bg-[#FF7A00]/20 border border-[#FF7A00]/40 text-[#FF7A00] font-black px-2 py-0.5 rounded-md">
                                {c.bookmaker}
                              </span>
                            )}
                            {c.isVip && (
                              <span className="text-[10px] bg-amber-500/20 text-amber-400 font-bold px-1.5 py-0.5 rounded">
                                VIP
                              </span>
                            )}
                            <span className="text-[10px] text-zinc-400 tabular-nums">
                              Coupon Nº{getCouponNumber(c)}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-white truncate mt-1">{c.title}</p>
                          {c.bookingCode && (
                            <p className="text-sm font-mono font-black text-[#FF7A00] tracking-wider mt-0.5">
                              {c.bookingCode}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center space-x-1.5 flex-shrink-0">
                          {c.bookingCode && (
                            <button
                              type="button"
                              onClick={async () => {
                                await copyToClipboard(c.bookingCode!);
                                setCopiedCodeId(c.id);
                                showToast({
                                  title: 'Code copié !',
                                  message: c.bookingCode,
                                  type: 'success',
                                  duration: 2400,
                                });
                                setTimeout(() => setCopiedCodeId(null), 2000);
                              }}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center space-x-1 transition-colors ${
                                isCopied
                                  ? 'bg-[#00C853] text-white'
                                  : 'bg-zinc-800 border border-zinc-700 text-white hover:border-[#FF7A00]'
                              }`}
                            >
                              {isCopied ? <Check size={12} /> : <Copy size={12} />}
                              <span>{isCopied ? 'Copié' : 'Copier'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteCoupon(c.id)}
                            className="p-1.5 bg-zinc-800 border border-zinc-700 text-red-400 rounded-lg hover:bg-red-500/20"
                            title="Supprimer ce coupon"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {activeTab === 'manage' && (
            <div className="space-y-3">
              <div className="bg-zinc-900/90 border border-[#FF7A00]/35 rounded-2xl p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-white">
                    Publication Automatique · BeSoccer
                  </p>
                  <p className="text-[10px] text-zinc-400">
                    {matches.filter((m) => m.isAuto || m.id.startsWith('auto_')).length} match(s) auto-analysés (aujourd’hui & jours à venir)
                  </p>
                </div>
                {onTriggerAutoSync && (
                  <button
                    type="button"
                    disabled={isAutoSyncing}
                    onClick={() => void onTriggerAutoSync()}
                    className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-[11px] font-bold flex items-center space-x-1.5 flex-shrink-0 disabled:opacity-60 shadow"
                  >
                    <RefreshCw size={12} className={isAutoSyncing ? 'animate-spin' : ''} />
                    <span>{isAutoSyncing ? 'Analyse...' : 'Synchroniser'}</span>
                  </button>
                )}
              </div>

              {matches.length === 0 ? (
                <p className="text-center text-xs text-[#A0A0A0] py-8">Aucun match publié pour le moment.</p>
              ) : (
                matches.map((m) => {
                  const timing = computeMatchTimingState(m, manageNowMs, liveFeed);
                  return (
                  <div key={m.id} className="bg-zinc-900 border border-zinc-800 p-3 rounded-2xl space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center flex-wrap gap-1.5">
                          {(m.isAuto || m.id.startsWith('auto_')) && (
                            <span className="text-[10px] bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold px-1.5 py-0.5 rounded uppercase">
                              Auto
                            </span>
                          )}
                          <span className="text-[10px] bg-zinc-800 text-[#FF7A00] font-bold px-1.5 py-0.5 rounded">
                            {formatSportWithEmoji(m.sport)} · {m.league}
                          </span>
                          <span className="text-[10px] bg-zinc-950 border border-zinc-700 text-zinc-300 font-bold px-1.5 py-0.5 rounded tabular-nums">
                            Nº{getMatchBetNumber(m)}
                          </span>
                          {isExactScoreMatch(m) && (
                            <span className="text-[10px] bg-[#FF7A00]/20 border border-[#FF7A00]/40 text-[#FF7A00] font-bold px-1.5 py-0.5 rounded uppercase">
                              Score Exact
                            </span>
                          )}
                          {m.isVip && (
                            <span className="text-[10px] bg-amber-500/20 text-amber-400 font-bold px-1.5 py-0.5 rounded">
                              VIP
                            </span>
                          )}
                          {(m.status === 'won' || m.status === 'lost') && (
                            <span className="text-[10px] bg-zinc-800 border border-zinc-600 text-white font-bold px-1.5 py-0.5 rounded uppercase">
                              Fin
                            </span>
                          )}
                          {timing.isHalfTime && m.status === 'pending' && (
                            <span className="text-[10px] bg-amber-500/20 border border-amber-500/50 text-amber-300 font-black px-1.5 py-0.5 rounded inline-flex items-center space-x-1">
                              <PauseCircle size={10} />
                              <span>Half-time</span>
                            </span>
                          )}
                          {timing.isLiveNow && !timing.isHalfTime && m.status === 'pending' && (
                            <span className="text-[10px] bg-[#FF2D00]/20 text-[#FF2D00] font-bold px-1.5 py-0.5 rounded inline-flex items-center space-x-1 tabular-nums">
                              <Radio size={10} className="animate-pulse" />
                              <span>EN DIRECT · {timing.displayClock}</span>
                            </span>
                          )}
                          {!timing.isLiveNow && m.status === 'pending' && (
                            <span className="text-[10px] bg-zinc-800 text-zinc-300 font-semibold px-1.5 py-0.5 rounded tabular-nums">
                              Avant-match · {timing.displayClock}
                            </span>
                          )}
                        </div>

                        <p className="text-xs font-bold text-white mt-1">
                          {m.team1} vs {m.team2}
                        </p>

                        <p className="text-[10px] text-[#A0A0A0] tabular-nums">
                          {m.prediction ? `Prono: ${m.prediction} · ` : ''}
                          {m.isPreMatch && m.status === 'pending' ? 'Score exact' : 'Score'}: {timing.liveScore || m.score} | Cote: {m.odds}
                          {m.points !== undefined ? ` | ${m.points} pts` : ''} |{' '}
                          <span className="uppercase font-semibold text-white">
                            {m.status === 'won' ? 'GAGNÉ' : m.status === 'lost' ? 'PERDU' : m.status}
                          </span>
                          {(m.status === 'won' || m.status === 'lost') && m.resolvedDate && m.resolvedTime
                            ? ` (${m.resolvedDate} • ${m.resolvedTime})`
                            : ''}
                        </p>
                      </div>

                      <div className="flex items-center space-x-1 flex-shrink-0">
                        {m.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => onToggleMatchLive(m.id)}
                            className={`p-1.5 rounded-lg border text-xs font-bold transition-all ${
                              m.isLive
                                ? 'bg-[#FF2D00] border-[#FF2D00] text-white'
                                : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:border-[#FF2D00]'
                            }`}
                            title={m.isLive ? 'Retirer En direct' : 'Passer En direct'}
                          >
                            <Radio size={15} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingScoreId(editingScoreId === m.id ? null : m.id);
                            setEditingScoreVal(m.score);
                          }}
                          className="p-1.5 rounded-lg border bg-zinc-800 border-zinc-700 text-zinc-300 hover:text-white"
                          title="Modifier le score"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateMatchStatus(m.id, 'won')}
                          className={`p-1.5 rounded-lg border text-xs font-bold transition-all ${
                            m.status === 'won'
                              ? 'bg-[#00C853] border-[#00C853] text-white'
                              : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-[#00C853]/20'
                          }`}
                          title="Marquer comme Gagné"
                        >
                          <CheckCircle size={15} className={m.status === 'won' ? 'text-white' : 'text-[#00C853]'} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateMatchStatus(m.id, 'lost')}
                          className={`p-1.5 rounded-lg border text-xs font-bold transition-all ${
                            m.status === 'lost'
                              ? 'bg-[#FF2D00] border-[#FF2D00] text-white'
                              : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-[#FF2D00]/20'
                          }`}
                          title="Marquer comme Perdu"
                        >
                          <XCircle size={15} className={m.status === 'lost' ? 'text-white' : 'text-[#FF2D00]'} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMatch(m.id)}
                          className="p-1.5 bg-zinc-800 border border-zinc-700 text-red-400 rounded-lg hover:bg-red-500/20 transition-all"
                          title="Supprimer"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>

                    {editingScoreId === m.id && (
                      <div className="flex items-center space-x-2 pt-1 border-t border-zinc-800">
                        <input
                          type="text"
                          value={editingScoreVal}
                          onChange={(e) => setEditingScoreVal(e.target.value)}
                          placeholder="Nouveau score (ex: 2-1)"
                          className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#FF2D00]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editingScoreVal.trim()) {
                              onUpdateMatchScore(m.id, editingScoreVal.trim());
                            }
                            setEditingScoreId(null);
                          }}
                          className="px-2.5 py-1.5 bg-[#00C853] text-white rounded-lg text-xs font-bold flex items-center space-x-1"
                        >
                          <Check size={13} />
                          <span>OK</span>
                        </button>
                      </div>
                    )}
                  </div>
                  );
                })
              )}

              {coupons.length > 0 && (
                <div className="pt-3 border-t border-zinc-800 space-y-2.5">
                  <h4 className="text-[11px] font-bold text-[#A0A0A0] uppercase tracking-wider">
                    Paris Combinés ({coupons.length})
                  </h4>
                  {coupons.map((c) => {
                    const couponPts =
                      c.totalPoints ??
                      c.matches.reduce((sum, m) => sum + (Number(m.points) || 0), 0);
                    return (
                      <div
                        key={c.id}
                        className="bg-zinc-900 border border-zinc-800 p-3 rounded-2xl flex items-center justify-between"
                      >
                        <div>
                          <div className="flex items-center space-x-1.5 flex-wrap gap-y-1">
                            <p className="text-xs font-bold text-white">{c.title}</p>
                            <span className="text-[10px] bg-zinc-950 border border-zinc-700 text-[#FF7A00] font-bold px-1.5 py-0.5 rounded tabular-nums">
                              Coupon Nº{getCouponNumber(c)}
                            </span>
                          </div>
                          <p className="text-[10px] text-[#A0A0A0] tabular-nums mt-0.5">
                            {c.matches.length} match(s) · Total: <span className="text-[#FF7A00] font-bold">{couponPts} pts</span> · Cote totale: {c.totalOdds}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteCoupon(c.id)}
                          className="p-1.5 bg-zinc-800 border border-zinc-700 text-red-400 rounded-lg hover:bg-red-500/20 transition-all"
                          title="Supprimer le coupon"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'vip' && (
            <div className="space-y-3">
              {vipRequests.length === 0 ? (
                <div className="text-center py-10 space-y-2">
                  <Crown size={32} className="mx-auto text-zinc-600" />
                  <p className="text-xs font-bold text-white">Aucune demande VIP reçue</p>
                  <p className="text-[11px] text-[#A0A0A0]">
                    Les captures de paiement envoyées par les utilisateurs apparaîtront ici.
                  </p>
                </div>
              ) : (
                vipRequests.map((req) => (
                  <div
                    key={req.id}
                    className={`bg-zinc-900 border rounded-2xl p-3.5 space-y-3 ${
                      req.status === 'pending'
                        ? 'border-amber-500/50'
                        : req.status === 'approved'
                        ? 'border-[#00C853]/50'
                        : 'border-[#FF2D00]/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="text-xs font-bold text-white">{req.userName || 'Utilisateur'}</span>
                          <span
                            className={`text-[9px] font-bold px-2 py-0.5 rounded-full uppercase ${
                              req.status === 'pending'
                                ? 'bg-amber-500/20 text-amber-300'
                                : req.status === 'approved'
                                ? 'bg-[#00C853]/20 text-[#00C853]'
                                : 'bg-[#FF2D00]/20 text-[#FF2D00]'
                            }`}
                          >
                            {req.status === 'pending'
                              ? 'En vérification'
                              : req.status === 'approved'
                              ? 'Approuvé VIP'
                              : 'Refusé'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#FF7A00] font-bold mt-0.5 tabular-nums">
                          Pass {req.plan} · {req.amount} · {req.provider}
                        </p>
                        <p className="text-[10px] text-[#A0A0A0] tabular-nums">
                          N° paiement : {req.paymentPhone} · WhatsApp : {req.userWhatsapp || '-'}
                        </p>
                        <p className="text-[10px] text-zinc-500 tabular-nums">Envoyé le {req.submittedAt}</p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteVipRequest(req.id)}
                        className="p-1.5 bg-zinc-800 border border-zinc-700 text-red-400 rounded-lg hover:bg-red-500/20"
                        title="Supprimer cette preuve"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    {/* Stored Screenshot Proofs */}
                    {req.screenshots.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] text-zinc-400 font-semibold">
                          Preuve(s) envoyée(s) ({req.screenshots.length}) — cliquez pour agrandir :
                        </p>
                        <div className="grid grid-cols-3 gap-2">
                          {req.screenshots.map((src, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setZoomedPhoto(src)}
                              className="relative group rounded-xl overflow-hidden border border-zinc-700 hover:border-[#FF7A00] transition-colors"
                            >
                              <img
                                src={src}
                                alt={`Capture paiement ${idx + 1}`}
                                className="w-full h-24 object-cover"
                              />
                              <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                <ZoomIn size={16} className="text-white" />
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onApproveVipRequest(req.id)}
                        disabled={req.status === 'approved'}
                        className="py-2 px-3 rounded-xl text-xs font-bold bg-[#00C853] hover:opacity-95 disabled:opacity-50 text-white flex items-center justify-center space-x-1.5 transition-all"
                      >
                        <CheckCircle size={14} />
                        <span>{req.status === 'approved' ? 'VIP Approuvé' : 'Approuver VIP'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectVipRequest(req.id)}
                        disabled={req.status === 'rejected'}
                        className="py-2 px-3 rounded-xl text-xs font-bold bg-[#FF2D00]/20 border border-[#FF2D00]/50 text-[#FF2D00] hover:bg-[#FF2D00] hover:text-white disabled:opacity-50 flex items-center justify-center space-x-1.5 transition-all"
                      >
                        <XCircle size={14} />
                        <span>{req.status === 'rejected' ? 'Refusé' : 'Refuser'}</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'users' && (
            <div className="space-y-3">
              {/* Summary stats */}
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 text-center">
                  <span className="text-[10px] text-[#A0A0A0] block">Total</span>
                  <span className="text-sm font-black text-white tabular-nums">
                    {registeredUsers.length}
                  </span>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 text-center">
                  <span className="text-[10px] text-[#A0A0A0] block">Inscrits / Conn.</span>
                  <span className="text-sm font-black text-[#FF7A00] tabular-nums">
                    {registeredUsers.filter((u) => u.authType !== 'demo').length}
                  </span>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 text-center">
                  <span className="text-[10px] text-[#A0A0A0] block">Comptes VIP</span>
                  <span className="text-sm font-black text-[#00C853] tabular-nums">
                    {registeredUsers.filter((u) => u.isVip).length}
                  </span>
                </div>
              </div>

              {registeredUsers.length > 0 && (
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Rechercher un membre (nom, numéro, pays)..."
                  className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl px-3 py-2 text-xs focus:border-[#FF2D00] outline-none"
                />
              )}

              {(() => {
                const q = userSearch.trim().toLowerCase();
                const filteredUsers = registeredUsers.filter(
                  (u) =>
                    !q ||
                    u.name.toLowerCase().includes(q) ||
                    u.whatsapp.toLowerCase().includes(q) ||
                    (u.country || '').toLowerCase().includes(q)
                );

                if (filteredUsers.length === 0) {
                  return (
                    <div className="text-center py-10 space-y-2">
                      <Users size={32} className="mx-auto text-zinc-600" />
                      <p className="text-xs font-bold text-white">
                        {registeredUsers.length === 0
                          ? 'Aucun utilisateur enregistré pour le moment'
                          : 'Aucun membre ne correspond à cette recherche'}
                      </p>
                      <p className="text-[11px] text-[#A0A0A0]">
                        Toutes les inscriptions et connexions apparaîtront automatiquement ici.
                      </p>
                    </div>
                  );
                }

                return filteredUsers.map((member) => (
                  <div
                    key={member.id}
                    className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3 flex items-start justify-between gap-2"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center flex-wrap gap-1.5">
                        <span className="text-xs font-bold text-white flex items-center space-x-1">
                          <UserCheck size={13} className="text-[#FF7A00] flex-shrink-0" />
                          <span className="truncate">{member.name}</span>
                        </span>
                        <span
                          className={`text-[9px] font-bold px-2 py-0.5 rounded-full uppercase ${
                            member.authType === 'signup'
                              ? 'bg-[#00C853]/20 text-[#00C853]'
                              : member.authType === 'login'
                              ? 'bg-[#FF7A00]/20 text-[#FF7A00]'
                              : 'bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          {member.authType === 'signup'
                            ? 'Inscrit'
                            : member.authType === 'login'
                            ? 'Connecté'
                            : 'Démo'}
                        </span>
                        {member.isVip && (
                          <span className="text-[9px] font-black bg-gradient-to-r from-amber-400 to-[#FF7A00] text-black px-2 py-0.5 rounded-full uppercase inline-flex items-center space-x-0.5">
                            <Crown size={9} className="fill-black" />
                            <span>VIP {member.plan || ''}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-300 tabular-nums">
                        <span className="inline-flex items-center space-x-1">
                          <Phone size={11} className="text-[#A0A0A0]" />
                          <span>{member.whatsapp}</span>
                        </span>
                        {member.country && (
                          <span className="inline-flex items-center space-x-1 text-[#A0A0A0]">
                            <Globe size={11} />
                            <span>
                              {member.countryCode ? `${member.countryCode} · ` : ''}
                              {member.country}
                            </span>
                          </span>
                        )}
                      </div>

                      <p className="text-[10px] text-zinc-500 tabular-nums">
                        Dernière connexion : {member.lastLoginAt} · {member.loginCount} visite
                        {member.loginCount > 1 ? 's' : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteRegisteredUser(member.id)}
                      className="p-1.5 bg-zinc-800 border border-zinc-700 text-red-400 rounded-lg hover:bg-red-500/20 flex-shrink-0"
                      title="Supprimer ce membre"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ));
              })()}
            </div>
          )}
        </div>
      </div>

      {/* Lightbox for inspecting payment screenshot */}
      {zoomedPhoto && (
        <div
          onClick={() => setZoomedPhoto(null)}
          className="fixed inset-0 bg-black/95 z-[60] flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setZoomedPhoto(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-zinc-800 text-white hover:bg-[#FF2D00]"
          >
            <X size={20} />
          </button>
          <img
            src={zoomedPhoto}
            alt="Preuve de paiement agrandie"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[85vh] object-contain rounded-2xl border border-zinc-700 shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
