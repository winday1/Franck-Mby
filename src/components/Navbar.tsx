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
    <nav
      aria-label="Navigation principale"
      className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200 shadow-[0_-2px_10px_rgba(15,23,42,0.05)]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="max-w-5xl mx-auto grid grid-cols-5 items-stretch h-[56px]">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = currentTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className="relative flex flex-col items-center justify-center gap-0.5 min-h-[52px] px-1 transition-colors cursor-pointer"
            >
              {isActive && (
                <motion.span
                  layoutId="besoccerNavIndicator"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute top-0 left-2 right-2 h-[2.5px] rounded-b-full bg-[#009E40]"
                />
              )}
              <Icon
                size={20}
                strokeWidth={isActive ? 2.4 : 1.9}
                className={isActive ? 'text-[#009E40]' : 'text-slate-500'}
              />
              <span
                className={`text-[10.5px] leading-none whitespace-nowrap ${
                  isActive ? 'text-[#009E40] font-extrabold' : 'text-slate-500 font-semibold'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
