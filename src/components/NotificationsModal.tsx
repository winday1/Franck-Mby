import React from 'react';
import { X, Bell, Trash2, SlidersHorizontal, ChevronRight } from 'lucide-react';
import { AppNotification } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { WESCORE_PUSH_ICON } from '../utils/pushNotifications';
import { NotificationsSkeleton, usePageSkeleton } from './Skeletons';

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  isLoadingData?: boolean;
  onMarkAllAsRead: () => void;
  onClear: () => void;
  onSelectNotification?: (notif: AppNotification) => void;
  onOpenSettings?: () => void;
}

const CATEGORY_BADGE: Record<
  NonNullable<AppNotification['category']>,
  { label: string; cls: string }
> = {
  goals: { label: 'LIVE BUT', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  ratings: { label: 'NOTE WESCORE', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  chat: { label: 'CHAT & DÉFI', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  prematch: { label: 'AVANT-MATCH', cls: 'bg-purple-500/20 text-purple-300 border-purple-500/40' },
  general: { label: 'INFO', cls: 'bg-zinc-700 text-zinc-300 border-zinc-600' },
};

export function NotificationsModal({
  isOpen,
  onClose,
  notifications,
  isLoadingData = false,
  onMarkAllAsRead,
  onClear,
  onSelectNotification,
  onOpenSettings,
}: NotificationsModalProps) {
  const showNotifsSkeleton = usePageSkeleton(
    Boolean(isLoadingData) && notifications.length === 0,
    isOpen,
    220
  );

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <motion.div
          initial={{ y: '100%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="bg-[#161616] border border-zinc-800 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl max-h-[82vh] flex flex-col shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="p-4 border-b border-zinc-800 flex justify-between items-center bg-[#1A1A1A]">
            <div className="flex items-center space-x-2">
              <div className="p-2 rounded-xl bg-gradient-to-r from-[#0EA5E9]/20 to-[#38BDF8]/20 text-[#38BDF8]">
                <Bell size={20} />
              </div>
              <h2 className="text-lg font-bold text-white">Notifications</h2>
            </div>
            <div className="flex items-center space-x-1.5">
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                  className="p-1.5 text-zinc-300 hover:text-[#38BDF8] bg-zinc-800 rounded-lg transition-colors"
                  title="Réglages des notifications"
                >
                  <SlidersHorizontal size={15} />
                </button>
              )}
              {notifications.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={onMarkAllAsRead}
                    className="text-xs text-[#A0A0A0] hover:text-white px-2 py-1 bg-zinc-800 rounded-lg transition-colors"
                  >
                    Tout lire
                  </button>
                  <button
                    type="button"
                    onClick={onClear}
                    className="p-1.5 text-zinc-400 hover:text-red-500 transition-colors"
                    title="Effacer"
                  >
                    <Trash2 size={16} />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-full bg-zinc-800 text-zinc-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {showNotifsSkeleton ? (
              <NotificationsSkeleton />
            ) : notifications.length === 0 ? (
              <div className="text-center py-12 text-[#A0A0A0]">
                <Bell size={40} className="mx-auto mb-3 opacity-30 text-[#38BDF8]" />
                <p className="font-medium text-white">Aucune notification</p>
                <p className="text-xs mt-1">
                  Buts en direct, notes de vos joueurs, chat WhatsApp et rappels avant-match apparaîtront ici.
                </p>
              </div>
            ) : (
              notifications.map((notif) => {
                const badge = notif.category ? CATEGORY_BADGE[notif.category] : null;
                const displayIcon = notif.avatarUrl || WESCORE_PUSH_ICON;
                return (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => {
                      if (onSelectNotification) {
                        onSelectNotification(notif);
                      }
                    }}
                    className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-start space-x-3 ${
                      notif.read
                        ? 'bg-[#1A1A1A]/60 border-zinc-800/80 hover:border-zinc-700'
                        : 'bg-[#1F1F1F] border-[#38BDF8]/40 shadow-md shadow-[#0EA5E9]/5 hover:border-[#38BDF8]'
                    }`}
                  >
                    <img
                      src={displayIcon}
                      alt=""
                      className={`w-11 h-11 flex-shrink-0 border border-zinc-700 ${
                        notif.category === 'chat'
                          ? 'rounded-full object-cover bg-white'
                          : notif.avatarUrl
                          ? 'rounded-xl object-cover bg-white p-0.5'
                          : 'rounded-xl object-contain bg-slate-950 p-0.5'
                      }`}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-start gap-2 mb-1">
                        <div className="min-w-0">
                          {badge && (
                            <span
                              className={`inline-block text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded border mb-1 ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                          )}
                          <h3 className="text-xs font-bold text-white flex items-center space-x-1.5">
                            {!notif.read && (
                              <span className="w-2 h-2 rounded-full bg-[#38BDF8] flex-shrink-0" />
                            )}
                            <span className="truncate">{notif.title}</span>
                          </h3>
                        </div>
                        <span className="text-[10px] text-[#A0A0A0] flex-shrink-0">
                          {notif.time}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed">{notif.message}</p>
                      {notif.actionLabel && (
                        <span className="inline-flex items-center space-x-1 text-[10px] font-bold text-[#38BDF8] mt-1.5">
                          <span>{notif.actionLabel}</span>
                          <ChevronRight size={11} />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
