import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Radio, RefreshCw, Search, PauseCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { LiveFeedMatch } from '../utils/liveMatchSync';
import { TeamLogo } from './TeamLogo';
import { LeagueLogo } from './LeagueLogo';
import { formatSportWithEmoji, SportType } from '../types';

interface LiveMatchCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  liveFeed: LiveFeedMatch[];
  isRefreshing: boolean;
  onRefresh: () => Promise<void>;
}

const SPORT_FILTERS: Array<'Tous' | SportType> = [
  'Tous',
  'Football',
  'Basketball',
  'Hockey sur glace',
  'Rugby',
];

export function LiveMatchCenterModal({
  isOpen,
  onClose,
  liveFeed,
  isRefreshing,
  onRefresh,
}: LiveMatchCenterModalProps) {
  const [search, setSearch] = useState('');
  const [sportFilter, setSportFilter] = useState<'Tous' | SportType>('Tous');
  const [showAllStates, setShowAllStates] = useState(false);

  const filteredMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return liveFeed
      .filter((item) => {
        if (!showAllStates && item.state !== 'in') return false;
        if (sportFilter !== 'Tous' && item.sport !== sportFilter) return false;
        if (!q) return true;
        return (
          item.homeTeam.toLowerCase().includes(q) ||
          item.awayTeam.toLowerCase().includes(q) ||
          item.league.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const rank = (s: LiveFeedMatch['state']) => (s === 'in' ? 0 : s === 'pre' ? 1 : 2);
        return rank(a.state) - rank(b.state);
      });
  }, [liveFeed, search, sportFilter, showAllStates]);

  const liveCount = useMemo(
    () => liveFeed.filter((m) => m.state === 'in').length,
    [liveFeed]
  );

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 bg-black/88 backdrop-blur-md z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 36, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 36, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-[#121214] border border-zinc-800 w-full max-w-xl rounded-t-3xl sm:rounded-3xl max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="h-1 bg-gradient-to-r from-[#0284C7] to-[#38BDF8] flex-shrink-0" />

        {/* Header */}
        <div className="p-4 border-b border-zinc-800 bg-[#18181B] flex items-center justify-between gap-2 flex-shrink-0">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-[#0EA5E9]/20 border border-[#38BDF8]/40 text-[#38BDF8] flex-shrink-0">
              <Radio size={18} className="animate-pulse" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-white truncate">
                Matchs en Direct · WeScore Live
              </h3>
              <p className="text-[11px] text-zinc-400 tabular-nums">
                {liveCount} match{liveCount > 1 ? 's' : ''} en cours maintenant
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => void onRefresh()}
              disabled={isRefreshing}
              aria-label="Actualiser les matchs en direct"
              className="p-2 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-200 hover:border-[#38BDF8] transition-colors disabled:opacity-50"
            >
              <RefreshCw size={15} className={isRefreshing ? 'animate-spin text-[#38BDF8]' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="p-2 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-400 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Controls */}
        <div className="p-3.5 border-b border-zinc-800/80 space-y-2.5 bg-[#141416] flex-shrink-0">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-2.5 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher équipe ou ligue..."
                className="w-full bg-zinc-900 border border-zinc-700/80 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-zinc-400 focus:border-[#38BDF8] outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAllStates((prev) => !prev)}
              className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border whitespace-nowrap transition-colors ${
                showAllStates
                  ? 'bg-[#38BDF8]/20 border-[#38BDF8] text-[#38BDF8]'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-300'
              }`}
            >
              {showAllStates ? 'Tout voir' : 'Direct uniquement'}
            </button>
          </div>

          <div className="flex items-center space-x-1.5 overflow-x-auto scrollbar-none pb-0.5">
            {SPORT_FILTERS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSportFilter(sp)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap border transition-colors ${
                  sportFilter === sp
                    ? 'bg-[#0284C7] border-[#38BDF8]/70 text-white'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                }`}
              >
                {sp === 'Tous' ? 'Tous' : formatSportWithEmoji(sp)}
              </button>
            ))}
          </div>
        </div>

        {/* Live Match List */}
        <div className="flex-1 overflow-y-auto overscroll-y-contain p-3.5 space-y-2.5">
          {filteredMatches.length === 0 ? (
            <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-6 text-center space-y-2">
              <Radio size={28} className="mx-auto text-zinc-500" />
              <p className="text-xs font-bold text-white">
                Aucun match en direct trouvé pour le moment
              </p>
              <p className="text-[11px] text-zinc-400">
                Consultez les matchs à venir ou actualisez le direct WeScore dans quelques instants.
              </p>
              {!showAllStates && liveFeed.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowAllStates(true)}
                  className="mt-1 px-3 py-1.5 rounded-xl bg-zinc-800 border border-zinc-700 text-[#38BDF8] text-[11px] font-bold"
                >
                  Afficher aussi à venir & terminés ({liveFeed.length})
                </button>
              )}
            </div>
          ) : (
            filteredMatches.map((item) => (
              <div
                key={`${item.sport}-${item.id}`}
                className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <div className="flex items-center space-x-1.5 min-w-0">
                    <LeagueLogo leagueName={item.league} sport={item.sport} size="w-5 h-5" />
                    <span className="text-zinc-300 font-semibold truncate">{item.league}</span>
                  </div>

                  {item.isHalfTime ? (
                    <span className="bg-amber-500/20 border border-amber-500/50 text-amber-300 font-black px-2 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0">
                      <PauseCircle size={10} />
                      <span>Half-time</span>
                    </span>
                  ) : item.state === 'in' ? (
                    <span className="bg-[#0EA5E9]/20 border border-[#38BDF8]/50 text-[#38BDF8] font-black px-2 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0 tabular-nums">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8] animate-ping" />
                      <span>{item.clock || 'EN DIRECT'}</span>
                    </span>
                  ) : item.state === 'post' ? (
                    <span className="bg-zinc-800 border border-zinc-700 text-zinc-300 font-bold px-2 py-0.5 rounded-md flex-shrink-0">
                      Terminé
                    </span>
                  ) : (
                    <span className="bg-zinc-800 border border-zinc-700 text-[#7DD3FC] font-bold px-2 py-0.5 rounded-md flex-shrink-0 tabular-nums">
                      {item.clock || 'À venir'}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-2 w-[38%] min-w-0">
                    <TeamLogo teamName={item.homeTeam} size="w-7 h-7" />
                    <span className="text-xs font-bold text-white truncate">{item.homeTeam}</span>
                  </div>

                  <div className="px-2.5 py-1 rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-black text-white tabular-nums flex-shrink-0">
                    {item.state === 'pre' ? 'vs' : item.score}
                  </div>

                  <div className="flex items-center justify-end space-x-2 w-[38%] min-w-0">
                    <span className="text-xs font-bold text-white truncate text-right">
                      {item.awayTeam}
                    </span>
                    <TeamLogo teamName={item.awayTeam} size="w-7 h-7" />
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer CTA */}
        <div className="p-3.5 border-t border-zinc-800 bg-[#18181B] flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white text-xs font-black flex items-center justify-center space-x-1.5 shadow-lg shadow-[#0EA5E9]/25 hover:opacity-95 transition-opacity"
          >
            <span>Fermer le direct</span>
          </button>
        </div>
      </motion.div>
    </div>,
    document.body
  );
}
