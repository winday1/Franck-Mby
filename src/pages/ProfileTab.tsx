import React, { useMemo, useState } from 'react';
import { User, Crown, Phone, LogOut, Edit3, BarChart3, BadgeCheck, Clock, Globe, ChevronRight } from 'lucide-react';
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
import { Match, UserProfile } from '../types';
import { Country } from '../data/countries';
import { CountryPickerModal } from '../components/CountryPickerModal';
import { isRestrictedAccountName, RESTRICTED_NAME_ERROR } from '../utils/restrictedNames';
import { useToast } from '../components/ToastProvider';

interface ProfileTabProps {
  user: UserProfile;
  matches: Match[];
  onUpdateUser: (updated: Partial<UserProfile>) => void;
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

export function ProfileTab({ user, matches, onUpdateUser, onLogout, onOpenRobotGuide }: ProfileTabProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(user.name);
  const [whatsapp, setWhatsApp] = useState(user.whatsapp);
  const [promoCode, setPromoCode] = useState(user.promoCode || '');
  const [country, setCountry] = useState(user.country || '');
  const [countryCode, setCountryCode] = useState(user.countryCode || '');
  const [isCountryPickerOpen, setIsCountryPickerOpen] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const { showToast } = useToast();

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

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    if (isRestrictedAccountName(name)) {
      setEditError(RESTRICTED_NAME_ERROR);
      showToast({ title: 'Nom refusé', message: RESTRICTED_NAME_ERROR, type: 'error' });
      return;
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
    <div className="pb-24 pt-3 px-4 sm:px-6 w-full space-y-4">
      <h2 className="text-lg font-bold text-white flex items-center space-x-2">
        <User className="text-[#FF2D00]" size={22} />
        <span>Mon Profil WinDay</span>
      </h2>

      {/* User Card */}
      <div className="bg-[#1A1A1A] border border-zinc-800 rounded-3xl p-5 text-center space-y-3 relative overflow-hidden shadow-xl">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00]" />

        <div className="relative w-20 h-20 mx-auto">
          <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-[#FF2D00] to-[#FF7A00] p-1 shadow-lg shadow-[#FF2D00]/30">
            <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center text-white text-2xl font-black uppercase">
              {name ? name.substring(0, 2) : 'WD'}
            </div>
          </div>
          {user.isVip && (
            <div
              title="Compte VIP Vérifié"
              className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-gradient-to-tr from-amber-400 to-[#FF7A00] border-2 border-[#1A1A1A] flex items-center justify-center shadow-lg"
            >
              <Crown size={14} className="text-black fill-black" />
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center justify-center space-x-1.5">
            <h3 className="text-base font-bold text-white">{user.name}</h3>
            {user.isVip && <BadgeCheck size={16} className="text-amber-400" />}
          </div>
          <p className="text-xs text-[#A0A0A0] flex items-center justify-center space-x-1 mt-0.5">
            <Phone size={12} />
            <span>{user.whatsapp || 'Aucun numéro WhatsApp'}</span>
          </p>
        </div>

        <div
          className={`inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold ${
            user.isVip
              ? 'bg-gradient-to-r from-amber-400/20 to-[#FF7A00]/20 border border-amber-400/50 text-amber-300'
              : user.vipStatus === 'pending'
              ? 'bg-amber-500/15 border border-amber-500/40 text-amber-300'
              : 'bg-zinc-900 border border-zinc-800 text-[#A0A0A0]'
          }`}
        >
          {user.isVip ? (
            <>
              <Crown size={14} className="text-amber-400 fill-amber-400" />
              <span>Badge VIP Vérifié ({user.plan || 'Actif'})</span>
            </>
          ) : user.vipStatus === 'pending' ? (
            <>
              <Clock size={14} className="text-amber-400 animate-pulse" />
              <span>Paiement VIP en vérification</span>
            </>
          ) : (
            <>
              <span className="w-2 h-2 rounded-full bg-zinc-500" />
              <span>Membre Gratuit</span>
            </>
          )}
        </div>
      </div>

      {/* 7-Day Predictions Performance Chart */}
      <div className="bg-[#1A1A1A] border border-zinc-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-bold text-[#A0A0A0] uppercase tracking-wider flex items-center space-x-1.5">
            <BarChart3 size={14} className="text-[#FF7A00]" />
            <span>Performances 7 jours</span>
          </h4>
          <div className="flex items-center space-x-2 text-xs tabular-nums">
            <span className={totalResolved > 0 ? 'text-[#00C853] font-bold' : 'text-[#A0A0A0] font-semibold'}>
              Taux de gain : {overallWinRate}%
            </span>
            <span className="text-zinc-600" aria-hidden="true">·</span>
            <span className="text-[#A0A0A0] text-[11px]">
              {totalWon}G / {totalLost}P
            </span>
          </div>
        </div>

        <div className="h-36 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
              <CartesianGrid stroke="#27272a" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#A0A0A0', fontSize: 10 }}
              />
              <YAxis
                domain={[0, 100]}
                ticks={[0, 50, 100]}
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#71717a', fontSize: 10 }}
                tickFormatter={(val) => `${val}%`}
              />
              <Tooltip
                cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const item = payload[0].payload as DayPerformance;
                  return (
                    <div className="bg-[#121212] border border-zinc-700 rounded-xl px-3 py-2 text-[11px] shadow-xl tabular-nums">
                      <p className="font-bold text-white">{item.label} ({item.fullDate})</p>
                      <p className="text-[#00C853] font-semibold mt-0.5">
                        Taux de gain : {item.winRate}%
                      </p>
                      <p className="text-[#A0A0A0]">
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
                        ? '#27272a'
                        : entry.winRate >= 50
                        ? '#00C853'
                        : '#FF7A00'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {totalResolved === 0 && (
          <p className="text-[11px] text-[#A0A0A0] text-center">
            Aucun pronostic terminé sur les 7 derniers jours.
          </p>
        )}
      </div>

      {/* Edit Form or Info */}
      <div className="bg-[#1A1A1A] border border-zinc-800 rounded-2xl p-4 space-y-3">
        <div className="flex justify-between items-center">
          <h4 className="text-xs font-bold text-[#A0A0A0] uppercase tracking-wider">Informations Personnelles</h4>
          <button
            onClick={handleToggleEdit}
            className="text-xs text-[#FF7A00] font-bold flex items-center space-x-1 hover:underline"
          >
            <Edit3 size={14} />
            <span>{isEditing ? 'Annuler' : 'Modifier'}</span>
          </button>
        </div>

        {isEditing ? (
          <form onSubmit={handleSave} className="space-y-3">
            <div>
              <label className="text-[11px] text-[#A0A0A0] block mb-1">Nom / Pseudo</label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (editError) setEditError(null);
                }}
                className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#FF2D00] outline-none"
                required
              />
            </div>
            <div>
              <label className="text-[11px] text-[#A0A0A0] block mb-1">Pays</label>
              <button
                type="button"
                onClick={() => setIsCountryPickerOpen(true)}
                className="w-full bg-zinc-900 border border-zinc-700 hover:border-[#FF7A00] text-white rounded-xl p-2.5 text-xs flex items-center justify-between transition-colors text-left"
              >
                <span className="flex items-center space-x-2 min-w-0">
                  <Globe size={14} className="text-[#FF7A00] flex-shrink-0" />
                  {country ? (
                    <span className="truncate font-medium">
                      {countryCode ? `${countryCode} · ` : ''}
                      {country}
                    </span>
                  ) : (
                    <span className="text-zinc-400">Sélectionner un pays</span>
                  )}
                </span>
                <ChevronRight size={15} className="text-zinc-400 flex-shrink-0" />
              </button>
            </div>
            <div>
              <label className="text-[11px] text-[#A0A0A0] block mb-1">Numéro WhatsApp</label>
              <input
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsApp(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs focus:border-[#FF2D00] outline-none"
                required
              />
            </div>
            <div>
              <label className="text-[11px] text-[#A0A0A0] block mb-1">Code Promo / Parrain (Optionnel)</label>
              <input
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                placeholder="Ex: WINDAY2026"
                className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-2.5 text-xs uppercase focus:border-[#FF2D00] outline-none"
              />
            </div>
            {editError && (
              <p className="text-xs text-[#FF2D00] bg-[#FF2D00]/10 border border-[#FF2D00]/30 rounded-xl px-3 py-2 font-medium">
                {editError}
              </p>
            )}
            <button
              type="submit"
              className="w-full py-2.5 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold rounded-xl shadow"
            >
              Enregistrer les modifications
            </button>
          </form>
        ) : (
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-zinc-800/80">
              <span className="text-[#A0A0A0]">Nom</span>
              <span className="text-white font-medium">{user.name}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-zinc-800/80">
              <span className="text-[#A0A0A0]">Pays</span>
              <span className="text-white font-medium">
                {user.country
                  ? `${user.countryCode ? `${user.countryCode} · ` : ''}${user.country}`
                  : 'Non renseigné'}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-zinc-800/80">
              <span className="text-[#A0A0A0]">WhatsApp</span>
              <span className="text-white font-medium">{user.whatsapp}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[#A0A0A0]">Code Promo</span>
              <span className="text-[#FF7A00] font-bold uppercase">{user.promoCode || 'Aucun'}</span>
            </div>
          </div>
        )}
      </div>

      {onOpenRobotGuide && (
        <button
          type="button"
          onClick={onOpenRobotGuide}
          className="w-full py-3 bg-[#1A1A1A] border border-zinc-800 hover:border-[#FF7A00]/60 text-zinc-200 hover:text-white text-xs font-bold rounded-xl flex items-center justify-center space-x-2 transition-all"
        >
          <span>Revoir le guide WinDay Bot</span>
        </button>
      )}

      {/* Logout */}
      <button
        onClick={onLogout}
        className="w-full py-3 bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 text-xs font-bold rounded-xl flex items-center justify-center space-x-2 transition-all"
      >
        <LogOut size={16} />
        <span>Se déconnecter</span>
      </button>

      <CountryPickerModal
        isOpen={isCountryPickerOpen}
        selectedCountryName={country}
        onSelect={handleSelectCountry}
        onClose={() => setIsCountryPickerOpen(false)}
      />
    </div>
  );
}
