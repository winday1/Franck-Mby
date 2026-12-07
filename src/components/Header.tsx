import React, { useState, useEffect, useRef } from 'react';
import { Bell, LogIn, UserPlus } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { UserProfile } from '../types';
import { CustomLogo } from './CustomLogo';
import christmasHeaderBanner from '../assets/images/christmas_header_banner_1796652493239.jpg';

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

const HEADER_TWINKLE_LIGHTS = [
  { id: 'hl-1', left: '22%', top: '30%', color: '#FDE047', delay: 0 },
  { id: 'hl-2', left: '28%', top: '55%', color: '#FCA5A5', delay: 0.45 },
  { id: 'hl-3', left: '34%', top: '40%', color: '#FBBF24', delay: 0.9 },
  { id: 'hl-4', left: '41%', top: '65%', color: '#86EFAC', delay: 0.3 },
  { id: 'hl-5', left: '53%', top: '35%', color: '#FDE047', delay: 0.7 },
  { id: 'hl-6', left: '66%', top: '58%', color: '#F87171', delay: 1.1 },
  { id: 'hl-7', left: '78%', top: '42%', color: '#FDE047', delay: 0.6 },
];

const HEADER_SNOWFLAKES = [
  { id: 'hs-1', left: '12%', size: 4, duration: 4.4, delay: 0 },
  { id: 'hs-2', left: '27%', size: 5, duration: 5.2, delay: 0.8 },
  { id: 'hs-3', left: '44%', size: 3.5, duration: 4.1, delay: 1.5 },
  { id: 'hs-4', left: '59%', size: 4.5, duration: 4.9, delay: 0.4 },
  { id: 'hs-5', left: '74%', size: 4, duration: 5.4, delay: 1.1 },
  { id: 'hs-6', left: '89%', size: 5, duration: 4.6, delay: 1.9 },
];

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
  const shouldReduceMotion = useReducedMotion();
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
      className={`fixed top-0 left-0 right-0 w-full bg-[#091524] border-b border-amber-300/35 shadow-md z-40 ${
        visible ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      {/* Festive Christmas Tree & Santa Items Animated Backdrop */}
      <div
        aria-hidden="true"
        className="absolute inset-0 overflow-hidden pointer-events-none"
      >
        <img
          src={christmasHeaderBanner}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-[center_42%] opacity-90"
        />

        {/* Warm animated tree illumination glow */}
        {!shouldReduceMotion && (
          <motion.div
            animate={{ opacity: [0.35, 0.72, 0.35] }}
            transition={{ repeat: Infinity, duration: 2.8, ease: 'easeInOut' }}
            className="absolute inset-0 bg-[radial-gradient(circle_at_30%_55%,rgba(250,204,21,0.34),transparent_52%)]"
          />
        )}

        {/* Measured contrast scrim */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#071422]/65 via-[#091B2C]/35 to-[#061A14]/65" />

        {/* Animated twinkling Christmas tree fairy lights */}
        {!shouldReduceMotion &&
          HEADER_TWINKLE_LIGHTS.map((light) => (
            <motion.span
              key={light.id}
              animate={{
                opacity: [0.25, 1, 0.3],
                scale: [0.85, 1.35, 0.85],
              }}
              transition={{
                repeat: Infinity,
                duration: 1.7,
                delay: light.delay,
                ease: 'easeInOut',
              }}
              style={{
                left: light.left,
                top: light.top,
                backgroundColor: light.color,
                boxShadow: `0 0 8px 2px ${light.color}`,
              }}
              className="absolute w-1.5 h-1.5 rounded-full"
            />
          ))}

        {/* Falling header snowflakes */}
        {!shouldReduceMotion &&
          HEADER_SNOWFLAKES.map((flake) => (
            <motion.span
              key={flake.id}
              initial={{ y: -8, opacity: 0 }}
              animate={{ y: 66, opacity: [0, 0.9, 0.9, 0] }}
              transition={{
                repeat: Infinity,
                duration: flake.duration,
                delay: flake.delay,
                ease: 'linear',
              }}
              style={{
                left: flake.left,
                width: `${flake.size}px`,
                height: `${flake.size}px`,
              }}
              className="absolute rounded-full bg-white/90 shadow-[0_0_4px_rgba(255,255,255,0.85)]"
            />
          ))}
      </div>

      {/* Top WeScore sky-blue & turf-green festive bar */}
      <div
        className="relative z-10 w-full bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#16A34A]"
        style={{ height: 'max(env(safe-area-inset-top, 0px), 3px)' }}
      />

      <div className="relative z-10 max-w-6xl mx-auto w-full px-4 pt-3 pb-2.5 flex justify-between items-center">
        <div className="flex items-center space-x-2.5">
          <div
            onClick={handleLogoClick}
            className="flex items-center space-x-2 cursor-pointer select-none overflow-visible"
            title={hasLiveMatch ? `WeScore · ${liveMatchCount || 1} match en direct` : 'WeScore'}
          >
            <div className="flex items-center overflow-hidden">
              <CustomLogo
                height="31px"
                className="max-w-[144px] sm:max-w-[164px] rounded-lg overflow-hidden shadow-md"
              />
            </div>
          </div>

          {/* Drapeau du pays détecté */}
          <div ref={flagContainerRef} className="relative flex-shrink-0">
            <button
              type="button"
              onClick={() => setShowCountryTooltip((prev) => !prev)}
              aria-label={`Pays détecté : ${countryName}`}
              className="w-[30px] h-[30px] rounded-[50%] border-2 border-white/75 overflow-hidden shadow-md bg-slate-900 flex items-center justify-center active:scale-95 transition-transform"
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
                  className="absolute top-full left-0 mt-2 z-50 whitespace-nowrap bg-white/95 backdrop-blur-md border border-slate-200 text-slate-900 text-[11px] font-semibold px-2.5 py-1.5 rounded-xl shadow-xl"
                >
                  Pays détecté : <span className="text-[#0284C7] font-bold">{countryName}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          {isDemo && (
            <div className="flex items-center space-x-1.5">
              <button
                onClick={onLogout}
                className="min-h-[38px] px-2.5 py-1.5 bg-[#0EA5E9] text-white text-[10px] font-bold rounded-lg shadow hover:opacity-90 transition-all flex items-center space-x-1 whitespace-nowrap"
              >
                <LogIn size={12} />
                <span>Se connecter</span>
              </button>
              <button
                onClick={onLogout}
                className="min-h-[38px] px-2.5 py-1.5 bg-[#0284C7] text-white text-[10px] font-bold rounded-lg shadow hover:opacity-90 transition-all flex items-center space-x-1 whitespace-nowrap"
              >
                <UserPlus size={12} />
                <span>S&apos;inscrire</span>
              </button>
            </div>
          )}

          <a
            href="https://wa.me/243978029199"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Contacter sur WhatsApp"
            title="WhatsApp"
            className="relative min-h-[40px] min-w-[40px] p-2 rounded-xl bg-black/50 backdrop-blur-md border border-white/25 hover:bg-black/70 hover:border-[#25D366]/70 transition-all flex items-center justify-center shadow"
          >
            <svg viewBox="0 0 32 32" width="18" height="18" fill="none" aria-hidden="true">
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
            className="relative min-h-[40px] min-w-[40px] p-2 rounded-xl bg-black/50 backdrop-blur-md border border-white/25 text-white hover:bg-black/70 transition-all flex items-center justify-center shadow"
          >
            <Bell size={18} className={unreadCount > 0 ? 'text-[#38BDF8]' : 'text-white'} />

            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-[#DC2626] text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full border border-white shadow-sm tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </motion.header>
  );
}
