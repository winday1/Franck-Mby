import React from 'react';
import { Home, Trophy, MessageSquare, User } from 'lucide-react';
import { motion } from 'motion/react';

interface NavbarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
}

export function Navbar({ currentTab, onTabChange }: NavbarProps) {
  const tabs = [
    { id: 'accueil', label: 'Accueil', icon: Home },
    { id: 'scores', label: 'Scores', icon: Trophy },
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    { id: 'profil', label: 'Profil', icon: User },
  ];

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40 flex justify-center px-6 pointer-events-none"
      style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 10px)' }}
    >
      <nav
        aria-label="Navigation principale"
        className="pointer-events-auto w-full max-w-[336px] sm:max-w-[376px] bg-[#121212]/95 backdrop-blur-md border border-zinc-800/90 rounded-2xl px-1.5 py-1.5 shadow-2xl"
      >
        <div className="flex justify-around items-center w-full">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = currentTab === tab.id;

            return (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                className="relative flex flex-col items-center py-1 px-2 transition-all duration-200"
              >
                {isActive && (
                  <motion.div
                    layoutId="activeTab"
                    className="absolute inset-0 bg-gradient-to-r from-[#0284C7] to-[#38BDF8] opacity-20 rounded-xl"
                    transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.8 }}
                  />
                )}
                <motion.div
                  animate={{ scale: isActive ? 1.12 : 1 }}
                  transition={{ duration: 0.2 }}
                  className={`p-1.5 rounded-xl ${
                    isActive
                      ? 'bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white shadow-lg shadow-[#0EA5E9]/30'
                      : 'text-[#A0A0A0] hover:text-white'
                  }`}
                >
                  <Icon size={18} />
                </motion.div>
                <span
                  className={`text-[10px] mt-0.5 font-medium ${
                    isActive ? 'text-transparent bg-clip-text bg-gradient-to-r from-[#38BDF8] to-[#7DD3FC] font-bold' : 'text-[#A0A0A0]'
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
