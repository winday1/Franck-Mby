import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Trophy,
  Lock,
  Zap,
  Target,
  Flame,
  Heart,
  Radio,
  History,
  Calendar,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Match, UserProfile } from '../types';
import { TeamLogo } from '../components/TeamLogo';
import { FavoriteHeartButton } from '../components/FavoriteHeartButton';
import {
  getDemoUnlockedMatchIds,
  isDemoAccount,
  isMatchDemoLocked,
} from '../utils/demo';
import { motion, AnimatePresence } from 'motion/react';

interface HomeTabProps {
  matches: Match[];
  user: UserProfile;
  favoriteMatchIds: string[];
  onToggleFavorite: (matchId: string) => void;
  onSelectMatch: (match: Match) => void;
  onGoToVip: () => void;
  onDemoLockedClick?: () => void;
}

const STADIUM_BACKDROPS = [
  {
    src: '/src/assets/images/football_stadium_night_1796045728846.jpg',
    alt: 'Stade de football de nuit',
  },
  {
    src: '/src/assets/images/basketball_arena_night_1796045728588.jpg',
    alt: 'Arène de basketball illuminée',
  },
  {
    src: '/src/assets/images/tennis_court_night_1796047034613.jpg',
    alt: 'Court de tennis de nuit',
  },
  {
    src: '/src/assets/images/boxing_mma_arena_1796047032540.jpg',
    alt: 'Arène de boxe et MMA',
  },
  {
    src: '/src/assets/images/motorsport_f1_night_1796047033125.jpg',
    alt: 'Circuit de Formule 1 de nuit',
  },
  {
    src: '/src/assets/images/ice_hockey_arena_1796047033670.jpg',
    alt: 'Patinoire de hockey sur glace',
  },
  {
    src: '/src/assets/images/rugby_stadium_lights_1796047035359.jpg',
    alt: 'Stade de rugby et football américain',
  },
  {
    src: '/src/assets/images/athletics_track_night_1796047034813.jpg',
    alt: 'Stade d\'athlétisme de nuit',
  },
];

export function HomeTab({
  matches,
  user,
  favoriteMatchIds,
  onToggleFavorite,
  onSelectMatch,
  onGoToVip,
  onDemoLockedClick,
}: HomeTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [backdropIndex, setBackdropIndex] = useState(0);

  const getLocalTodayStr = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const todayStr = getLocalTodayStr();
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  const isDemo = isDemoAccount(user);
  const demoUnlockedIds = useMemo(
    () => (isDemo ? getDemoUnlockedMatchIds(matches, todayStr) : new Set<string>()),
    [isDemo, matches, todayStr]
  );

  const shiftDateStr = (baseDateStr: string, offsetDays: number): string => {
    const [y, m, d] = baseDateStr.split('-').map(Number);
    const dateObj = new Date(y, (m || 1) - 1, d || 1);
    dateObj.setDate(dateObj.getDate() + offsetDays);
    const yy = dateObj.getFullYear();
    const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
    const dd = String(dateObj.getDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  };

  const formatShortDayParts = (dateStr: string) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dateObj = new Date(y, (m || 1) - 1, d || 1);
    const weekdays = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
    const months = ['jan.', 'fév.', 'mar.', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
    return {
      weekday: weekdays[dateObj.getDay()],
      dayNum: String(dateObj.getDate()),
      monthShort: months[dateObj.getMonth()],
      year: String(dateObj.getFullYear()),
    };
  };

  const formatDisplayDate = (dateStr: string) => {
    const parts = formatShortDayParts(dateStr);
    if (dateStr === todayStr) return `Aujourd'hui · ${parts.dayNum} ${parts.monthShort}`;
    if (dateStr === shiftDateStr(todayStr, -1)) return `Hier · ${parts.dayNum} ${parts.monthShort}`;
    if (dateStr === shiftDateStr(todayStr, 1)) return `Demain · ${parts.dayNum} ${parts.monthShort}`;
    return `${parts.weekday} ${parts.dayNum} ${parts.monthShort} ${parts.year}`;
  };

  const rollingDays = useMemo(() => {
    return [-3, -2, -1, 0, 1, 2, 3].map((offset) => shiftDateStr(selectedDate, offset));
  }, [selectedDate]);

  const matchDatesSet = useMemo(() => {
    return new Set(matches.map((m) => m.date));
  }, [matches]);

  // Only show today's pending matches in "À la Une / Top Matchs" (won/lost or future days excluded)
  const carouselMatches = matches.filter(
    (m) => m.isCarousel && m.status === 'pending' && m.date === todayStr
  );
  const activeCarouselIndex =
    carouselMatches.length > 0 ? carouselIndex % carouselMatches.length : 0;

  useEffect(() => {
    if (carouselMatches.length <= 1) return;
    const interval = setInterval(() => {
      setCarouselIndex((prev) => (prev + 1) % carouselMatches.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [carouselMatches.length]);

  useEffect(() => {
    const bgInterval = setInterval(() => {
      setBackdropIndex((prev) => (prev + 1) % STADIUM_BACKDROPS.length);
    }, 6000);
    return () => clearInterval(bgInterval);
  }, []);

  const matchesSearch = (m: Match) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    if (isMatchDemoLocked(m, isDemo, demoUnlockedIds, todayStr)) return false;
    return (
      m.team1.toLowerCase().includes(q) ||
      m.team2.toLowerCase().includes(q) ||
      m.league.toLowerCase().includes(q) ||
      m.sport.toLowerCase().includes(q)
    );
  };

  const isViewingToday = selectedDate === todayStr;

  // When viewing today: only pending matches scheduled for today (finished matches go to Matchs Passés).
  // When viewing a specific past or future calendar date: show all matches scheduled on that selected date.
  const filteredMatches = matches.filter((m) => {
    if (!matchesSearch(m)) return false;
    if (isViewingToday) {
      return m.date === todayStr && m.status === 'pending';
    }
    return m.date === selectedDate;
  });

  // Matchs Passés: any finished match (won/lost, even published today) or past-date match
  const pastMatches = matches.filter(
    (m) =>
      (m.status === 'won' || m.status === 'lost' || m.date < todayStr) &&
      matchesSearch(m)
  );
  const favoriteMatches = matches.filter(
    (m) => favoriteMatchIds.includes(m.id) && matchesSearch(m)
  );

  const renderMatchCard = (match: Match, keyPrefix: string) => {
    const demoLocked = isMatchDemoLocked(match, isDemo, demoUnlockedIds, todayStr);
    const isLocked = !demoLocked && match.isVip && !user.isVip;
    const isWon = match.status === 'won';
    const isLost = match.status === 'lost';
    const isFavorite = favoriteMatchIds.includes(match.id);

    return (
      <motion.div
        key={`${keyPrefix}-${match.id}`}
        whileTap={{ scale: 0.98 }}
        onClick={() => {
          if (demoLocked) {
            onDemoLockedClick?.();
          } else if (isLocked) {
            onGoToVip();
          } else {
            onSelectMatch(match);
          }
        }}
        className={`p-3.5 rounded-2xl border transition-all cursor-pointer relative overflow-hidden backdrop-blur-md ${
          demoLocked
            ? 'bg-[#121212]/72 border-zinc-700/80'
            : isWon
            ? 'bg-[#00C853]/20 border-[#00C853]'
            : isLost
            ? 'bg-[#FF2D00]/20 border-[#FF2D00]/60'
            : match.isVip
            ? 'bg-[#121212]/68 border-amber-500/45'
            : 'bg-[#121212]/68 border-white/12 hover:border-white/25'
        }`}
      >
        <div className={demoLocked ? 'blur-[7px] select-none pointer-events-none opacity-45' : ''}>
          <div className="flex justify-between items-center text-[10px] mb-2 gap-1.5">
            <div className="flex items-center space-x-1.5 min-w-0">
              <span className="bg-zinc-900/90 text-[#FF7A00] font-bold px-2 py-0.5 rounded-md border border-zinc-800 truncate">
                {match.sport} · {demoLocked ? 'Compétition' : match.league}
              </span>
              {!demoLocked && (isWon || isLost) && (
                <span className="bg-zinc-800 border border-zinc-600 text-white font-bold px-1.5 py-0.5 rounded-md uppercase flex-shrink-0">
                  Fin
                </span>
              )}
              {!demoLocked && match.isLive && match.status === 'pending' && (
                <span className="bg-[#FF2D00]/20 border border-[#FF2D00]/50 text-[#FF2D00] font-bold px-1.5 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0">
                  <Radio size={9} className="animate-pulse" />
                  <span>EN DIRECT</span>
                </span>
              )}
              {!demoLocked && !match.isLive && match.isPreMatch && match.status === 'pending' && (
                <span className="bg-zinc-800/90 text-zinc-300 font-semibold px-1.5 py-0.5 rounded-md flex-shrink-0">
                  Avant-match
                </span>
              )}
            </div>
            <div className="flex items-center space-x-2 flex-shrink-0">
              {match.isVip && (
                <span className="bg-amber-500/20 text-amber-400 font-bold px-1.5 py-0.5 rounded flex items-center space-x-1">
                  <Lock size={10} />
                  <span>VIP</span>
                </span>
              )}
              <span className="text-[#A0A0A0] font-medium tabular-nums">
                {demoLocked
                  ? '--:--'
                  : (isWon || isLost) && match.resolvedDate && match.resolvedTime
                  ? `${match.resolvedDate} • ${match.resolvedTime}`
                  : match.time}
              </span>
              {!demoLocked && (
                <FavoriteHeartButton
                  isFavorite={isFavorite}
                  onToggle={() => onToggleFavorite(match.id)}
                  size={15}
                />
              )}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5 w-2/5">
              <TeamLogo teamName={demoLocked ? 'WD' : match.team1} size="w-8 h-8" />
              <span className="text-xs font-bold text-white truncate">
                {demoLocked ? 'Équipe Domicile' : match.team1}
              </span>
            </div>

            <div className="text-center w-1/5">
              <span className="text-[10px] text-[#A0A0A0] block font-bold">
                {demoLocked
                  ? 'PRONO'
                  : match.prediction
                  ? 'PRONO'
                  : match.isPreMatch && match.score && match.score !== 'À venir'
                  ? 'SCORE EXACT'
                  : 'VS'}
              </span>
              <div
                className={`inline-block px-2 py-0.5 rounded-lg text-xs font-black tabular-nums max-w-full truncate ${
                  demoLocked
                    ? 'bg-zinc-800 text-zinc-400'
                    : isWon
                    ? 'bg-[#00C853] text-white'
                    : isLost
                    ? 'bg-[#FF2D00] text-white'
                    : isLocked
                    ? 'bg-zinc-800 text-amber-400'
                    : 'bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white'
                }`}
              >
                {demoLocked ? '?-?' : isLocked ? '🔒' : match.prediction || match.score}
              </div>
              {!demoLocked && !isLocked && match.prediction && match.score && match.score !== match.prediction && match.score !== 'À venir' && (
                <span className="text-[9px] text-zinc-300 font-semibold block mt-0.5 tabular-nums">
                  {match.isPreMatch && match.status === 'pending' ? `Score exact : ${match.score}` : match.score}
                </span>
              )}
            </div>

            <div className="flex items-center justify-end space-x-2.5 w-2/5">
              <span className="text-xs font-bold text-white truncate text-right">
                {demoLocked ? 'Équipe Ext.' : match.team2}
              </span>
              <TeamLogo teamName={demoLocked ? 'WD' : match.team2} size="w-8 h-8" />
            </div>
          </div>

          <div className="flex justify-between items-center mt-3 pt-2 border-t border-zinc-800/60 text-[11px]">
            <div className="flex items-center space-x-2.5 text-[#A0A0A0] tabular-nums">
              <span>
                Cote: <span className="text-white font-bold">{demoLocked ? '?.??' : match.odds}</span>
              </span>
              {!demoLocked && match.points !== undefined && match.points > 0 && (
                <span className="text-[#FF7A00] font-bold">{match.points} pts</span>
              )}
            </div>
            {demoLocked ? (
              <span className="text-[#FF7A00] font-bold text-[10px]">Verrouillé</span>
            ) : isWon ? (
              <span className="text-[#00C853] font-bold text-[10px]">✅ GAGNÉ</span>
            ) : isLost ? (
              <span className="text-[#FF2D00] font-bold text-[10px]">❌ PERDU</span>
            ) : (
              <div className="text-[#00C853] font-semibold text-[10px] tabular-nums">
                {match.confidence}% Confiance
              </div>
            )}
          </div>
        </div>

        {demoLocked && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/35 backdrop-blur-[2px] p-3 text-center">
            <div className="w-9 h-9 rounded-full bg-zinc-900/95 border border-[#FF7A00]/60 flex items-center justify-center text-[#FF7A00] shadow-lg mb-1.5">
              <Lock size={16} />
            </div>
            <p className="text-xs font-extrabold text-white drop-shadow">
              Pronostic verrouillé
            </p>
            <p className="text-[10px] text-zinc-200 font-medium mt-0.5">
              Créez un compte pour débloquer ce match
            </p>
          </div>
        )}
      </motion.div>
    );
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Aesthetic Stadium Background Layer */}
      <div className="absolute inset-0 w-full h-full pointer-events-none z-0 overflow-hidden">
        <AnimatePresence mode="sync">
          <motion.img
            key={STADIUM_BACKDROPS[backdropIndex].src}
            src={STADIUM_BACKDROPS[backdropIndex].src}
            alt={STADIUM_BACKDROPS[backdropIndex].alt}
            referrerPolicy="no-referrer"
            initial={{ opacity: 0, scale: 1.06 }}
            animate={{ opacity: 0.92, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.6, ease: 'easeInOut' }}
            className="absolute inset-0 w-full h-full object-cover"
          />
        </AnimatePresence>
        {/* Light atmospheric scrim preserving vivid stadium lights & crisp text contrast */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#0A0A0A]/50 via-[#0A0A0A]/20 to-[#0A0A0A]/75" />
      </div>

      {/* Scrollable Foreground Content */}
      <div className="relative z-10 h-full w-full overflow-y-auto overscroll-y-contain scrollbar-none">
        <div className="pb-24 pt-3 px-4 sm:px-6 w-full space-y-5">
        {/* Greeting */}
        <div className="flex justify-between items-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
          <div>
            <p className="text-xs text-zinc-200">Bonjour 👋</p>
            <h2 className="text-lg font-bold text-white">{user.name || 'Parieur Pro'}</h2>
          </div>
          <div className="flex items-center space-x-1.5 bg-zinc-900/70 backdrop-blur-md border border-white/15 px-3 py-1.5 rounded-full">
            <Flame size={14} className="text-[#FF2D00]" />
            <span className="text-xs font-bold text-white">WinDay Live</span>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-3 text-zinc-300" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher un match, une équipe..."
            className="w-full bg-[#121212]/70 backdrop-blur-md border border-white/15 rounded-2xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-zinc-300 focus:border-[#FF2D00] outline-none shadow-inner"
          />
        </div>

        {/* Date Calendar Selector */}
        <div className="bg-[#121212]/72 backdrop-blur-md border border-white/15 rounded-2xl p-3 space-y-2.5 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center space-x-2 min-w-0">
              <Calendar size={15} className="text-[#FF7A00] flex-shrink-0" />
              <span className="text-xs font-bold text-white truncate">
                {formatDisplayDate(selectedDate)}
              </span>
            </div>

            <div className="flex items-center space-x-1.5 flex-shrink-0">
              {!isViewingToday && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayStr)}
                  className="px-2 py-1 rounded-lg bg-[#FF7A00]/20 border border-[#FF7A00]/40 text-[#FF7A00] text-[10px] font-bold hover:bg-[#FF7A00]/30 transition-colors"
                >
                  Auj.
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedDate(shiftDateStr(selectedDate, -1))}
                aria-label="Jour précédent"
                className="p-1.5 rounded-lg bg-zinc-900/90 border border-zinc-700/80 text-zinc-300 hover:text-white hover:border-[#FF7A00] transition-colors"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(shiftDateStr(selectedDate, 1))}
                aria-label="Jour suivant"
                className="p-1.5 rounded-lg bg-zinc-900/90 border border-zinc-700/80 text-zinc-300 hover:text-white hover:border-[#FF7A00] transition-colors"
              >
                <ChevronRight size={14} />
              </button>
              <div className="relative">
                <button
                  type="button"
                  className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-[10px] font-bold flex items-center space-x-1 shadow"
                >
                  <Calendar size={12} />
                  <span>Calendrier</span>
                </button>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    if (e.target.value) setSelectedDate(e.target.value);
                  }}
                  aria-label="Choisir une date dans le calendrier"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {rollingDays.map((dayStr) => {
              const parts = formatShortDayParts(dayStr);
              const isSelected = dayStr === selectedDate;
              const isToday = dayStr === todayStr;
              const hasMatches = matchDatesSet.has(dayStr);

              return (
                <button
                  key={dayStr}
                  type="button"
                  onClick={() => setSelectedDate(dayStr)}
                  className={`py-1.5 px-1 rounded-xl border text-center transition-all relative flex flex-col items-center justify-center ${
                    isSelected
                      ? 'bg-gradient-to-b from-[#FF2D00] to-[#FF7A00] border-transparent text-white shadow-md shadow-[#FF2D00]/30'
                      : isToday
                      ? 'bg-zinc-900/95 border-[#FF7A00]/50 text-white'
                      : 'bg-zinc-900/70 border-zinc-800/90 text-zinc-300 hover:border-zinc-600'
                  }`}
                >
                  <span
                    className={`text-[9px] uppercase font-bold ${
                      isSelected ? 'text-white/90' : 'text-[#A0A0A0]'
                    }`}
                  >
                    {isToday ? 'Auj' : parts.weekday}
                  </span>
                  <span className="text-xs font-black tabular-nums leading-tight mt-0.5">
                    {parts.dayNum}
                  </span>
                  {hasMatches && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                        isSelected ? 'bg-white' : 'bg-[#FF7A00]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Carousel Section */}
        {carouselMatches.length > 0 && searchQuery === '' && isViewingToday && (
          <div className="space-y-2.5">
            <div className="flex justify-between items-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
              <h3 className="text-xs font-bold text-zinc-200 uppercase tracking-wider flex items-center space-x-1.5">
                <Zap size={14} className="text-[#FF7A00]" />
                <span>À la Une / Top Matchs</span>
              </h3>
              <span className="text-[10px] text-[#FF7A00] font-semibold tabular-nums">
                {activeCarouselIndex + 1} / {carouselMatches.length}
              </span>
            </div>

            <div className="relative overflow-hidden rounded-2xl p-[1px] bg-gradient-to-r from-[#FF2D00] to-[#FF7A00]">
              <div className="bg-[#121212]/75 backdrop-blur-md rounded-2xl p-4 relative">
                {(() => {
                  const match = carouselMatches[activeCarouselIndex] || carouselMatches[0];
                  const demoLocked = isMatchDemoLocked(match, isDemo, demoUnlockedIds, todayStr);
                  const isLocked = !demoLocked && match.isVip && !user.isVip;
                  const isFavorite = favoriteMatchIds.includes(match.id);

                  return (
                    <motion.div
                      key={match.id}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => {
                        if (demoLocked) {
                          onDemoLockedClick?.();
                        } else if (isLocked) {
                          onGoToVip();
                        } else {
                          onSelectMatch(match);
                        }
                      }}
                      className="cursor-pointer space-y-3 relative"
                    >
                      <div className={demoLocked ? 'blur-[7px] select-none pointer-events-none opacity-45 space-y-3' : 'space-y-3'}>
                        <div className="flex justify-between items-center text-[11px] gap-1.5">
                          <div className="flex items-center space-x-1.5 min-w-0">
                            <span className="bg-zinc-800 text-[#FF7A00] font-bold px-2 py-0.5 rounded-lg truncate">
                              {match.sport} · {demoLocked ? 'Compétition' : match.league}
                            </span>
                            {!demoLocked && match.isLive && (
                              <span className="bg-[#FF2D00]/20 border border-[#FF2D00]/50 text-[#FF2D00] font-bold px-1.5 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0 text-[10px]">
                                <Radio size={9} className="animate-pulse" />
                                <span>EN DIRECT</span>
                              </span>
                            )}
                            {!demoLocked && !match.isLive && match.isPreMatch && (
                              <span className="bg-zinc-800 text-zinc-300 font-semibold px-1.5 py-0.5 rounded-md flex-shrink-0 text-[10px]">
                                Avant-match
                              </span>
                            )}
                          </div>
                          <div className="flex items-center space-x-2 flex-shrink-0">
                            <span className="text-[#A0A0A0] font-medium tabular-nums">
                              {demoLocked ? '--:--' : `${match.date} • ${match.time}`}
                            </span>
                            {!demoLocked && (
                              <FavoriteHeartButton
                                isFavorite={isFavorite}
                                onToggle={() => onToggleFavorite(match.id)}
                                size={16}
                                className="p-1.5 -m-1 rounded-full hover:bg-zinc-800 transition-colors"
                              />
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between py-2">
                          {/* Team 1 */}
                          <div className="flex flex-col items-center space-y-1.5 w-1/3">
                            <TeamLogo teamName={demoLocked ? 'WD' : match.team1} size="w-12 h-12" />
                            <span className="text-xs font-bold text-white text-center truncate w-full">
                              {demoLocked ? 'Équipe 1' : match.team1}
                            </span>
                          </div>

                          {/* VS & Score */}
                          <div className="flex flex-col items-center justify-center w-1/3">
                            <span className="text-[10px] text-[#A0A0A0] uppercase font-bold mb-1">
                              {demoLocked
                                ? 'PRONO'
                                : match.prediction
                                ? 'PRONO'
                                : match.isPreMatch && match.score && match.score !== 'À venir'
                                ? 'SCORE EXACT'
                                : 'VS'}
                            </span>
                            <div className="bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white px-3 py-1 rounded-xl font-black text-sm shadow-md shadow-[#FF2D00]/30 tabular-nums max-w-full truncate">
                              {demoLocked ? '?-?' : isLocked ? '🔒 VIP' : match.prediction || match.score}
                            </div>
                            {!demoLocked && !isLocked && match.prediction && match.score && match.score !== match.prediction && match.score !== 'À venir' && (
                              <span className="text-[10px] text-zinc-300 font-semibold mt-1 tabular-nums">
                                {match.isPreMatch ? 'Score exact' : 'Score'} : {match.score}
                              </span>
                            )}
                          </div>

                          {/* Team 2 */}
                          <div className="flex flex-col items-center space-y-1.5 w-1/3">
                            <TeamLogo teamName={demoLocked ? 'WD' : match.team2} size="w-12 h-12" />
                            <span className="text-xs font-bold text-white text-center truncate w-full">
                              {demoLocked ? 'Équipe 2' : match.team2}
                            </span>
                          </div>
                        </div>

                        <div className="flex justify-between items-center pt-2 border-t border-zinc-800/80 text-xs">
                          <div className="flex items-center space-x-2.5 tabular-nums">
                            <span>
                              <span className="text-[#A0A0A0]">Cote:</span>{' '}
                              <span className="text-white font-bold">{demoLocked ? '?.??' : match.odds}</span>
                            </span>
                            {!demoLocked && match.points !== undefined && match.points > 0 && (
                              <span className="text-[#FF7A00] font-bold">{match.points} pts</span>
                            )}
                          </div>
                          <div className="flex items-center space-x-1.5 tabular-nums">
                            <Target size={14} className="text-[#00C853]" />
                            <span className="text-[#00C853] font-bold">
                              {demoLocked ? '--%' : `${match.confidence}%`} Confiance
                            </span>
                          </div>
                        </div>
                      </div>

                      {demoLocked && (
                        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/35 backdrop-blur-[2px] rounded-xl p-4 text-center">
                          <div className="w-10 h-10 rounded-full bg-zinc-900/95 border border-[#FF7A00]/60 flex items-center justify-center text-[#FF7A00] shadow-lg mb-1.5">
                            <Lock size={18} />
                          </div>
                          <p className="text-xs font-extrabold text-white">Pronostic verrouillé</p>
                          <p className="text-[10px] text-zinc-200 font-medium mt-0.5">
                            Créez un compte pour débloquer tous les matchs à la une
                          </p>
                        </div>
                      )}
                    </motion.div>
                  );
                })()}
              </div>
            </div>
          </div>
        )}

        {/* Mes Favoris Section */}
        <div className="space-y-3">
          <div className="flex justify-between items-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            <h3 className="text-xs font-bold text-zinc-200 uppercase tracking-wider flex items-center space-x-1.5">
              <Heart size={14} className="text-[#FF2D00] fill-[#FF2D00]" />
              <span>Mes Favoris ({favoriteMatches.length})</span>
            </h3>
          </div>

          {favoriteMatches.length === 0 ? (
            <div className="bg-[#121212]/65 backdrop-blur-md border border-white/12 rounded-2xl p-4 flex items-center space-x-3">
              <div className="w-9 h-9 rounded-xl bg-zinc-900/85 border border-zinc-800 flex items-center justify-center flex-shrink-0">
                <Heart size={16} className="text-[#FF2D00]" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Aucun match en favori</p>
                <p className="text-[11px] text-zinc-300">
                  Appuyez sur le cœur d'un match pour le sauvegarder ici.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {favoriteMatches.map((match) => renderMatchCard(match, 'fav'))}
            </div>
          )}
        </div>

        {/* Matchs du Jour / Date Filtrée Section */}
        <div className="space-y-3">
          <div className="flex justify-between items-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            <h3 className="text-xs font-bold text-zinc-200 uppercase tracking-wider flex items-center space-x-1.5">
              <Trophy size={14} className="text-[#FF2D00]" />
              <span>
                {isViewingToday
                  ? `Matchs du Jour (${filteredMatches.length})`
                  : selectedDate > todayStr
                  ? `À venir · ${formatDisplayDate(selectedDate)} (${filteredMatches.length})`
                  : `Pronostics · ${formatDisplayDate(selectedDate)} (${filteredMatches.length})`}
              </span>
            </h3>
          </div>

          {filteredMatches.length === 0 ? (
            <div className="bg-[#121212]/65 backdrop-blur-md border border-white/12 rounded-2xl p-8 text-center space-y-3">
              <Trophy size={36} className="mx-auto text-zinc-400" />
              <p className="text-sm font-bold text-white">
                {isViewingToday
                  ? 'Aucun match pour le moment'
                  : `Aucun pronostic pour le ${formatDisplayDate(selectedDate)}`}
              </p>
              <p className="text-xs text-zinc-300">
                {isViewingToday
                  ? "Les pronostics du jour seront publiés très prochainement par l'Admin."
                  : 'Sélectionnez une autre date dans le calendrier pour voir les matchs passés ou à venir.'}
              </p>
              {!isViewingToday && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayStr)}
                  className="mt-1 px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold shadow"
                >
                  Revenir à aujourd'hui
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredMatches.map((match) => renderMatchCard(match, 'day'))}
            </div>
          )}
        </div>

        {/* Matchs Passés Section */}
        <div className="space-y-3">
          <div className="flex justify-between items-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            <h3 className="text-xs font-bold text-zinc-200 uppercase tracking-wider flex items-center space-x-1.5">
              <History size={14} className="text-[#FF7A00]" />
              <span>Matchs Passés ({pastMatches.length})</span>
            </h3>
          </div>

          {pastMatches.length === 0 ? (
            <div className="bg-[#121212]/65 backdrop-blur-md border border-white/12 rounded-2xl p-4 flex items-center space-x-3">
              <div className="w-9 h-9 rounded-xl bg-zinc-900/85 border border-zinc-800 flex items-center justify-center flex-shrink-0">
                <History size={16} className="text-[#FF7A00]" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Aucun match passé</p>
                <p className="text-[11px] text-zinc-300">
                  Les matchs déclarés gagnés ou perdus (Fin) s'affichent automatiquement ici.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {pastMatches.map((match) => renderMatchCard(match, 'past'))}
            </div>
          )}
        </div>
      </div>
    </div>
    </div>
  );
}
