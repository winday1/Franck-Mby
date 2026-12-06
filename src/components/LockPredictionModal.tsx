import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Lock, X, Search, ShieldCheck, AlertCircle } from 'lucide-react';
import { Match } from '../types';
import { LiveFeedMatch } from '../utils/liveMatchSync';
import { canLockPredictionForMatch } from '../utils/predictionsAndChallenges';
import { TeamLogo } from './TeamLogo';

interface LockPredictionModalProps {
  isOpen: boolean;
  matches: Match[];
  liveFeed?: LiveFeedMatch[];
  nowMs: number;
  initialMatch?: Match | null;
  initialHomeScore?: number;
  initialAwayScore?: number;
  initialRawText?: string;
  onClose: () => void;
  onConfirmLock: (params: {
    match: Match;
    homeScore: number;
    awayScore: number;
    rawText: string;
  }) => void;
}

export function LockPredictionModal({
  isOpen,
  matches,
  liveFeed,
  nowMs,
  initialMatch = null,
  initialHomeScore = 2,
  initialAwayScore = 1,
  initialRawText = '',
  onClose,
  onConfirmLock,
}: LockPredictionModalProps) {
  const eligibleMatches = useMemo(() => {
    return matches.filter((m) => canLockPredictionForMatch(m, nowMs, liveFeed).allowed);
  }, [matches, nowMs, liveFeed]);

  const [selectedMatchId, setSelectedMatchId] = useState<string>(
    initialMatch?.id || eligibleMatches[0]?.id || ''
  );
  const [matchSearch, setMatchSearch] = useState('');
  const [homeScore, setHomeScore] = useState<number>(initialHomeScore);
  const [awayScore, setAwayScore] = useState<number>(initialAwayScore);
  const [rawNote, setRawNote] = useState<string>(initialRawText);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  React.useEffect(() => {
    if (!isOpen) return;
    setHomeScore(initialHomeScore);
    setAwayScore(initialAwayScore);
    setRawNote(initialRawText);
    setErrorMsg(null);
    if (initialMatch) {
      setSelectedMatchId(initialMatch.id);
    } else if (eligibleMatches.length > 0) {
      setSelectedMatchId(eligibleMatches[0].id);
    }
  }, [isOpen, initialMatch, initialHomeScore, initialAwayScore, initialRawText, eligibleMatches]);

  const filteredEligible = useMemo(() => {
    const q = matchSearch.trim().toLowerCase();
    if (!q) return eligibleMatches.slice(0, 20);
    return eligibleMatches
      .filter(
        (m) =>
          m.team1.toLowerCase().includes(q) ||
          m.team2.toLowerCase().includes(q) ||
          m.league.toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [eligibleMatches, matchSearch]);

  const chosenMatch =
    matches.find((m) => m.id === selectedMatchId) || eligibleMatches[0] || null;

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chosenMatch) {
      setErrorMsg('Aucun match disponible avant coup d’envoi.');
      return;
    }
    const check = canLockPredictionForMatch(chosenMatch, nowMs, liveFeed);
    if (!check.allowed) {
      setErrorMsg(check.reason || 'Verrouillage fermé pour ce match.');
      return;
    }

    const cleanRaw =
      rawNote.trim() || `${chosenMatch.team1} ${homeScore}-${awayScore} ${chosenMatch.team2}`;

    onConfirmLock({
      match: chosenMatch,
      homeScore,
      awayScore,
      rawText: cleanRaw,
    });
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl text-slate-900 max-h-[90dvh] flex flex-col"
      >
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-full bg-[#0284C7] text-white flex items-center justify-center">
              <Lock size={15} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Prono Verrouillé · &ldquo;J&apos;l&apos;avais dit&rdquo;
              </h3>
              <p className="text-[11px] text-slate-500">
                Scellé avec l&apos;heure exacte, non modifiable après le coup d&apos;envoi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-slate-200 text-slate-500"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4 overflow-y-auto">
          {/* Match Selector */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 block">
              Choisir un match avant le coup d&apos;envoi
            </label>
            {!initialMatch && eligibleMatches.length > 4 && (
              <div className="relative">
                <Search size={14} className="absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  value={matchSearch}
                  onChange={(e) => setMatchSearch(e.target.value)}
                  placeholder="Rechercher une équipe..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-900 outline-none focus:border-[#0EA5E9]"
                />
              </div>
            )}

            {filteredEligible.length === 0 ? (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center space-x-2">
                <AlertCircle size={15} className="flex-shrink-0" />
                <span>Aucun match avant coup d&apos;envoi disponible pour le moment.</span>
              </div>
            ) : (
              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-0.5">
                {filteredEligible.map((m) => {
                  const active = chosenMatch?.id === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setSelectedMatchId(m.id);
                        setErrorMsg(null);
                      }}
                      className={`w-full flex items-center justify-between gap-2 p-2.5 rounded-xl border text-left transition-all ${
                        active
                          ? 'bg-sky-50 border-[#0284C7] text-slate-900 shadow-sm'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center space-x-2 min-w-0">
                        <TeamLogo teamName={m.team1} size="w-5 h-5" />
                        <span className="text-xs font-bold truncate">
                          {m.team1} vs {m.team2}
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold text-slate-500 tabular-nums shrink-0">
                        {m.time}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Score Picker */}
          {chosenMatch && (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-3">
              <p className="text-[11px] font-bold text-slate-600 text-center">
                Ton score exact verrouillé
              </p>
              <div className="grid grid-cols-3 items-center gap-2">
                <div className="flex flex-col items-center space-y-1.5">
                  <TeamLogo teamName={chosenMatch.team1} size="w-9 h-9" />
                  <span className="text-[11px] font-bold text-slate-900 truncate max-w-full">
                    {chosenMatch.team1}
                  </span>
                  <div className="flex items-center space-x-1.5">
                    <button
                      type="button"
                      onClick={() => setHomeScore((v) => Math.max(0, v - 1))}
                      className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-black text-slate-700"
                    >
                      -
                    </button>
                    <span className="w-7 text-center text-lg font-black tabular-nums">
                      {homeScore}
                    </span>
                    <button
                      type="button"
                      onClick={() => setHomeScore((v) => Math.min(20, v + 1))}
                      className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-black text-slate-700"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="text-center text-xs font-black text-slate-400">VS</div>

                <div className="flex flex-col items-center space-y-1.5">
                  <TeamLogo teamName={chosenMatch.team2} size="w-9 h-9" />
                  <span className="text-[11px] font-bold text-slate-900 truncate max-w-full">
                    {chosenMatch.team2}
                  </span>
                  <div className="flex items-center space-x-1.5">
                    <button
                      type="button"
                      onClick={() => setAwayScore((v) => Math.max(0, v - 1))}
                      className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-black text-slate-700"
                    >
                      -
                    </button>
                    <span className="w-7 text-center text-lg font-black tabular-nums">
                      {awayScore}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAwayScore((v) => Math.min(20, v + 1))}
                      className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-black text-slate-700"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Custom message text */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Phrase dans le chat (optionnel)
            </label>
            <input
              type="text"
              value={rawNote}
              onChange={(e) => setRawNote(e.target.value)}
              placeholder={
                chosenMatch
                  ? `${chosenMatch.team1} ${homeScore}-${awayScore} ${chosenMatch.team2}`
                  : 'Ex: Real 2-1 Barça'
              }
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 outline-none focus:border-[#0EA5E9]"
            />
          </div>

          <div className="flex items-start space-x-2 text-[11px] text-slate-500 bg-sky-50/70 border border-sky-200 rounded-xl p-2.5">
            <ShieldCheck size={15} className="text-[#0284C7] flex-shrink-0 mt-0.5" />
            <span>
              Si tu trouves le score exact à la fin du match, tu gagnes +50 pts, le badge{' '}
              <strong className="text-amber-700">Devin Certifié</strong> et ton message devient doré !
            </span>
          </div>

          {errorMsg && (
            <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl p-2.5 font-semibold">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={!chosenMatch}
            className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] disabled:opacity-45 text-white text-xs font-black flex items-center justify-center space-x-2 shadow-md"
          >
            <Lock size={15} />
            <span>Verrouiller mon prono maintenant</span>
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
}
