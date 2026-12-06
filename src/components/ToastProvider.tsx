import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Info,
  X,
} from 'lucide-react';

export type ToastType =
  | 'notification'
  | 'success'
  | 'error'
  | 'warning'
  | 'info';

export interface ToastInput {
  title: string;
  message?: string;
  type?: ToastType;
  duration?: number;
  avatarUrl?: string;
  onClick?: () => void;
}

interface ToastItem extends Required<Pick<ToastInput, 'title' | 'type' | 'duration'>> {
  id: string;
  message?: string;
  avatarUrl?: string;
  onClick?: () => void;
}

interface ToastContextValue {
  showToast: (toast: ToastInput) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      showToast: () => {},
      dismissToast: () => {},
    };
  }
  return ctx;
}

const TOAST_STYLES: Record<
  ToastType,
  {
    border: string;
    iconBg: string;
    progress: string;
    Icon: React.ComponentType<{ size?: number; className?: string }>;
  }
> = {
  notification: {
    border: 'border-[#38BDF8]/60 shadow-[#0EA5E9]/20',
    iconBg: 'bg-gradient-to-br from-[#0284C7] to-[#38BDF8] text-white',
    progress: 'bg-gradient-to-r from-[#0284C7] to-[#38BDF8]',
    Icon: Bell,
  },
  success: {
    border: 'border-[#00C853]/60 shadow-[#00C853]/20',
    iconBg: 'bg-[#00C853]/20 text-[#00C853] border border-[#00C853]/40',
    progress: 'bg-[#00C853]',
    Icon: CheckCircle2,
  },
  error: {
    border: 'border-red-500/70 shadow-red-500/25',
    iconBg: 'bg-red-500/20 text-red-400 border border-red-500/40',
    progress: 'bg-red-500',
    Icon: XCircle,
  },
  warning: {
    border: 'border-amber-500/60 shadow-amber-500/20',
    iconBg: 'bg-amber-500/20 text-amber-400 border border-amber-500/40',
    progress: 'bg-amber-400',
    Icon: AlertTriangle,
  },
  info: {
    border: 'border-zinc-700 shadow-black/40',
    iconBg: 'bg-zinc-800 text-[#38BDF8] border border-zinc-700',
    progress: 'bg-[#38BDF8]',
    Icon: Info,
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const recentKeysRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({ title, message, type = 'notification', duration = 4200, avatarUrl, onClick }: ToastInput) => {
      const dedupeKey = `${type}:${title}:${message || ''}`;
      const now = Date.now();
      const prevTs = recentKeysRef.current.get(dedupeKey);
      if (prevTs && now - prevTs < 650) {
        return;
      }
      recentKeysRef.current.set(dedupeKey, now);

      const id = `toast_${now}_${Math.random().toString(36).slice(2, 7)}`;
      const item: ToastItem = {
        id,
        title,
        message,
        type,
        duration,
        avatarUrl,
        onClick,
      };

      setToasts((prev) => {
        const next = [item, ...prev];
        if (next.length > 4) {
          const removed = next.slice(4);
          removed.forEach((r) => {
            const t = timersRef.current.get(r.id);
            if (t) {
              clearTimeout(t);
              timersRef.current.delete(r.id);
            }
          });
        }
        return next.slice(0, 4);
      });

      const timer = setTimeout(() => {
        dismissToast(id);
      }, duration);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  const value = useMemo(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* Global Floating Toast Viewport */}
      <div
        className="fixed left-0 right-0 z-[120] pointer-events-none flex flex-col items-center px-3 space-y-2"
        style={{ top: 'calc(max(env(safe-area-inset-top, 0px), 6px) + 8px)' }}
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => {
            const cfg = TOAST_STYLES[toast.type];
            const IconComponent = cfg.Icon;
            return (
              <motion.div
                key={toast.id}
                layout
                initial={{ opacity: 0, y: -24, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -18, scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                onClick={() => {
                  if (toast.onClick) {
                    toast.onClick();
                    dismissToast(toast.id);
                  }
                }}
                className={`pointer-events-auto w-full max-w-md bg-[#161616]/95 backdrop-blur-xl border rounded-2xl shadow-2xl overflow-hidden ${
                  cfg.border
                } ${toast.onClick ? 'cursor-pointer hover:brightness-110' : ''}`}
              >
                <div className="p-3 flex items-start space-x-3">
                  {toast.avatarUrl ? (
                    <div className="relative w-10 h-10 flex-shrink-0">
                      <img
                        src={toast.avatarUrl}
                        alt=""
                        className="w-10 h-10 rounded-full object-cover border border-white/25 bg-zinc-800 shadow"
                      />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full flex items-center justify-center border border-[#161616] ${cfg.iconBg}`}
                      >
                        <IconComponent size={9} />
                      </span>
                    </div>
                  ) : (
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${cfg.iconBg}`}
                    >
                      <IconComponent size={16} />
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-extrabold text-white leading-snug truncate">
                      {toast.title}
                    </p>
                    {toast.message && (
                      <p className="text-[11px] text-zinc-300 leading-snug mt-0.5 line-clamp-2">
                        {toast.message}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      dismissToast(toast.id);
                    }}
                    aria-label="Fermer la notification"
                    className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors flex-shrink-0"
                  >
                    <X size={14} />
                  </button>
                </div>

                {/* Auto-dismiss progress bar */}
                <motion.div
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: toast.duration / 1000, ease: 'linear' }}
                  style={{ transformOrigin: 'left' }}
                  className={`h-[2px] w-full ${cfg.progress}`}
                />
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
