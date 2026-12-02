import React, { useState, useEffect, useRef } from 'react';
import { Bell, LogIn, UserPlus, Crown } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { UserProfile } from '../types';

interface HeaderProps {
  unreadCount: number;
  onOpenNotifications: () => void;
  onTriggerAdminAccess: () => void;
  user: UserProfile;
  onLogout: () => void;
  visible?: boolean;
  hasLiveMatch?: boolean;
  liveMatchCount?: number;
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
  onTriggerAdminAccess,
  user,
  onLogout,
  visible = true,
  hasLiveMatch = false,
  liveMatchCount = 0,
}: HeaderProps) {
  const [logoClicks, setLogoClicks] = useState(0);
  const [countryCode, setCountryCode] = useState('cd');
  const [countryName, setCountryName] = useState('Congo');
  const [showCountryTooltip, setShowCountryTooltip] = useState(false);
  const flagContainerRef = useRef<HTMLDivElement | null>(null);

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
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      aria-hidden={!visible}
      className={`fixed top-0 left-0 right-0 w-full bg-[#0A0A0A]/95 backdrop-blur-md border-b border-zinc-800/80 z-40 ${
        visible ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      <div
        className="w-full bg-gradient-to-r from-[#FF2D00] to-[#FF7A00]"
        style={{ height: 'max(env(safe-area-inset-top, 0px), 3px)' }}
      />
      <div className="w-full px-4 py-3 flex justify-between items-center">
      <div className="flex items-center space-x-2.5">
        <div
          onClick={handleLogoClick}
          className="flex items-center space-x-2 cursor-pointer select-none"
          title={hasLiveMatch ? `WinDay · ${liveMatchCount || 1} match en direct` : 'WinDay'}
        >
          <div className="relative flex-shrink-0">
            <div
              className={`w-8 h-8 rounded-lg overflow-hidden shadow-md flex-shrink-0 transition-all ${
                hasLiveMatch
                  ? 'border border-[#FF2D00] ring-2 ring-[#FF2D00]/45 shadow-[#FF2D00]/40'
                  : 'border border-[#FF2D00]/50 shadow-[#FF2D00]/20'
              }`}
            >
              <img
                src="/assets/aistudio/IMG-20261130-WA1460_cdd03570.jpg"
                alt="WinDay Logo"
                className="w-full h-full object-cover"
              />
            </div>
            {hasLiveMatch && (
              <span
                aria-label="Match en direct"
                className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 bg-[#FF2D00] text-white text-[7px] font-black uppercase tracking-wider px-1.5 py-[1px] rounded border border-[#0A0A0A] shadow-md shadow-[#FF2D00]/60 inline-flex items-center space-x-0.5 whitespace-nowrap z-10"
              >
                <span className="w-1 h-1 rounded-full bg-white animate-ping" />
                <span>DIRECT</span>
              </span>
            )}
          </div>
          <div>
            <div className="overflow-hidden py-0.5">
              <motion.h1
                animate={{ x: [-15, 15, -15], opacity: [0.3, 1, 0.3] }}
                transition={{ repeat: Infinity, duration: 4, ease: 'easeInOut' }}
                className="text-lg font-black tracking-tight text-white font-sans whitespace-nowrap"
              >
                WinDay
              </motion.h1>
            </div>
          </div>
        </div>

        {/* Drapeau du pays détecté */}
        <div ref={flagContainerRef} className="relative flex-shrink-0">
          <button
            type="button"
            onClick={() => setShowCountryTooltip((prev) => !prev)}
            aria-label={`Pays détecté : ${countryName}`}
            className="w-[28px] h-[28px] rounded-[50%] border-2 border-white overflow-hidden shadow-md bg-zinc-900 flex items-center justify-center active:scale-95 transition-transform"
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
                initial={{ opacity: 0, y: -4, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.95 }}
                transition={{ duration: 0.16 }}
                role="tooltip"
                className="absolute top-full left-0 mt-2 z-50 whitespace-nowrap bg-zinc-900/95 backdrop-blur-md border border-zinc-700 text-white text-[11px] font-semibold px-2.5 py-1.5 rounded-xl shadow-xl"
              >
                Pays détecté : <span className="text-[#FF7A00] font-bold">{countryName}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="flex items-center space-x-2">
        {user.isVip && (
          <div className="px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-400 to-[#FF7A00] text-black text-[10px] font-black uppercase tracking-wider flex items-center space-x-1 shadow-md shadow-amber-500/30">
            <Crown size={12} className="fill-black" />
            <span>VIP</span>
          </div>
        )}
        {isDemo && (
          <div className="flex items-center space-x-1.5">
            <button
              onClick={onLogout}
              className="px-2.5 py-1.5 bg-[#FF7A00] text-white text-[10px] font-bold rounded-lg shadow hover:opacity-90 transition-all flex items-center space-x-1"
            >
              <LogIn size={12} />
              <span>Se connecter</span>
            </button>
            <button
              onClick={onLogout}
              className="px-2.5 py-1.5 bg-[#FF2D00] text-white text-[10px] font-bold rounded-lg shadow hover:opacity-90 transition-all flex items-center space-x-1"
            >
              <UserPlus size={12} />
              <span>S'inscrire</span>
            </button>
          </div>
        )}

        <a
          href="https://wa.me/243978029199"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Contacter sur WhatsApp"
          title="WhatsApp"
          className="relative p-2 rounded-xl bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 hover:border-[#25D366]/50 transition-all flex items-center justify-center"
        >
          <svg
            viewBox="0 0 32 32"
            width="18"
            height="18"
            fill="none"
            aria-hidden="true"
          >
            <path
              fill="#25D366"
              d="M16 3C8.82 3 3 8.82 3 16c0 2.29.6 4.53 1.74 6.51L3 29l6.65-1.72A12.94 12.94 0 0 0 16 29c7.18 0 13-5.82 13-13S23.18 3 16 3Z"
            />
            <path
              fill="#FFFFFF"
              d="M22.39 19.35c-.35-.18-2.06-1.02-2.38-1.13-.32-.12-.55-.18-.78.18-.23.35-.9 1.13-1.1 1.37-.2.23-.41.26-.76.09-.35-.18-1.48-.55-2.82-1.74-1.04-.93-1.74-2.08-1.95-2.43-.2-.35-.02-.54.15-.72.16-.16.35-.41.52-.61.18-.2.23-.35.35-.58.12-.23.06-.44-.03-.61-.09-.18-.78-1.88-1.07-2.58-.28-.68-.57-.58-.78-.59h-.67c-.23 0-.61.09-.93.44-.32.35-1.22 1.19-1.22 2.9 0 1.71 1.25 3.36 1.42 3.59.18.23 2.45 3.74 5.94 5.25.83.36 1.48.57 1.98.73.83.26 1.59.23 2.19.14.67-.1 2.06-.84 2.35-1.66.29-.81.29-1.51.2-1.66-.08-.14-.31-.23-.66-.41Z"
            />
          </svg>
        </a>

        <button
          onClick={onOpenNotifications}
          className="relative p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-white hover:bg-zinc-800 transition-all"
        >
          <Bell size={18} className={unreadCount > 0 ? 'text-[#FF7A00]' : 'text-[#A0A0A0]'} />
          
          {unreadCount > 0 && (
            <>
              {/* Blinking orange-red dot */}
              <motion.span
                animate={{ scale: [1, 1.4, 1], opacity: [1, 0.4, 1] }}
                transition={{ repeat: Infinity, duration: 1.5 }}
                className="absolute top-1 right-1 w-2.5 h-2.5 bg-[#FF2D00] rounded-full"
              />
              <span className="absolute -top-1 -right-1 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full border border-black shadow-md">
                {unreadCount}
              </span>
            </>
          )}
        </button>
      </div>
      </div>
    </motion.header>
  );
}
