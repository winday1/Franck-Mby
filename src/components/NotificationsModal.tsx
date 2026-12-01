import React from 'react';
import { X, Bell, CheckCircle2, Trash2 } from 'lucide-react';
import { AppNotification } from '../types';
import { motion, AnimatePresence } from 'motion/react';

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  onMarkAllAsRead: () => void;
  onClear: () => void;
}

export function NotificationsModal({
  isOpen,
  onClose,
  notifications,
  onMarkAllAsRead,
  onClear,
}: NotificationsModalProps) {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <motion.div
          initial={{ y: '100%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="bg-[#161616] border border-zinc-800 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl max-h-[80vh] flex flex-col shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="p-4 border-b border-zinc-800 flex justify-between items-center bg-[#1A1A1A]">
            <div className="flex items-center space-x-2">
              <div className="p-2 rounded-xl bg-gradient-to-r from-[#FF2D00]/20 to-[#FF7A00]/20 text-[#FF7A00]">
                <Bell size={20} />
              </div>
              <h2 className="text-lg font-bold text-white">Notifications</h2>
            </div>
            <div className="flex items-center space-x-2">
              {notifications.length > 0 && (
                <>
                  <button
                    onClick={onMarkAllAsRead}
                    className="text-xs text-[#A0A0A0] hover:text-white px-2 py-1 bg-zinc-800 rounded-lg transition-colors"
                  >
                    Tout lire
                  </button>
                  <button
                    onClick={onClear}
                    className="p-1.5 text-zinc-400 hover:text-red-500 transition-colors"
                    title="Effacer"
                  >
                    <Trash2 size={16} />
                  </button>
                </>
              )}
              <button
                onClick={onClose}
                className="p-2 rounded-full bg-zinc-800 text-zinc-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {notifications.length === 0 ? (
              <div className="text-center py-12 text-[#A0A0A0]">
                <Bell size={40} className="mx-auto mb-3 opacity-30 text-[#FF7A00]" />
                <p className="font-medium text-white">Aucune notification</p>
                <p className="text-xs mt-1">Vous recevrez des alertes dès que l'Admin publie un nouveau pronostic.</p>
              </div>
            ) : (
              notifications.map((notif) => (
                <div
                  key={notif.id}
                  className={`p-3.5 rounded-2xl border transition-all ${
                    notif.read
                      ? 'bg-[#1A1A1A]/60 border-zinc-800/80'
                      : 'bg-[#1F1F1F] border-[#FF2D00]/40 shadow-md shadow-[#FF2D00]/5'
                  }`}
                >
                  <div className="flex justify-between items-start mb-1">
                    <h3 className="text-sm font-bold text-white flex items-center space-x-1.5">
                      {!notif.read && <span className="w-2 h-2 rounded-full bg-[#FF2D00]" />}
                      <span>{notif.title}</span>
                    </h3>
                    <span className="text-[10px] text-[#A0A0A0]">{notif.time}</span>
                  </div>
                  <p className="text-xs text-[#A0A0A0] leading-relaxed">{notif.message}</p>
                </div>
              ))
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
