import React, { useState } from 'react';
import { Bell, LogIn, UserPlus, Crown } from 'lucide-react';
import { motion } from 'motion/react';
import { UserProfile } from '../types';

interface HeaderProps {
  unreadCount: number;
  onOpenNotifications: () => void;
  onTriggerAdminAccess: () => void;
  user: UserProfile;
  onLogout: () => void;
  visible?: boolean;
}

export function Header({
  unreadCount,
  onOpenNotifications,
  onTriggerAdminAccess,
  user,
  onLogout,
  visible = true,
}: HeaderProps) {
  const [logoClicks, setLogoClicks] = useState(0);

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
      <div
        onClick={handleLogoClick}
        className="flex items-center space-x-2 cursor-pointer select-none"
        title="WinDay"
      >
        <div className="w-8 h-8 rounded-lg overflow-hidden border border-[#FF2D00]/50 shadow-md shadow-[#FF2D00]/20 flex-shrink-0">
          <img
            src="/assets/aistudio/IMG-20261130-WA1460_cdd03570.jpg"
            alt="WinDay Logo"
            className="w-full h-full object-cover"
          />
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
