import React from 'react';
import { Lock, Trophy, CheckCircle2, XCircle, Sparkles, Clock } from 'lucide-react';
import { LockedPrediction } from '../types';
import { TeamLogo } from './TeamLogo';

interface LockedPredictionCardProps {
  prediction: LockedPrediction;
  compact?: boolean;
  onAuthorClick?: () => void;
}

export function LockedPredictionCard({
  prediction,
  compact = false,
  onAuthorClick,
}: LockedPredictionCardProps) {
  const isWon = prediction.status === 'won';
  const isLost = prediction.status === 'lost';

  return (
    <div
      className={`rounded-2xl border transition-all overflow-hidden ${
        isWon
          ? 'bg-gradient-to-br from-[#FEF9C3] via-[#FDE68A] to-[#FBBF24]/70 border-amber-500 shadow-lg shadow-amber-400/25 text-amber-950'
          : isLost
          ? 'bg-slate-50 border-slate-200 text-slate-700'
          : 'bg-gradient-to-br from-white via-sky-50/70 to-sky-100/50 border-[#0EA5E9]/50 shadow-sm text-slate-900'
      }`}
    >
      {/* Top seal bar */}
      <div
        className={`px-3.5 py-2 flex items-center justify-between gap-2 text-[10px] font-bold border-b ${
          isWon
            ? 'bg-amber-400/35 border-amber-500/40 text-amber-950'
            : isLost
            ? 'bg-slate-100 border-slate-200 text-slate-500'
            : 'bg-sky-500/10 border-sky-200/70 text-[#0284C7]'
        }`}
      >
        <div className="flex items-center space-x-1.5 min-w-0">
          {isWon ? (
            <Trophy size={13} className="text-amber-700 flex-shrink-0" />
          ) : isLost ? (
            <XCircle size={13} className="text-slate-400 flex-shrink-0" />
          ) : (
            <Lock size={12} className="text-[#0284C7] flex-shrink-0" />
          )}
          <span className="truncate uppercase tracking-wider">
            {isWon
              ? "J'l'avais dit · Exact !"
              : isLost
              ? "Prono verrouillé · Raté"
              : "Prono verrouillé · J'l'avais dit"}
          </span>
        </div>

        {isWon ? (
          <span className="inline-flex items-center space-x-1 text-[10px] font-black text-amber-900 whitespace-nowrap shrink-0">
            <Sparkles size={11} className="text-amber-700" />
            <span>Devin Certifié · +{prediction.pointsAwarded || 50} pts</span>
          </span>
        ) : (
          <span className="inline-flex items-center space-x-1 text-[10px] font-semibold tabular-nums whitespace-nowrap shrink-0">
            <Clock size={11} />
            <span>{prediction.lockedAtStr}</span>
          </span>
        )}
      </div>

      {/* Card Body */}
      <div className={compact ? 'p-3 space-y-2' : 'p-3.5 space-y-2.5'}>
        {onAuthorClick && (
          <div className="flex items-center justify-between text-[11px] gap-2">
            <button
              type="button"
              onClick={onAuthorClick}
              className={`font-extrabold truncate hover:underline text-left ${
                isWon ? 'text-amber-950' : 'text-slate-900'
              }`}
            >
              {prediction.userName}
            </button>
            <span className="text-[10px] opacity-75 truncate">{prediction.league}</span>
          </div>
        )}

        {/* Matchup & Predicted Score */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center space-x-1.5 min-w-0 w-[37%]">
            <TeamLogo teamName={prediction.team1} size="w-6 h-6" />
            <span className="text-xs font-bold truncate">{prediction.team1}</span>
          </div>

          <div
            className={`px-3 py-1 rounded-xl font-black text-sm tabular-nums text-center shrink-0 border ${
              isWon
                ? 'bg-amber-950 text-amber-300 border-amber-700 shadow-sm'
                : isLost
                ? 'bg-slate-200 text-slate-700 border-slate-300 line-through'
                : 'bg-[#0284C7] text-white border-[#0284C7] shadow-sm'
            }`}
          >
            {prediction.predictedHomeScore} - {prediction.predictedAwayScore}
          </div>

          <div className="flex items-center justify-end space-x-1.5 min-w-0 w-[37%]">
            <span className="text-xs font-bold truncate text-right">{prediction.team2}</span>
            <TeamLogo teamName={prediction.team2} size="w-6 h-6" />
          </div>
        </div>

        {/* Original quote + Timestamp proof */}
        <div
          className={`flex items-center justify-between gap-2 pt-2 border-t text-[11px] ${
            isWon
              ? 'border-amber-600/25 text-amber-900'
              : isLost
              ? 'border-slate-200 text-slate-500'
              : 'border-sky-200/70 text-slate-600'
          }`}
        >
          <span className="truncate font-semibold italic">
            &ldquo;{prediction.rawText}&rdquo;
          </span>

          {isWon ? (
            <span className="inline-flex items-center space-x-1 font-bold text-amber-900 whitespace-nowrap shrink-0 tabular-nums">
              <CheckCircle2 size={12} className="text-amber-800" />
              <span>Scellé {prediction.lockedAtStr}</span>
            </span>
          ) : isLost && prediction.finalScore ? (
            <span className="font-semibold tabular-nums whitespace-nowrap shrink-0">
              Final : {prediction.finalScore}
            </span>
          ) : (
            <span className="text-[10px] font-semibold text-slate-500 whitespace-nowrap shrink-0">
              Preuve non modifiable
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
