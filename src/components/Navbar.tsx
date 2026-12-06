import React from 'react';
import { Home, Trophy, Shirt, MessageSquare, User } from 'lucide-react';
import { motion } from 'motion/react';

interface NavbarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
}

export function Navbar({ currentTab, onTabChange }: NavbarProps) {
  const tabs = [
    { id: 'accueil', label: 'Accueil', icon: Home },
    { id: 'scores', label: 'Scores', icon: Trophy },
    { id: 'vestiaire', label: 'Vestiaire', icon: Shirt },
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    { id: 'profil', label: 'Profil', icon: User },
  ];

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40 flex justify-center px-3 sm:px-6 pointer-events-none"
      style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 10px)' }}
    >
      <nav
        aria-label="Navigation principale"
        className="pointer-events-auto w-full max-w-[396px] sm:max-w-[440px] bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl px-1.5 py-1.5 shadow-[0_8px_30px_rgba(15,23,42,0.12)]"
      >
        <div className="grid grid-cols-5 items-center w-full">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = currentTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className="relative flex flex-col items-center justify-center min-h-[46px] py-1 px-1 transition-all duration-200"
              >
                {isActive && (
                  <motion.div
                    layoutId="activeTab"
                    className="absolute inset-0 bg-gradient-to-r from-[#0284C7] to-[#38BDF8] opacity-15 rounded-xl"
                    transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.8 }}
                  />
                )}
                <motion.div
                  animate={{ scale: isActive ? 1.1 : 1 }}
                  transition={{ duration: 0.2 }}
                  className={`p-1.5 rounded-xl ${
                    isActive
                      ? 'bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white shadow-lg shadow-[#0EA5E9]/30'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Icon size={17} />
                </motion.div>
                <span
                  className={`text-[10px] mt-0.5 font-medium whitespace-nowrap ${
                    isActive ? 'text-[#0284C7] font-bold' : 'text-slate-500'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
