import React, { useState } from 'react';
import { Swords, Trophy, Clock, Shirt, UserX, Check, X } from 'lucide-react';
import { FaceOffChallenge } from '../types';
import { formatRemainingDuration } from '../utils/predictionsAndChallenges';

interface ChallengeCardProps {
  challenge: FaceOffChallenge;
  currentUserKeys: Set<string>;
  nowMs: number;
  onAcceptChallenge?: (challengeId: string, opponentHomeScore: number, opponentAwayScore: number) => void;
  onDeclineChallenge?: (challengeId: string) => void;
}

export function ChallengeCard({
  challenge,
  currentUserKeys,
  nowMs,
  onAcceptChallenge,
  onDeclineChallenge,
}: ChallengeCardProps) {
  const [counterHome, setCounterHome] = useState<number>(
    challenge.challengerHomeScore === 0 ? 1 : 0
  );
  const [counterAway, setCounterAway] = useState<number>(
    challenge.challengerAwayScore === 0 ? 1 : 0
  );

  const isOpponentMe =
    currentUserKeys.has(challenge.opponentId.trim().toLowerCase()) ||
    currentUserKeys.has(challenge.opponentName.trim().toLowerCase());

  const isResolved =
    challenge.status === 'won_challenger' ||
    challenge.status === 'won_opponent' ||
    challenge.status === 'draw';

  const penaltyActive =
    isResolved &&
    challenge.status !== 'draw' &&
    Boolean(challenge.penaltyExpiresAtMs && challenge.penaltyExpiresAtMs > nowMs);

  const gageLabel =
    challenge.penaltyType === 'jersey'
      ? `Maillot de l'équipe gagnante (24h)`
      : `Pseudo "Perdant de ${challenge.winnerName || challenge.challengerName}" (24h)`;

  return (
    <div
      className={`rounded-2xl border overflow-hidden shadow-sm ${
        isResolved && challenge.status !== 'draw'
          ? 'bg-gradient-to-br from-amber-50 via-white to-orange-50 border-orange-400'
          : challenge.status === 'declined'
          ? 'bg-slate-50 border-slate-200 text-slate-600'
          : 'bg-gradient-to-br from-white via-orange-50/50 to-amber-50/70 border-orange-300'
      }`}
    >
      {/* Top header bar */}
      <div className="px-3.5 py-2 bg-gradient-to-r from-amber-500/15 to-orange-500/15 border-b border-orange-200/80 flex items-center justify-between gap-2 text-[10px] font-black text-orange-900">
        <div className="flex items-center space-x-1.5 min-w-0">
          <Swords size={13} className="text-orange-600 flex-shrink-0" />
          <span className="truncate uppercase tracking-wider">Défi Face-à-Face</span>
        </div>
        <span className="text-[10px] font-bold text-orange-800 whitespace-nowrap shrink-0">
          {challenge.status === 'pending'
            ? 'En attente'
            : challenge.status === 'accepted'
            ? 'Duel verrouillé'
            : challenge.status === 'declined'
            ? 'Refusé'
            : challenge.status === 'draw'
            ? 'Égalité'
            : 'Terminé'}
        </span>
      </div>

      <div className="p-3.5 space-y-2.5 text-slate-900">
        <div className="text-center">
          <p className="text-xs font-extrabold text-slate-900 truncate">
            {challenge.matchLabel}
          </p>
          <p className="text-[10px] text-slate-500">
            {challenge.league} · {challenge.matchTime}
          </p>
        </div>

        {challenge.tauntText && (
          <p className="text-[11px] text-slate-700 italic text-center bg-white/80 rounded-xl px-2.5 py-1.5 border border-orange-100">
            &ldquo;{challenge.tauntText}&rdquo;
          </p>
        )}

        {/* VS Score Grid */}
        <div className="grid grid-cols-3 items-center gap-2 bg-white border border-orange-200/70 rounded-xl p-2.5">
          <div className="text-center min-w-0">
            <p className="text-[11px] font-extrabold text-slate-900 truncate">
              {challenge.challengerName}
            </p>
            <p className="text-base font-black text-[#0284C7] tabular-nums mt-0.5">
              {challenge.challengerHomeScore} - {challenge.challengerAwayScore}
            </p>
            {challenge.status === 'won_challenger' && (
              <span className="inline-flex items-center space-x-0.5 text-[10px] font-black text-amber-700">
                <Trophy size={10} />
                <span>Gagnant</span>
              </span>
            )}
          </div>

          <div className="text-center">
            <span className="text-[10px] font-black text-orange-500 uppercase">VS</span>
            {challenge.finalScore && (
              <p className="text-[11px] font-black text-slate-900 tabular-nums mt-0.5">
                Final {challenge.finalScore}
              </p>
            )}
          </div>

          <div className="text-center min-w-0">
            <p className="text-[11px] font-extrabold text-slate-900 truncate">
              {challenge.opponentName}
            </p>
            {challenge.opponentHomeScore !== undefined &&
            challenge.opponentAwayScore !== undefined ? (
              <p className="text-base font-black text-orange-600 tabular-nums mt-0.5">
                {challenge.opponentHomeScore} - {challenge.opponentAwayScore}
              </p>
            ) : (
              <p className="text-[11px] font-semibold text-slate-400 mt-1">
                {challenge.status === 'declined' ? 'Décliné' : '? - ?'}
              </p>
            )}
            {challenge.status === 'won_opponent' && (
              <span className="inline-flex items-center space-x-0.5 text-[10px] font-black text-amber-700">
                <Trophy size={10} />
                <span>Gagnant</span>
              </span>
            )}
          </div>
        </div>

        {/* Gage line */}
        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-600 px-1">
          <span className="inline-flex items-center space-x-1 min-w-0 truncate font-semibold">
            {challenge.penaltyType === 'jersey' ? (
              <Shirt size={12} className="text-orange-600 flex-shrink-0" />
            ) : (
              <UserX size={12} className="text-rose-600 flex-shrink-0" />
            )}
            <span className="truncate">Gage : {gageLabel}</span>
          </span>
          {penaltyActive && challenge.penaltyExpiresAtMs && (
            <span className="inline-flex items-center space-x-1 font-black text-rose-600 tabular-nums whitespace-nowrap shrink-0">
              <Clock size={11} />
              <span>{formatRemainingDuration(challenge.penaltyExpiresAtMs, nowMs)}</span>
            </span>
          )}
        </div>

        {/* Interactive Counter-Prediction Form if pending & challenged is current user */}
        {challenge.status === 'pending' && isOpponentMe && onAcceptChallenge && (
          <div className="pt-2 border-t border-orange-200/70 space-y-2.5">
            <p className="text-[11px] font-bold text-slate-800 text-center">
              Ton score pour relever le défi :
            </p>
            <div className="flex items-center justify-center space-x-3">
              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={() => setCounterHome((v) => Math.max(0, v - 1))}
                  className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-black text-sm"
                >
                  -
                </button>
                <span className="w-7 text-center font-black text-base tabular-nums">
                  {counterHome}
                </span>
                <button
                  type="button"
                  onClick={() => setCounterHome((v) => Math.min(20, v + 1))}
                  className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-black text-sm"
                >
                  +
                </button>
              </div>
              <span className="text-xs font-black text-slate-400">-</span>
              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={() => setCounterAway((v) => Math.max(0, v - 1))}
                  className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-black text-sm"
                >
                  -
                </button>
                <span className="w-7 text-center font-black text-base tabular-nums">
                  {counterAway}
                </span>
                <button
                  type="button"
                  onClick={() => setCounterAway((v) => Math.min(20, v + 1))}
                  className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-black text-sm"
                >
                  +
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onAcceptChallenge(challenge.id, counterHome, counterAway)}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white text-xs font-black inline-flex items-center justify-center space-x-1.5 shadow-sm whitespace-nowrap"
              >
                <Check size={14} />
                <span>Relever le défi</span>
              </button>
              {onDeclineChallenge && (
                <button
                  type="button"
                  onClick={() => onDeclineChallenge(challenge.id)}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center justify-center space-x-1 whitespace-nowrap"
                >
                  <X size={14} />
                  <span>Refuser</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Active penalty summary */}
        {isResolved && challenge.status !== 'draw' && challenge.loserName && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 text-[11px] font-bold text-rose-800 text-center">
            {challenge.penaltyType === 'jersey'
              ? `${challenge.loserName} porte le maillot de ${challenge.winningTeam || 'l’équipe gagnante'} pendant 24h`
              : `${challenge.loserName} devient "Perdant de ${challenge.winnerName}" pendant 24h`}
          </div>
        )}
      </div>
    </div>
  );
}
