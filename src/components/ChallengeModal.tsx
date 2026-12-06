import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Swords, X, Search, Shirt, UserX, AlertCircle } from 'lucide-react';
import { Match, RegisteredUserRecord } from '../types';
import { LiveFeedMatch, computeMatchTimingState } from '../utils/liveMatchSync';
import { TeamLogo } from './TeamLogo';

interface ChallengeModalProps {
  isOpen: boolean;
  opponent: Pick<RegisteredUserRecord, 'id' | 'name' | 'avatar'> | null;
  challengerName: string;
  matches: Match[];
  liveFeed?: LiveFeedMatch[];
  nowMs: number;
  initialMatch?: Match | null;
  onClose: () => void;
  onSendChallenge: (params: {
    match: Match;
    homeScore: number;
    awayScore: number;
    penaltyType: 'jersey' | 'pseudo';
    tauntText: string;
  }) => void;
}

export function ChallengeModal({
  isOpen,
  opponent,
  challengerName,
  matches,
  liveFeed,
  nowMs,
  initialMatch = null,
  onClose,
  onSendChallenge,
}: ChallengeModalProps) {
  const openMatches = useMemo(() => {
    return matches.filter((m) => {
      if (m.status === 'won' || m.status === 'lost') return false;
      const timing = computeMatchTimingState(m, nowMs, liveFeed);
      return !timing.isFinished;
    });
  }, [matches, nowMs, liveFeed]);

  const [selectedMatchId, setSelectedMatchId] = useState<string>(
    initialMatch?.id || openMatches[0]?.id || ''
  );
  const [search, setSearch] = useState('');
  const [homeScore, setHomeScore] = useState(2);
  const [awayScore, setAwayScore] = useState(0);
  const [penaltyType, setPenaltyType] = useState<'jersey' | 'pseudo'>('jersey');
  const [tauntText, setTauntText] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setHomeScore(2);
    setAwayScore(0);
    setPenaltyType('jersey');
    setTauntText('');
    if (initialMatch) {
      setSelectedMatchId(initialMatch.id);
    } else if (openMatches.length > 0) {
      setSelectedMatchId(openMatches[0].id);
    }
  }, [isOpen, initialMatch, openMatches]);

  const filteredMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return openMatches.slice(0, 20);
    return openMatches
      .filter(
        (m) =>
          m.team1.toLowerCase().includes(q) ||
          m.team2.toLowerCase().includes(q) ||
          m.league.toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [openMatches, search]);

  const chosenMatch =
    matches.find((m) => m.id === selectedMatchId) || openMatches[0] || null;

  if (!isOpen || !opponent || typeof document === 'undefined') return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chosenMatch) return;
    const defaultTaunt = `Moi je dis ${homeScore}-${awayScore} pour ${chosenMatch.team1} vs ${chosenMatch.team2}, toi tu dis quoi ?`;
    onSendChallenge({
      match: chosenMatch,
      homeScore,
      awayScore,
      penaltyType,
      tauntText: tauntText.trim() || defaultTaunt,
    });
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[85] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl text-slate-900 max-h-[92dvh] flex flex-col"
      >
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center flex-shrink-0 shadow-sm">
              <Swords size={17} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 truncate">
                Défi Face-à-Face vs {opponent.name}
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                Le perdant subit le gage pendant 24h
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
          {/* Match picker */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 block">
              Choisir le match du duel
            </label>
            {!initialMatch && openMatches.length > 4 && (
              <div className="relative">
                <Search size={14} className="absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher un match..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-900 outline-none focus:border-[#0EA5E9]"
                />
              </div>
            )}

            {filteredMatches.length === 0 ? (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center space-x-2">
                <AlertCircle size={15} className="flex-shrink-0" />
                <span>Aucun match ouvert pour un défi actuellement.</span>
              </div>
            ) : (
              <div className="max-h-32 overflow-y-auto space-y-1.5">
                {filteredMatches.map((m) => {
                  const active = chosenMatch?.id === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMatchId(m.id)}
                      className={`w-full flex items-center justify-between gap-2 p-2.5 rounded-xl border text-left transition-all ${
                        active
                          ? 'bg-orange-50 border-orange-500 text-slate-900 shadow-sm'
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

          {/* Challenger Score */}
          {chosenMatch && (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
              <p className="text-[11px] font-bold text-slate-600 text-center">
                Ton score annoncé
              </p>
              <div className="grid grid-cols-3 items-center gap-2">
                <div className="flex flex-col items-center space-y-1">
                  <TeamLogo teamName={chosenMatch.team1} size="w-8 h-8" />
                  <span className="text-[11px] font-bold truncate max-w-full">
                    {chosenMatch.team1}
                  </span>
                  <div className="flex items-center space-x-1.5">
                    <button
                      type="button"
                      onClick={() => setHomeScore((v) => Math.max(0, v - 1))}
                      className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-black"
                    >
                      -
                    </button>
                    <span className="w-7 text-center text-lg font-black tabular-nums">
                      {homeScore}
                    </span>
                    <button
                      type="button"
                      onClick={() => setHomeScore((v) => Math.min(20, v + 1))}
                      className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-black"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="text-center text-xs font-black text-slate-400">VS</div>

                <div className="flex flex-col items-center space-y-1">
                  <TeamLogo teamName={chosenMatch.team2} size="w-8 h-8" />
                  <span className="text-[11px] font-bold truncate max-w-full">
                    {chosenMatch.team2}
                  </span>
                  <div className="flex items-center space-x-1.5">
                    <button
                      type="button"
                      onClick={() => setAwayScore((v) => Math.max(0, v - 1))}
                      className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-black"
                    >
                      -
                    </button>
                    <span className="w-7 text-center text-lg font-black tabular-nums">
                      {awayScore}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAwayScore((v) => Math.min(20, v + 1))}
                      className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-black"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 24h Penalty Choice */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 block">
              Gage du perdant pendant 24h
            </label>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => setPenaltyType('jersey')}
                className={`p-3 rounded-xl border text-left flex items-center space-x-3 transition-all ${
                  penaltyType === 'jersey'
                    ? 'bg-orange-50 border-orange-500 text-slate-900 shadow-sm'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="w-9 h-9 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center flex-shrink-0">
                  <Shirt size={17} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black">Maillot de l&apos;équipe gagnante (24h)</p>
                  <p className="text-[11px] text-slate-500">
                    Sa photo de profil devient le maillot du vainqueur
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setPenaltyType('pseudo')}
                className={`p-3 rounded-xl border text-left flex items-center space-x-3 transition-all ${
                  penaltyType === 'pseudo'
                    ? 'bg-orange-50 border-orange-500 text-slate-900 shadow-sm'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="w-9 h-9 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center flex-shrink-0">
                  <UserX size={17} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black">
                    Pseudo &ldquo;Perdant de {challengerName}&rdquo; (24h)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Son nom affiché change automatiquement pendant 24h
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Taunt input */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Message de défi (optionnel)
            </label>
            <input
              type="text"
              value={tauntText}
              onChange={(e) => setTauntText(e.target.value)}
              placeholder={`Moi je dis ${homeScore}-${awayScore} pour ce match, toi tu dis quoi ?`}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 outline-none focus:border-orange-500"
            />
          </div>

          <button
            type="submit"
            disabled={!chosenMatch}
            className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 disabled:opacity-45 text-white text-xs font-black flex items-center justify-center space-x-2 shadow-md"
          >
            <Swords size={16} />
            <span>Lancer le Défi Face-à-Face</span>
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
}
