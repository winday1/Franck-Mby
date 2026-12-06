import React, { useMemo, useState } from 'react';
import { Search, Shield, Check, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const POPULAR_CLUBS = [
  'TP Mazembe',
  'AS Vita Club',
  'Real Madrid',
  'FC Barcelone',
  'Paris Saint-Germain',
  'Olympique de Marseille',
  'Arsenal',
  'Liverpool',
  'Manchester City',
  'Manchester United',
  'Bayern Munich',
  'Inter Milan',
  'AC Milan',
  'Juventus',
  'Atlético Madrid',
  'Chelsea',
  'Borussia Dortmund',
  'Wydad AC',
  'Al Ahly',
  'Al Nassr',
  'Flamengo',
  'Los Angeles Lakers',
];

interface FavoriteClubPickerModalProps {
  isOpen: boolean;
  currentFavoriteClub?: string;
  availableClubs?: string[];
  onSelectClub: (clubName: string) => void;
  onClose: () => void;
}

export function FavoriteClubPickerModal({
  isOpen,
  currentFavoriteClub,
  availableClubs = [],
  onSelectClub,
  onClose,
}: FavoriteClubPickerModalProps) {
  const [query, setQuery] = useState('');

  const allClubs = useMemo(() => {
    const merged = new Set<string>(POPULAR_CLUBS);
    for (const c of availableClubs) {
      if (c && c.trim().length >= 2) merged.add(c.trim());
    }
    return Array.from(merged);
  }, [availableClubs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allClubs;
    return allClubs.filter((c) => c.toLowerCase().includes(q));
  }, [allClubs, query]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[105] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
        <motion.div
          initial={{ y: 50, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 50, opacity: 0 }}
          className="w-full sm:max-w-md bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-h-[82vh] flex flex-col overflow-hidden shadow-2xl"
        >
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 rounded-xl bg-sky-50 border border-sky-200 text-[#0284C7]">
                <Shield size={18} />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Choisis ton club préféré
                </h3>
                <p className="text-[11px] text-slate-500">
                  Pour recevoir les buts, classements et notes en priorité
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full bg-slate-100 text-slate-500 hover:text-slate-900"
            >
              <X size={16} />
            </button>
          </div>

          <div className="p-3 border-b border-slate-100">
            <div className="relative">
              <Search size={15} className="absolute left-3 top-3 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un club (Real, PSG, Mazembe...)"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-900 outline-none focus:border-[#0EA5E9]"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 gap-2">
            {filtered.map((club) => {
              const selected =
                currentFavoriteClub?.trim().toLowerCase() === club.trim().toLowerCase();
              return (
                <button
                  key={club}
                  type="button"
                  onClick={() => onSelectClub(club)}
                  className={`p-3 rounded-2xl border text-left transition-all flex items-center justify-between space-x-2 ${
                    selected
                      ? 'bg-sky-50 border-[#0EA5E9] text-[#0284C7] shadow-sm'
                      : 'bg-white border-slate-200 hover:border-sky-300 text-slate-800'
                  }`}
                >
                  <span className="text-xs font-bold truncate">{club}</span>
                  {selected && <Check size={14} className="text-[#0284C7] flex-shrink-0" />}
                </button>
              );
            })}
            {query.trim().length >= 2 &&
              !filtered.some((c) => c.toLowerCase() === query.trim().toLowerCase()) && (
                <button
                  type="button"
                  onClick={() => onSelectClub(query.trim())}
                  className="col-span-2 p-3 rounded-2xl bg-sky-50 border border-[#0EA5E9] text-xs font-bold text-[#0284C7] text-center"
                >
                  Sélectionner « {query.trim()} »
                </button>
              )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
