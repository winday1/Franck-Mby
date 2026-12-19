import React, { useState, useEffect, useRef } from 'react';
import { Bell, LogIn, Sparkles, UserPlus } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { UserProfile } from '../types';
import { CustomLogo } from './CustomLogo';

interface HeaderProps {
  unreadCount: number;
  onOpenNotifications: () => void;
  onOpenAi?: () => void;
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
  onOpenAi,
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

        {/* Right: Auth buttons (demo), WhatsApp & Notification Bell */}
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
            <button
              type="button"
              onClick={onOpenAi}
              aria-label="Ouvrir WeScore IA"
              title="WeScore IA"
              className="h-8 px-2.5 rounded-full bg-white/15 hover:bg-white/25 active:scale-95 border border-white/30 text-white text-[11px] font-black flex items-center space-x-1 transition-all whitespace-nowrap shrink-0"
            >
              <Sparkles size={13} className="text-[#4ADE80]" />
              <span>IA</span>
            </button>
          )}

          <a
            href="https://wa.me/243978029199"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Contacter sur WhatsApp"
            title="WhatsApp"
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/15 active:bg-white/25 transition-colors flex items-center justify-center"
          >
            <svg viewBox="0 0 32 32" width="19" height="19" fill="none" aria-hidden="true">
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
