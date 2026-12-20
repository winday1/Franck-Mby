import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Bell, LogIn, UserPlus, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Match, UserProfile } from '../types';
import { CustomLogo } from './CustomLogo';
import { playNotificationChime } from '../utils/pushNotifications';

export interface WeScoreAiBubblePayload {
  kind: 'match' | 'player';
  prompt: string;
  title: string;
  subtitle: string;
  badge: string;
  photoUrl?: string;
  initials?: string;
}

interface BeSoccerPlayerHighlight {
  name: string;
  club: string;
  elo: number;
  photoUrl: string;
  initials: string;
}

// Real player ratings verified directly from BeSoccer ELO rankings
const BESOCCER_TOP_PLAYERS: BeSoccerPlayerHighlight[] = [
  {
    name: 'Erling Haaland',
    club: 'Man City',
    elo: 97,
    photoUrl: '/assets/players/haaland.jpg',
    initials: 'EH',
  },
  {
    name: 'Kylian Mbappé',
    club: 'Real Madrid',
    elo: 94,
    photoUrl: '/assets/players/mbappe.jpg',
    initials: 'KM',
  },
  {
    name: 'Lamine Yamal',
    club: 'FC Barcelone',
    elo: 91,
    photoUrl: '/assets/players/yamal.jpg',
    initials: 'LY',
  },
  {
    name: 'Jude Bellingham',
    club: 'Real Madrid',
    elo: 91,
    photoUrl: '/assets/players/bellingham.jpg',
    initials: 'JB',
  },
  {
    name: 'Vinícius Júnior',
    club: 'Real Madrid',
    elo: 90,
    photoUrl: '/assets/players/vinicius.jpg',
    initials: 'VJ',
  },
  {
    name: 'Bukayo Saka',
    club: 'Arsenal',
    elo: 90,
    photoUrl: '/assets/players/saka.jpg',
    initials: 'BS',
  },
];

export function WeScoreAiHeadAvatar({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="block shrink-0"
    >
      <defs>
        <linearGradient id="wsAiBg" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#054A25" />
          <stop offset="55%" stopColor="#009E40" />
          <stop offset="100%" stopColor="#0052A5" />
        </linearGradient>
      </defs>
      {/* Profile Circle */}
      <circle cx="20" cy="20" r="19" fill="url(#wsAiBg)" stroke="#FFFFFF" strokeOpacity="0.85" strokeWidth="1.6" />
      {/* Antenna */}
      <line x1="20" y1="6.5" x2="20" y2="10.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="20" cy="5.8" r="2" fill="#4ADE80" />
      {/* Ear Nodes */}
      <rect x="7.5" y="16.5" width="2.8" height="8" rx="1.4" fill="#93C5FD" />
      <rect x="29.7" y="16.5" width="2.8" height="8" rx="1.4" fill="#4ADE80" />
      {/* Head Shell */}
      <rect x="10.2" y="10.8" width="19.6" height="17.8" rx="6.2" fill="#F8FAFC" />
      {/* Dark Visor */}
      <rect x="12.5" y="14.5" width="15" height="8.2" rx="3.5" fill="#0B1B2E" />
      {/* Expressive Eyes */}
      <circle cx="16.8" cy="18.6" r="2.1" fill="#4ADE80" />
      <circle cx="23.2" cy="18.6" r="2.1" fill="#38BDF8" />
      <circle cx="17.4" cy="17.9" r="0.65" fill="#FFFFFF" />
      <circle cx="23.8" cy="17.9" r="0.65" fill="#FFFFFF" />
      {/* Friendly Smile */}
      <path
        d="M16.5 25.1C17.6 26.2 22.4 26.2 23.5 25.1"
        stroke="#0F172A"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface HeaderProps {
  unreadCount: number;
  onOpenNotifications: () => void;
  onOpenAi?: (initialPrompt?: string) => void;
  onTriggerAdminAccess: () => void;
  user: UserProfile;
  onLogout: () => void;
  visible?: boolean;
  hasLiveMatch?: boolean;
  liveMatchCount?: number;
  matches?: Match[];
}

function resolveFrenchCountryName(code: string, apiName?: string): string {
  const upper = code.trim().toUpperCase();
  if (upper === 'CD') return 'Congo';
  try {
    const displayNames = new Intl.DisplayNames(['fr'], { type: 'region' });
    const localized = displayNames.of(upper);
    if (localized) return localized;
  } catch {
    // Ignore Intl fallback failure
  }
  return apiName || upper || 'Congo';
}

export function Header({
  unreadCount,
  onOpenNotifications,
  onOpenAi,
  onTriggerAdminAccess,
  user,
  onLogout,
  visible = true,
  hasLiveMatch = false,
  liveMatchCount = 0,
  matches = [],
}: HeaderProps) {
  const [logoClicks, setLogoClicks] = useState(0);
  const [countryCode, setCountryCode] = useState('cd');
  const [countryName, setCountryName] = useState('Congo');
  const [showCountryTooltip, setShowCountryTooltip] = useState(false);
  const flagContainerRef = useRef<HTMLDivElement | null>(null);

  // Occasional AI Head speech bubble (calm cadence so it never spams)
  const [activeBubble, setActiveBubble] = useState<WeScoreAiBubblePayload | null>(null);
  const [bubbleImgFailed, setBubbleImgFailed] = useState(false);
  const bubbleStepRef = useRef(0);

  const candidateBubbles = useMemo<WeScoreAiBubblePayload[]>(() => {
    const list: WeScoreAiBubblePayload[] = [];
    const topMatch =
      matches.find((m) => m.status === 'pending' && m.isLive) ||
      matches.find((m) => m.status === 'pending' && Boolean(m.prediction));

    BESOCCER_TOP_PLAYERS.forEach((p, idx) => {
      list.push({
        kind: 'player',
        title: p.name,
        subtitle: `${p.club} · Niveau BeSoccer`,
        badge: `ELO ${p.elo}`,
        photoUrl: p.photoUrl,
        initials: p.initials,
        prompt: `Analyse le niveau actuel de ${p.name} (${p.club}, ELO BeSoccer ${p.elo}) et son impact potentiel sur ses prochains matchs.`,
      });
      if (idx === 0 && topMatch) {
        list.push({
          kind: 'match',
          title: `${topMatch.team1} vs ${topMatch.team2}`,
          subtitle: topMatch.prediction
            ? `Prono : ${topMatch.prediction} · ${topMatch.confidence}%`
            : topMatch.league,
          badge: topMatch.isLive ? 'Direct' : 'Analyse',
          prompt: `Donne-moi une analyse rapide et prudente pour le match ${topMatch.team1} vs ${topMatch.team2} (${topMatch.league}).`,
        });
      }
    });

    return list;
  }, [matches]);

  const onOpenAiRef = useRef(onOpenAi);
  const candidateBubblesRef = useRef<WeScoreAiBubblePayload[]>(candidateBubbles);
  useEffect(() => {
    onOpenAiRef.current = onOpenAi;
  }, [onOpenAi]);
  useEffect(() => {
    candidateBubblesRef.current = candidateBubbles;
  }, [candidateBubbles]);

  // Guaranteed auto-dismiss: once a bubble opens, it ALWAYS disappears after 6.5s
  useEffect(() => {
    if (!activeBubble) return;
    const autoHide = setTimeout(() => {
      setActiveBubble(null);
    }, 6500);
    return () => clearTimeout(autoHide);
  }, [activeBubble]);

  // Calm periodic scheduler decoupled from parent re-renders
  useEffect(() => {
    if (!visible) {
      setActiveBubble(null);
      return;
    }

    let cancelled = false;
    let nextTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleNext = (delayMs: number) => {
      nextTimer = setTimeout(() => {
        if (cancelled) return;
        const list = candidateBubblesRef.current;
        if (onOpenAiRef.current && list.length > 0) {
          const item = list[bubbleStepRef.current % list.length];
          bubbleStepRef.current += 1;
          setBubbleImgFailed(false);
          setActiveBubble(item);
          playNotificationChime('general');
        }
        // Calm 2-minute interval before the next occasional tip
        scheduleNext(120_000);
      }, delayMs);
    };

    scheduleNext(10_000);

    return () => {
      cancelled = true;
      if (nextTimer) clearTimeout(nextTimer);
    };
  }, [visible]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    fetch('https://ipapi.co/json/', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || typeof data.country_code !== 'string') return;
        const cleanCode = data.country_code.trim().toLowerCase();
        if (!/^[a-z]{2}$/.test(cleanCode)) return;
        setCountryCode(cleanCode);
        setCountryName(resolveFrenchCountryName(cleanCode, data.country_name));
      })
      .catch(() => {
        // Fallback already defaults to Congo (cd) without blocking the app
      })
      .finally(() => {
        clearTimeout(timeoutId);
      });

    return () => {
      active = false;
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!showCountryTooltip) return;
    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      if (
        flagContainerRef.current &&
        !flagContainerRef.current.contains(e.target as Node)
      ) {
        setShowCountryTooltip(false);
      }
    };
    const timer = setTimeout(() => setShowCountryTooltip(false), 3500);
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, [showCountryTooltip]);

  const handleLogoClick = () => {
    const newCount = logoClicks + 1;
    setLogoClicks(newCount);
    if (newCount >= 5) {
      setLogoClicks(0);
      onTriggerAdminAccess();
    }
  };

  const isDemo = user.name === 'Utilisateur Démo';

  return (
    <motion.header
      initial={false}
      animate={{
        y: visible ? 0 : '-105%',
        opacity: visible ? 1 : 0,
      }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      aria-hidden={!visible}
      className={`fixed top-0 left-0 right-0 w-full bg-gradient-to-r from-[#054A25] via-[#007D34] to-[#0052A5] border-b border-black/15 shadow-sm z-40 ${
        visible ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      {/* Safe-area top strip matching BeSoccer emerald bar */}
      <div
        className="w-full"
        style={{ height: 'env(safe-area-inset-top, 0px)' }}
      />

      <div className="max-w-5xl mx-auto w-full px-3 sm:px-4 h-[52px] flex justify-between items-center gap-2">
        {/* Left: Official WeScore Logo + Live Indicator Dot + Country Flag */}
        <div className="flex items-center space-x-2.5 min-w-0">
          <button
            type="button"
            onClick={handleLogoClick}
            className="flex items-center cursor-pointer select-none shrink-0 focus:outline-none"
            title={hasLiveMatch ? `WeScore · ${liveMatchCount || 1} match en direct` : 'WeScore'}
            aria-label="WeScore"
          >
            <CustomLogo
              height="30px"
              className="max-w-[138px] sm:max-w-[154px] rounded-md overflow-hidden shadow-sm ring-1 ring-white/25"
            />
          </button>

          {hasLiveMatch && (
            <span className="hidden xs:inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-black/25 text-white text-[10px] font-bold uppercase tracking-wide whitespace-nowrap shrink-0 tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] animate-pulse" />
              <span>{liveMatchCount} Live</span>
            </span>
          )}

          {/* Detected country flag */}
          <div ref={flagContainerRef} className="relative flex-shrink-0">
            <button
              type="button"
              onClick={() => setShowCountryTooltip((prev) => !prev)}
              aria-label={`Pays détecté : ${countryName}`}
              className="w-7 h-7 rounded-full border border-white/60 overflow-hidden bg-slate-900/40 flex items-center justify-center active:scale-95 transition-transform"
            >
              <img
                src={`https://flagcdn.com/w80/${countryCode}.png`}
                alt={countryName}
                onError={(e) => {
                  const img = e.currentTarget;
                  if (!img.src.endsWith('/cd.png')) {
                    img.src = 'https://flagcdn.com/w80/cd.png';
                    setCountryCode('cd');
                    setCountryName('Congo');
                  }
                }}
                className="w-full h-full object-cover"
              />
            </button>

            <AnimatePresence>
              {showCountryTooltip && (
                <motion.div
                  initial={{ opacity: 0, y: -4, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  role="tooltip"
                  className="absolute top-full left-0 mt-2 z-50 whitespace-nowrap bg-white border border-slate-200 text-slate-900 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg shadow-lg"
                >
                  Pays détecté : <span className="text-[#009E40] font-bold">{countryName}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Right: Auth buttons (demo), AI Head Profile (with occasional speech bubble) & Notification Bell */}
        <div className="flex items-center space-x-1.5 shrink-0">
          {isDemo && (
            <div className="flex items-center space-x-1.5 mr-0.5">
              <button
                type="button"
                onClick={onLogout}
                className="min-h-[34px] px-2.5 bg-white text-[#007A33] text-[11px] font-extrabold rounded-md shadow-xs hover:bg-emerald-50 transition-colors flex items-center space-x-1 whitespace-nowrap shrink-0"
              >
                <LogIn size={12} />
                <span>Connexion</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="hidden sm:inline-flex min-h-[34px] px-2.5 bg-[#0052A5] border border-white/30 text-white text-[11px] font-bold rounded-md hover:bg-[#00448A] transition-colors items-center space-x-1 whitespace-nowrap shrink-0"
              >
                <UserPlus size={12} />
                <span>S&apos;inscrire</span>
              </button>
            </div>
          )}

          {onOpenAi && (
            <div className="relative flex-shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveBubble(null);
                  onOpenAi();
                }}
                aria-label="Ouvrir le profil WeScore IA"
                title="WeScore IA"
                className="relative w-9 h-9 rounded-full flex items-center justify-center hover:scale-105 active:scale-95 transition-transform focus:outline-none"
              >
                <WeScoreAiHeadAvatar size={34} />
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#4ADE80] border-[1.5px] border-[#054A25]" />
              </button>

              {/* Occasional Speech Bubble dropping down from the AI Head */}
              <AnimatePresence>
                {activeBubble && (
                  <motion.div
                    key={`${activeBubble.kind}-${activeBubble.title}`}
                    initial={{ opacity: 0, y: -6, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.94 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute top-full right-0 mt-2.5 z-50 w-[236px] sm:w-[258px]"
                  >
                    {/* Speech bubble tail pointing up to AI Head */}
                    <div className="absolute -top-1.5 right-3.5 w-3 h-3 bg-white border-l border-t border-slate-200 rotate-45" />

                    <div className="relative bg-white border border-slate-200 rounded-2xl shadow-xl p-2.5 flex items-center gap-2.5 text-slate-900">
                      <button
                        type="button"
                        onClick={() => {
                          const prompt = activeBubble.prompt;
                          setActiveBubble(null);
                          onOpenAi(prompt);
                        }}
                        className="flex-1 min-w-0 flex items-center gap-2.5 text-left"
                      >
                        {activeBubble.kind === 'player' ? (
                          <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-[#009E40] bg-slate-100 shrink-0 flex items-center justify-center">
                            {activeBubble.photoUrl && !bubbleImgFailed ? (
                              <img
                                key={activeBubble.photoUrl}
                                src={activeBubble.photoUrl}
                                alt={activeBubble.title}
                                onError={() => setBubbleImgFailed(true)}
                                className="w-full h-full object-cover object-top"
                              />
                            ) : (
                              <span className="text-[11px] font-black text-[#0052A5]">
                                {activeBubble.initials}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-emerald-50 border border-emerald-200">
                            <WeScoreAiHeadAvatar size={30} />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-[12px] font-black text-slate-900 truncate">
                              {activeBubble.title}
                            </p>
                            <span
                              className={`text-[9.5px] font-black px-1.5 py-0.5 rounded shrink-0 tabular-nums ${
                                activeBubble.kind === 'player'
                                  ? 'bg-[#0052A5] text-white'
                                  : 'bg-[#009E40] text-white'
                              }`}
                            >
                              {activeBubble.badge}
                            </span>
                          </div>
                          <p className="text-[10.5px] text-slate-600 truncate mt-0.5">
                            {activeBubble.subtitle}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveBubble(null)}
                        aria-label="Fermer le message IA"
                        className="p-1 -mr-1 -mt-5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Ouvrir les notifications"
            className="relative min-h-[40px] min-w-[40px] rounded-full text-white hover:bg-white/15 active:bg-white/25 transition-colors flex items-center justify-center"
          >
            <Bell size={19} strokeWidth={2.2} />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 bg-[#DC2626] text-white text-[9px] font-black min-w-[16px] h-[16px] px-1 rounded-full flex items-center justify-center border border-white/90 tabular-nums">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </motion.header>
  );
}
