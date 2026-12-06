import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Search, Check, Globe, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ALL_COUNTRIES, Country } from '../data/countries';

interface CountryPickerModalProps {
  isOpen: boolean;
  selectedCountryName?: string;
  onSelect: (country: Country) => void;
  onClose: () => void;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function CountryPickerModal({
  isOpen,
  selectedCountryName,
  onSelect,
  onClose,
}: CountryPickerModalProps) {
  const [query, setQuery] = useState('');

  const filteredCountries = useMemo(() => {
    const q = normalizeText(query.trim());
    if (!q) return ALL_COUNTRIES;
    return ALL_COUNTRIES.filter(
      (c) =>
        normalizeText(c.name).includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.dialCode.toLowerCase().includes(q)
    );
  }, [query]);

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ x: '100%', opacity: 0.9 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: '100%', opacity: 0.9 }}
          transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          className="fixed inset-0 z-50 w-full h-[100dvh] bg-[#0A0A0A] text-white flex flex-col overflow-hidden"
        >
          {/* Sky-Blue Top Status-Bar Accent */}
          <div
            className="w-full bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#38BDF8] flex-shrink-0"
            style={{ height: 'max(env(safe-area-inset-top, 0px), 3px)' }}
          />

          {/* Sub-page Header */}
          <div className="bg-[#121212] border-b border-zinc-800 px-4 py-3 flex items-center justify-between flex-shrink-0">
            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={onClose}
                aria-label="Retour"
                className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-200 hover:text-white hover:border-[#38BDF8] transition-colors"
              >
                <ArrowLeft size={18} />
              </button>
              <div>
                <h2 className="text-sm font-bold text-white flex items-center space-x-1.5">
                  <Globe size={15} className="text-[#38BDF8]" />
                  <span>Choisir votre pays</span>
                </h2>
                <p className="text-[10px] text-[#A0A0A0] tabular-nums">
                  {filteredCountries.length} pays disponible{filteredCountries.length > 1 ? 's' : ''}
                </p>
              </div>
            </div>
          </div>

          {/* Search Input */}
          <div className="px-4 py-3 bg-[#0E0E0E] border-b border-zinc-800/80 flex-shrink-0">
            <div className="relative">
              <Search size={16} className="absolute left-3.5 top-3 text-[#A0A0A0]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un pays ou indicatif (+243, France...)"
                autoFocus
                className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl pl-10 pr-9 py-2.5 text-xs placeholder-zinc-400 focus:border-[#38BDF8] outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Effacer"
                  className="absolute right-3 top-2.5 text-zinc-400 hover:text-white"
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>

          {/* Country List */}
          <div className="flex-1 overflow-y-auto px-4 py-2 space-y-1.5">
            {filteredCountries.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Globe size={32} className="mx-auto text-zinc-600" />
                <p className="text-xs font-bold text-white">Aucun pays trouvé</p>
                <p className="text-[11px] text-[#A0A0A0]">
                  Essayez avec un autre nom de pays ou indicatif téléphonique.
                </p>
              </div>
            ) : (
              filteredCountries.map((country) => {
                const isSelected = selectedCountryName === country.name;
                return (
                  <button
                    key={country.code}
                    type="button"
                    onClick={() => {
                      onSelect(country);
                      setQuery('');
                    }}
                    className={`w-full px-3.5 py-3 rounded-2xl border text-left flex items-center justify-between transition-all ${
                      isSelected
                        ? 'bg-gradient-to-r from-[#0EA5E9]/15 to-[#38BDF8]/15 border-[#38BDF8] text-white'
                        : 'bg-[#141414] border-zinc-800/80 hover:border-zinc-700 text-zinc-200'
                    }`}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <span className="text-xl flex-shrink-0" role="img" aria-label={country.name}>
                        {country.flag}
                      </span>
                      <span className="text-xs font-bold truncate">{country.name}</span>
                    </div>

                    <div className="flex items-center space-x-2.5 flex-shrink-0">
                      <span className="text-[11px] font-semibold text-[#A0A0A0] tabular-nums">
                        {country.dialCode}
                      </span>
                      {isSelected && (
                        <span className="w-5 h-5 rounded-full bg-[#00C853] flex items-center justify-center text-white">
                          <Check size={12} />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
