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
  Pencil,
  Check,
  Users,
  Phone,
  Globe,
  UserCheck,
  Copy,
  RefreshCw,
  Database,
  Target,
  PauseCircle,
  BadgeCheck,
} from 'lucide-react';
import {
  Match,
  ALL_SPORTS,
  SportType,
  RegisteredUserRecord,
  formatSportWithEmoji,
  getMatchBetNumber,
  isExactScoreMatch,
} from '../types';
import { SUPABASE_SETUP_SQL, SupabaseSyncStatus, RemoteMutationResult } from '../db/remoteDb';
import { useToast } from './ToastProvider';
import { LiveFeedMatch, computeMatchTimingState } from '../utils/liveMatchSync';
import { useSharedNowMs } from './MatchCountdown';

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  matches: Match[];
  registeredUsers: RegisteredUserRecord[];
  liveFeed?: LiveFeedMatch[];
  supabaseStatus?: SupabaseSyncStatus;
  onRetrySync?: () => Promise<void>;
  isAutoSyncing?: boolean;
  onTriggerAutoSync?: () => Promise<{ addedCount: number; updatedCount: number }>;
  onAddMatch: (match: Omit<Match, 'id' | 'status'>) => Promise<RemoteMutationResult>;
  onUpdateMatchStatus: (matchId: string, status: 'pending' | 'won' | 'lost') => void;
  onToggleMatchLive: (matchId: string) => void;
  onUpdateMatchScore: (matchId: string, newScore: string) => void;
  onDeleteMatch: (matchId: string) => void;
  onDeleteRegisteredUser: (userId: string) => void;
  onToggleVerifiedPlayer?: (
    userId: string,
    verified: boolean,
    playerName?: string,
    playerClub?: string
  ) => void;
}

export function AdminModal({
  isOpen,
  onClose,
  matches,
  registeredUsers,
  liveFeed,
  supabaseStatus = 'connected',
  onRetrySync,
  isAutoSyncing = false,
  onTriggerAutoSync,
  onAddMatch,
  onUpdateMatchStatus,
  onToggleMatchLive,
  onUpdateMatchScore,
  onDeleteMatch,
  onDeleteRegisteredUser,
  onToggleVerifiedPlayer,
}: AdminModalProps) {
  const [activeTab, setActiveTab] = useState<'add' | 'manage' | 'users'>('add');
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

  const [formError, setFormError] = useState<string | null>(null);

  // Manage tab inline score editing
  const [editingScoreId, setEditingScoreId] = useState<string | null>(null);
  const [editingScoreVal, setEditingScoreVal] = useState('');

  const manageNowMs = useSharedNowMs(isOpen && activeTab === 'manage');

  if (!isOpen) return null;

  const buildCurrentMatchPayload = (): Omit<Match, 'id' | 'status'> => {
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
      isVip: false,
      isLive: matchPhase === 'live',
      isPreMatch: matchPhase === 'prematch',
      isExactScore: isExactOnly,
      sport,
      isCarousel: !isExactOnly,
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);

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
  };

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <div className="bg-[#141414] border border-zinc-800 w-full max-w-lg rounded-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-4 border-b border-zinc-800 flex justify-between items-center bg-[#1A1A1A]">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white">
              <ShieldAlert size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Espace Admin WeScore</h2>
              <p className="text-[10px] text-[#A0A0A0]">
                Pronostics avant-match & direct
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
              activeTab === 'add' ? 'border-[#0EA5E9] text-[#38BDF8]' : 'border-transparent text-[#A0A0A0]'
            }`}
          >
            Publier
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('manage')}
            className={`flex-1 py-2.5 px-2 text-[11px] font-bold border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'manage' ? 'border-[#0EA5E9] text-[#38BDF8]' : 'border-transparent text-[#A0A0A0]'
            }`}
          >
            Gérer ({matches.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`flex-1 py-2.5 px-2 text-[11px] font-bold border-b-2 transition-colors flex items-center justify-center space-x-1 whitespace-nowrap ${
              activeTab === 'users' ? 'border-[#0EA5E9] text-[#38BDF8]' : 'border-transparent text-[#A0A0A0]'
            }`}
          >
            <Users size={12} />
            <span>Membres ({registeredUsers.length})</span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {(supabaseStatus === 'sqlite_fallback' ||
            supabaseStatus === 'missing_table' ||
            supabaseStatus === 'error') && (
            <div
              className={`rounded-2xl p-3 space-y-2 border ${
                supabaseStatus === 'sqlite_fallback'
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : 'bg-amber-500/10 border-amber-500/40'
              }`}
            >
              <div className="flex items-start space-x-2">
                <Database
                  size={16}
                  className={`flex-shrink-0 mt-0.5 ${
                    supabaseStatus === 'sqlite_fallback' ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                />
                <div className="text-[11px] text-zinc-200 space-y-1">
                  <p
                    className={`font-bold ${
                      supabaseStatus === 'sqlite_fallback' ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {supabaseStatus === 'sqlite_fallback'
                      ? 'Base de secours SQLite active'
                      : supabaseStatus === 'missing_table'
                      ? 'Table Supabase winday_data introuvable'
                      : 'Connexion Supabase interrompue'}
                  </p>
                  <p className="text-zinc-300 leading-relaxed">
                    {supabaseStatus === 'sqlite_fallback' ? (
                      <>
                        Supabase est hors ligne ou non configuré : toutes vos données sont
                        enregistrées automatiquement dans <span className="font-bold text-white">SQLite</span>.
                        Dès que Supabase est prêt, cliquez sur Vérifier :
                      </>
                    ) : (
                      <>
                        Exécutez ce script dans <span className="font-bold text-white">Supabase → SQL Editor</span> puis
                        cliquez sur Vérifier :
                      </>
                    )}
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
              {/* Match Editor Card */}
              <div className="space-y-3 bg-zinc-900/30 border border-zinc-800/80 rounded-2xl p-3">

                {/* Timing toggle: Avant-match vs En direct */}
                <div>
                  <label className="text-[11px] text-[#A0A0A0] block mb-1.5">État du match</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setMatchPhase('prematch')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center space-x-1.5 transition-all ${
                        matchPhase === 'prematch'
                          ? 'bg-zinc-800 border-[#38BDF8] text-white'
                          : 'bg-zinc-900 border-zinc-800 text-[#A0A0A0] hover:text-white'
                      }`}
                    >
                      <Clock size={13} className="text-[#38BDF8]" />
                      <span>Avant-match</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMatchPhase('live')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center space-x-1.5 transition-all ${
                        matchPhase === 'live'
                          ? 'bg-[#0EA5E9]/20 border-[#38BDF8] text-[#38BDF8]'
                          : 'bg-zinc-900 border-zinc-800 text-[#A0A0A0] hover:text-white'
                      }`}
                    >
                      <Radio size={13} className={matchPhase === 'live' ? 'animate-pulse text-[#38BDF8]' : ''} />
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
                          ? 'bg-zinc-800 border-[#38BDF8] text-white'
                          : 'bg-zinc-900 border-zinc-800 text-[#A0A0A0] hover:text-white'
                      }`}
                    >
                      <Layers size={13} className="text-[#38BDF8]" />
                      <span>Pronostic Classique</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBetCategory('exact')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center space-x-1.5 transition-all ${
                        betCategory === 'exact'
                          ? 'bg-gradient-to-r from-[#0284C7]/25 to-[#38BDF8]/25 border-[#38BDF8] text-[#7DD3FC]'
                          : 'bg-zinc-900 border-zinc-800 text-[#A0A0A0] hover:text-white'
                      }`}
                    >
                      <Target size={13} className="text-[#38BDF8]" />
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
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#38BDF8] outline-none"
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
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#38BDF8] outline-none"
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
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#38BDF8] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#A0A0A0] block mb-1">Heure</label>
                    <input
                      type="text"
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#38BDF8] outline-none"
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
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#38BDF8] outline-none"
                      placeholder="Real Madrid"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#A0A0A0] block mb-1">Équipe 2 (Extérieur)</label>
                    <input
                      type="text"
                      value={team2}
                      onChange={(e) => setTeam2(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#38BDF8] outline-none"
                      placeholder="Manchester City"
                    />
                  </div>
                </div>

                {/* Pronostic & Score exact */}
                {betCategory === 'exact' ? (
                  <div className="bg-[#38BDF8]/10 border border-[#38BDF8]/35 rounded-xl p-2.5 space-y-1.5">
                    <label className="text-[11px] text-[#38BDF8] font-bold flex items-center space-x-1.5">
                      <Target size={12} />
                      <span>Score Exact uniquement</span>
                    </label>
                    <input
                      type="text"
                      value={score}
                      onChange={(e) => setScore(e.target.value)}
                      className="w-full bg-zinc-900 border border-[#38BDF8]/50 text-white rounded-xl p-2.5 text-xs font-bold focus:border-[#38BDF8] outline-none tabular-nums"
                      placeholder="Ex: 2-1, 1-0, 3-2"
                    />
                    <p className="text-[10px] text-zinc-300">
                      Ce match apparaîtra dans le carrousel <span className="text-[#38BDF8] font-bold">Scores Exacts</span> sur l'accueil.
                    </p>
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
                        className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#38BDF8] outline-none"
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
                        className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#38BDF8] outline-none"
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
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#38BDF8] outline-none tabular-nums"
                      placeholder="1.85"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#38BDF8] font-semibold block mb-1">Points</label>
                    <input
                      type="number"
                      min={0}
                      value={points}
                      onChange={(e) => setPoints(e.target.value)}
                      className="w-full bg-zinc-900 border border-[#38BDF8]/50 text-white rounded-xl p-2.5 text-xs focus:border-[#38BDF8] outline-none tabular-nums font-bold"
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
                      className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#38BDF8] outline-none tabular-nums"
                      placeholder="90"
                    />
                  </div>
                </div>

              </div>

              {formError && (
                <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2 font-medium">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white text-xs font-bold rounded-xl shadow-lg shadow-[#0EA5E9]/30 hover:opacity-95 disabled:opacity-60 transition-all flex items-center justify-center space-x-2"
              >
                <Plus size={16} />
                <span>
                  {isSubmitting ? 'Envoi vers Supabase...' : 'Publier le Pronostic & Notifier'}
                </span>
              </button>
            </form>
          )}

          {activeTab === 'manage' && (
            <div className="space-y-3">
              <div className="bg-zinc-900/90 border border-[#38BDF8]/35 rounded-2xl p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-white">
                    Publication Automatique WeScore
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
                    className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white text-[11px] font-bold flex items-center space-x-1.5 flex-shrink-0 disabled:opacity-60 shadow"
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
                          <span className="text-[10px] bg-zinc-800 text-[#38BDF8] font-bold px-1.5 py-0.5 rounded">
                            {formatSportWithEmoji(m.sport)} · {m.league}
                          </span>
                          <span className="text-[10px] bg-zinc-950 border border-zinc-700 text-zinc-300 font-bold px-1.5 py-0.5 rounded tabular-nums">
                            Nº{getMatchBetNumber(m)}
                          </span>
                          {isExactScoreMatch(m) && (
                            <span className="text-[10px] bg-[#38BDF8]/20 border border-[#38BDF8]/40 text-[#7DD3FC] font-bold px-1.5 py-0.5 rounded uppercase">
                              Score Exact
                            </span>
                          )}
                          {(m.status === 'won' || m.status === 'lost' || timing.isFinished) && (
                            <span className="text-[10px] bg-zinc-800 border border-zinc-600 text-white font-bold px-1.5 py-0.5 rounded uppercase">
                              Fin
                            </span>
                          )}
                          {timing.isHalfTime && !timing.isFinished && m.status === 'pending' && (
                            <span className="text-[10px] bg-amber-500/20 border border-amber-500/50 text-amber-300 font-black px-1.5 py-0.5 rounded inline-flex items-center space-x-1">
                              <PauseCircle size={10} />
                              <span>Half-time</span>
                            </span>
                          )}
                          {timing.isLiveNow && !timing.isHalfTime && !timing.isFinished && m.status === 'pending' && (
                            <span className="text-[10px] bg-[#0EA5E9]/20 text-[#38BDF8] font-bold px-1.5 py-0.5 rounded inline-flex items-center space-x-1 tabular-nums">
                              <Radio size={10} className="animate-pulse" />
                              <span>EN DIRECT · {timing.displayClock}</span>
                            </span>
                          )}
                          {!timing.isLiveNow && !timing.isFinished && m.status === 'pending' && (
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
                                ? 'bg-[#0EA5E9] border-[#0EA5E9] text-white'
                                : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:border-[#38BDF8]'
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
                              ? 'bg-red-600 border-red-500 text-white'
                              : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-red-500/20'
                          }`}
                          title="Marquer comme Perdu"
                        >
                          <XCircle size={15} className={m.status === 'lost' ? 'text-white' : 'text-red-500'} />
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
                          className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#38BDF8]"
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

            </div>
          )}

          {activeTab === 'users' && (
            <div className="space-y-3">
              {/* Summary stats */}
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 text-center">
                  <span className="text-[10px] text-[#A0A0A0] block">Total</span>
                  <span className="text-sm font-black text-white tabular-nums">
                    {registeredUsers.length}
                  </span>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 text-center">
                  <span className="text-[10px] text-[#A0A0A0] block">Inscrits / Conn.</span>
                  <span className="text-sm font-black text-[#38BDF8] tabular-nums">
                    {registeredUsers.filter((u) => u.authType !== 'demo').length}
                  </span>
                </div>
              </div>

              {registeredUsers.length > 0 && (
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Rechercher un membre (nom, numéro, pays)..."
                  className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl px-3 py-2 text-xs focus:border-[#38BDF8] outline-none"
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
                          <UserCheck size={13} className="text-[#38BDF8] flex-shrink-0" />
                          <span className="truncate">{member.name}</span>
                        </span>
                        <span
                          className={`text-[9px] font-bold px-2 py-0.5 rounded-full uppercase ${
                            member.authType === 'signup'
                              ? 'bg-[#00C853]/20 text-[#00C853]'
                              : member.authType === 'login'
                              ? 'bg-[#38BDF8]/20 text-[#7DD3FC]'
                              : 'bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          {member.authType === 'signup'
                            ? 'Inscrit'
                            : member.authType === 'login'
                            ? 'Connecté'
                            : 'Démo'}
                        </span>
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

                    <div className="flex items-center space-x-1.5 flex-shrink-0">
                      {onToggleVerifiedPlayer && member.authType !== 'demo' && (
                        <button
                          type="button"
                          onClick={() =>
                            onToggleVerifiedPlayer(
                              member.id,
                              !member.isVerifiedPlayer,
                              member.verifiedPlayerName || member.name,
                              member.verifiedPlayerClub
                            )
                          }
                          className={`px-2 py-1.5 rounded-lg border text-[10px] font-bold inline-flex items-center space-x-1 transition-all ${
                            member.isVerifiedPlayer
                              ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                              : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:border-sky-400'
                          }`}
                          title={
                            member.isVerifiedPlayer
                              ? 'Retirer badge Vérifié par WeScore'
                              : 'Accorder badge Vérifié par WeScore'
                          }
                        >
                          <BadgeCheck size={13} />
                          <span>{member.isVerifiedPlayer ? 'Vérifié' : 'Certifier'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteRegisteredUser(member.id)}
                        className="p-1.5 bg-zinc-800 border border-zinc-700 text-red-400 rounded-lg hover:bg-red-500/20 flex-shrink-0"
                        title="Supprimer ce membre"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ));
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
