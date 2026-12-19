import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  X,
  Send,
  Sparkles,
  Bot,
  Trash2,
  AlertCircle,
  BookOpen,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Match, isExactScoreMatch } from '../types';
import { OFFICIAL_WESCORE_LOGO } from './CustomLogo';

interface WeScoreAiModalProps {
  isOpen: boolean;
  onClose: () => void;
  matches: Match[];
  initialPrompt?: string | null;
  onOpenRobotGuide?: () => void;
}

interface ChatItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
}

const QUICK_PROMPTS = [
  'Quels sont les meilleurs pronostics du jour ?',
  'Résume les scores exacts disponibles',
  'Quels matchs méritent une double chance prudente ?',
  'Comment regarder un match en direct sur WeScore ?',
];

function buildMatchesContext(matches: Match[]): string {
  if (!matches || matches.length === 0) return 'Aucun match chargé pour le moment.';
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const todayStr = `${y}-${m}-${d}`;

  const sorted = [...matches].sort((a, b) => {
    const aToday = a.date === todayStr ? 0 : 1;
    const bToday = b.date === todayStr ? 0 : 1;
    if (aToday !== bToday) return aToday - bToday;
    if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
    return b.date.localeCompare(a.date);
  });

  return sorted
    .slice(0, 18)
    .map((match) => {
      const tag = isExactScoreMatch(match) ? '[Score Exact]' : '[Prono]';
      const statusLabel =
        match.status === 'won'
          ? 'GAGNÉ'
          : match.status === 'lost'
          ? 'PERDU'
          : match.isLive
          ? 'EN DIRECT'
          : 'À venir';
      return `${tag} ${match.date} ${match.time} | ${match.league} | ${match.team1} vs ${match.team2} | Score: ${match.score} | Prono: ${match.prediction || 'N/A'} | Cote: ${match.odds} | Confiance: ${match.confidence}% | Statut: ${statusLabel}`;
    })
    .join('\n');
}

export function WeScoreAiModal({
  isOpen,
  onClose,
  matches,
  initialPrompt,
  onOpenRobotGuide,
}: WeScoreAiModalProps) {
  const [messages, setMessages] = useState<ChatItem[]>([
    {
      id: 'welcome-ia',
      role: 'assistant',
      text: "Salut ! Je suis WeScore IA. Pose-moi une question sur les matchs du jour, les pronostics, les scores exacts ou l'analyse tactique d'une affiche.",
    },
  ]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const consumedInitialRef = useRef<string | null>(null);
  const reduceMotion = useReducedMotion();

  const matchesContext = useMemo(() => buildMatchesContext(matches), [matches]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
    }
  }, [isOpen, messages.length, isSending]);

  const sendMessage = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || isSending) return;

    const userMsg: ChatItem = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
    };

    const historyForApi = messages
      .filter((m) => !m.isError && m.id !== 'welcome-ia')
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsSending(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          history: historyForApi,
          matchesContext,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        reply?: string;
        error?: string;
      };

      if (!res.ok || !data?.ok || !data?.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            text: data?.error || "Impossible d'obtenir une réponse de WeScore IA pour le moment.",
            isError: true,
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply!,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: 'Connexion au serveur interrompue. Vérifiez votre réseau et réessayez.',
          isError: true,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  useEffect(() => {
    if (isOpen && initialPrompt && initialPrompt.trim() && consumedInitialRef.current !== initialPrompt) {
      consumedInitialRef.current = initialPrompt;
      void sendMessage(initialPrompt);
    }
    if (!isOpen) {
      consumedInitialRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialPrompt]);

  const handleReset = () => {
    setMessages([
      {
        id: 'welcome-ia',
        role: 'assistant',
        text: "Conversation réinitialisée ! De quel match ou pronostic veux-tu parler ?",
      },
    ]);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 28, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg h-[86dvh] sm:h-[640px] bg-[#F2F4F7] sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl border border-slate-200 flex flex-col"
          >
            {/* Header matching BeSoccer emerald-to-blue gradient */}
            <div className="bg-gradient-to-r from-[#054A25] via-[#007D34] to-[#0052A5] text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center space-x-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-white/15 border border-white/30 flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src={OFFICIAL_WESCORE_LOGO}
                    alt="WeScore IA"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center space-x-1.5">
                    <h2 className="text-sm font-black tracking-tight truncate">WeScore IA</h2>
                    <Sparkles size={13} className="text-[#4ADE80] shrink-0" />
                  </div>
                  <p className="text-[11px] text-white/80 truncate">
                    Analyste sportif &amp; pronostics en direct
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-1 shrink-0">
                {onOpenRobotGuide && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenRobotGuide();
                    }}
                    title="Guide WeScore Bot"
                    aria-label="Guide WeScore Bot"
                    className="min-h-[36px] min-w-[36px] rounded-full hover:bg-white/15 flex items-center justify-center transition-colors"
                  >
                    <BookOpen size={17} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleReset}
                  title="Effacer la conversation"
                  aria-label="Effacer la conversation"
                  className="min-h-[36px] min-w-[36px] rounded-full hover:bg-white/15 flex items-center justify-center transition-colors"
                >
                  <Trash2 size={16} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fermer WeScore IA"
                  className="min-h-[36px] min-w-[36px] rounded-full hover:bg-white/15 flex items-center justify-center transition-colors"
                >
                  <X size={19} />
                </button>
              </div>
            </div>

            {/* Messages area */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {messages.map((item) => {
                const isUser = item.role === 'user';
                return (
                  <div
                    key={item.id}
                    className={`flex items-end gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                          item.isError
                            ? 'bg-red-100 text-red-600'
                            : 'bg-gradient-to-br from-[#009E40] to-[#0052A5] text-white'
                        }`}
                      >
                        {item.isError ? <AlertCircle size={14} /> : <Bot size={14} />}
                      </div>
                    )}
                    <div
                      className={`max-w-[82%] px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap shadow-xs ${
                        isUser
                          ? 'bg-[#0052A5] text-white rounded-2xl rounded-br-sm'
                          : item.isError
                          ? 'bg-red-50 border border-red-200 text-red-800 rounded-2xl rounded-bl-sm'
                          : 'bg-white border border-slate-200 text-slate-800 rounded-2xl rounded-bl-sm'
                      }`}
                    >
                      {item.text}
                    </div>
                  </div>
                );
              })}

              {isSending && (
                <div className="flex items-end gap-2 justify-start">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#009E40] to-[#0052A5] text-white flex items-center justify-center shrink-0">
                    <Bot size={14} />
                  </div>
                  <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-sm px-4 py-3 flex items-center space-x-1.5 shadow-xs">
                    <span className="w-2 h-2 rounded-full bg-[#009E40] animate-bounce [animation-delay:-0.2s]" />
                    <span className="w-2 h-2 rounded-full bg-[#007D34] animate-bounce [animation-delay:-0.1s]" />
                    <span className="w-2 h-2 rounded-full bg-[#0052A5] animate-bounce" />
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>

            {/* Quick prompts */}
            {messages.length <= 2 && (
              <div className="px-3.5 pb-2 flex gap-1.5 overflow-x-auto scrollbar-none shrink-0">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isSending}
                    onClick={() => void sendMessage(prompt)}
                    className="px-3 py-1.5 rounded-full bg-white border border-slate-200 hover:border-[#009E40] text-slate-700 hover:text-[#007A33] text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {/* Input bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="p-3 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0"
              style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Demande une analyse, un prono..."
                disabled={isSending}
                className="flex-1 h-11 px-3.5 bg-[#F2F4F7] border border-slate-200 focus:border-[#009E40] focus:bg-white rounded-xl text-[13px] text-slate-900 placeholder:text-slate-400 outline-none transition-colors"
              />
              <button
                type="submit"
                disabled={isSending || !input.trim()}
                aria-label="Envoyer à WeScore IA"
                className="h-11 w-11 rounded-xl bg-gradient-to-r from-[#009E40] to-[#0052A5] text-white flex items-center justify-center shrink-0 hover:opacity-95 active:scale-95 transition-all disabled:opacity-40"
              >
                <Send size={17} />
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
