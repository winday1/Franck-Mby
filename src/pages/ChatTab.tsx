import React, { useState, useEffect, useRef } from 'react';
import { Search, Send, MessageSquare, Users, Globe, Trophy, CheckCircle2, ChevronRight, ArrowLeft, Circle, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ChatMessage, RegisteredUserRecord, UserProfile } from '../types';
import { remoteDb } from '../db/remoteDb';
import { useToast } from '../components/ToastProvider';

interface ChatTabProps {
  currentUser: UserProfile;
  registeredUsers: RegisteredUserRecord[];
  messages: ChatMessage[];
  onSendMessage: (msg: ChatMessage) => void;
}

export function ChatTab({ currentUser, registeredUsers, messages, onSendMessage }: ChatTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeChatUserId, setActiveChatUserId] = useState<string | null>(null); // null = global public chat, or userId for DM
  const [inputText, setInputText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();

  // Filter users for "Retrouver un ami"
  const filteredUsers = registeredUsers.filter((u) => {
    if (u.name.toLowerCase() === currentUser.name.toLowerCase()) return false;
    if (!searchQuery.trim()) return true;
    return u.name.toLowerCase().includes(searchQuery.trim().toLowerCase()) || (u.country && u.country.toLowerCase().includes(searchQuery.trim().toLowerCase()));
  });

  // Target active chat partner if DM
  const activePartner = registeredUsers.find((u) => u.id === activeChatUserId);

  // Relevant messages for current view (Global vs DM)
  const currentMessages = messages.filter((m) => {
    if (!activeChatUserId) {
      // Global chat: messages with no recipientId or recipientId is empty
      return !m.recipientId;
    } else {
      // DM chat between currentUser and activeChatUserId
      return (
        (m.senderId === currentUser.name && m.recipientId === activeChatUserId) ||
        (m.senderId === activeChatUserId && m.recipientId === currentUser.name)
      );
    }
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentMessages]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const newMsg: ChatMessage = {
      id: `chat_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      senderId: currentUser.name,
      senderName: currentUser.name,
      senderAvatar: currentUser.avatar,
      recipientId: activeChatUserId || undefined,
      text: inputText.trim(),
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAtMs: Date.now(),
    };

    onSendMessage(newMsg);
    setInputText('');
  };

  const isTyping = inputText.trim().length > 0;

  return (
    <div className="h-[100dvh] w-full bg-[#F8FAFC] text-slate-900 pb-24 pt-3 px-4 max-w-2xl mx-auto flex flex-col relative overflow-hidden">
      {/* WhatsApp-style emoji watermark background pattern in gray */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-[0.14] text-slate-400 select-none flex flex-wrap gap-12 p-8 text-2xl justify-around items-center z-0">
        {Array.from({ length: 50 }).map((_, i) => (
          <span key={i} className="transform rotate-12">
            {['⚽', '💬', '🏆', '⚡', '🔥', '⚽', '🎯', '🏅', '⭐', '🏟️'][i % 10]}
          </span>
        ))}
      </div>

      {!activeChatUserId && (
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 z-10 flex-shrink-0">
          <div>
            <h1 className="text-xl font-black tracking-tight flex items-center space-x-2">
              <MessageSquare className="text-[#0EA5E9]" size={22} />
              <span className="text-slate-900">WeScore Chat</span>
            </h1>
            <p className="text-[11px] text-slate-500">Échangez en direct avec toute la communauté passionnée</p>
          </div>
          <div className="flex items-center space-x-2 bg-white border border-slate-200 px-3 py-1.5 rounded-full shadow-sm">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs text-slate-700 font-medium">{registeredUsers.length} en ligne</span>
          </div>
        </div>
      )}

      {!activeChatUserId ? (
        /* Main Chat Lobby / Friend Search & Threads */
        <div className="space-y-4 pt-3 flex-1 overflow-y-auto z-10 pb-16">
          {/* Friend Search Bar ("Retrouver un ami") */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-[#0EA5E9] flex items-center space-x-1.5">
              <Users size={14} />
              <span>Retrouver un ami (Recherche instantanée)</span>
            </label>
            <div className="relative">
              <Search size={16} className="absolute left-3.5 top-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tapez un nom (ex: Alex, David...)"
                className="w-full bg-white border border-slate-300 focus:border-[#0EA5E9] text-slate-900 rounded-2xl pl-10 pr-4 py-3 text-xs outline-none shadow-sm"
              />
            </div>
          </div>

          {/* Global Chat Room Banner */}
          <button
            type="button"
            onClick={() => setActiveChatUserId(null)}
            className="w-full bg-gradient-to-r from-[#0284C7]/10 via-[#0EA5E9]/10 to-transparent border border-[#0EA5E9]/30 hover:border-[#0EA5E9] rounded-2xl p-4 text-left transition-all flex items-center justify-between group shadow-sm"
          >
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0284C7] to-[#0EA5E9] flex items-center justify-center text-white font-bold shadow-md">
                <Users size={22} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#0EA5E9] transition-colors">Salon Public Global</h3>
                <p className="text-[11px] text-slate-500">Discutez des pronostics avec tous les membres connectés</p>
              </div>
            </div>
            <ChevronRight size={18} className="text-[#0EA5E9] group-hover:translate-x-1 transition-transform" />
          </button>

          {/* Suggestions & Registered Members List */}
          <div className="space-y-3 pt-2">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Membres & Suggestions d'amis</h3>
            <div className="grid grid-cols-1 gap-2">
              {filteredUsers.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">Aucun membre trouvé avec ce nom.</p>
              ) : (
                filteredUsers.map((user) => (
                  <div
                    key={user.id}
                    onClick={() => setActiveChatUserId(user.id)}
                    className="bg-white border border-slate-200 hover:border-[#0EA5E9]/60 rounded-2xl p-3 flex items-center justify-between cursor-pointer transition-all hover:shadow-md group"
                  >
                    <div className="flex items-center space-x-3">
                      <div className="relative">
                        <div className="w-11 h-11 rounded-full overflow-hidden border border-slate-300 bg-slate-100">
                          {user.avatar ? (
                            <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-[#0EA5E9]/20 text-[#0EA5E9] font-bold text-sm">
                              {user.name.charAt(0).toUpperCase()}
                            </div>
                          )}
                        </div>
                        {/* Green Online Dot */}
                        <span className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-emerald-500 border-2 border-white rounded-full" />
                      </div>
                      <div>
                        <div className="flex items-center space-x-2">
                          <h4 className="text-xs font-bold text-slate-900 group-hover:text-[#0EA5E9] transition-colors">{user.name}</h4>
                          <span className="text-[10px] text-slate-500 flex items-center space-x-0.5">
                            <span>{user.country || 'Monde'}</span>
                          </span>
                        </div>
                        <p className="text-[11px] text-emerald-600 flex items-center space-x-1 mt-0.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                          <span>En ligne • {user.points || 0} pts</span>
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="px-3 py-1.5 bg-[#0EA5E9]/10 hover:bg-[#0EA5E9] text-[#0EA5E9] hover:text-white rounded-xl text-xs font-bold transition-colors flex items-center space-x-1"
                    >
                      <MessageSquare size={14} />
                      <span>Message</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Messenger Conversation View with Immobile Fixed Header & Footer */
        <div className="flex-1 flex flex-col pt-2 space-y-2 z-15 overflow-hidden">
          {/* Immobile Fixed Conversation Header */}
          <div className="bg-white border border-slate-200 rounded-2xl p-3 flex items-center justify-between shadow-sm flex-shrink-0">
            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={() => setActiveChatUserId(null)}
                className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-slate-700 transition-colors"
              >
                <ArrowLeft size={16} />
              </button>
              <div className="relative">
                <div className="w-10 h-10 rounded-full overflow-hidden border border-slate-300 bg-slate-100">
                  {activePartner?.avatar ? (
                    <img src={activePartner.avatar} alt={activePartner.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#0EA5E9]/20 text-[#0EA5E9] font-bold text-xs">
                      {activePartner?.name.charAt(0) || 'U'}
                    </div>
                  )}
                </div>
                <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-white rounded-full" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-900">{activePartner?.name || 'Discussion privée'}</h3>
                <p className="text-[10px] text-emerald-600 flex items-center space-x-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>En ligne sur WeScore</span>
                </p>
              </div>
            </div>
            <div className="text-[10px] text-[#0EA5E9] font-semibold bg-[#0EA5E9]/10 px-2.5 py-1 rounded-full border border-[#0EA5E9]/20">
              Messenger Sécurisé
            </div>
          </div>

          {/* Messages Scrollable Area (Only this part scrolls) */}
          <div className="flex-1 overflow-y-auto space-y-3 p-3 bg-white/9opath rounded-2xl border border-slate-200 shadow-inner relative bg-white">
            {currentMessages.length === 0 ? (
              <div className="text-center py-16 text-slate-400 space-y-2">
                <MessageSquare size={32} className="mx-auto text-slate-300" />
                <p className="text-xs">Aucun message pour le moment. Envoyez le premier message à {activePartner?.name} !</p>
              </div>
            ) : (
              currentMessages.map((msg) => {
                const isMe = msg.senderId === currentUser.name;
                return (
                  <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[78%] rounded-2xl px-4 py-2.5 shadow-sm ${
                      isMe
                        ? 'bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] text-white rounded-br-xs'
                        : 'bg-slate-100 border border-slate-200 text-slate-900 rounded-bl-xs'
                    }`}>
                      {!isMe && (
                        <p className="text-[10px] font-bold text-[#0EA5E9] mb-0.5">{msg.senderName}</p>
                      )}
                      <p className="text-xs leading-relaxed break-words">{msg.text}</p>
                      <div className={`text-[9px] mt-1 text-right ${isMe ? 'text-white/80' : 'text-slate-400'}`}>
                        {msg.createdAt}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Immobile Fixed Message Input Box at Bottom */}
          <form onSubmit={handleSend} className="flex items-center space-x-2 pt-1 flex-shrink-0">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={`Écrire un message à ${activePartner?.name || 'tous'}...`}
              className="flex-1 bg-white border border-slate-300 focus:border-[#0EA5E9] text-slate-900 rounded-2xl px-4 py-3 text-xs outline-none shadow-sm"
            />
            <motion.button
              type="submit"
              animate={!isTyping ? { scale: [1, 1.12, 1], rotate: [0, -6, 6, 0] } : { scale: 1, rotate: 0 }}
              transition={!isTyping ? { repeat: Infinity, duration: 1.2, ease: 'easeInOut' } : { duration: 0.1 }}
              className={`p-3 rounded-2xl shadow-md transition-all flex items-center justify-center flex-shrink-0 relative ${
                !isTyping
                  ? 'bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#0284C7] shadow-[#0EA5E9]/40 ring-2 ring-[#0EA5E9]/50'
                  : 'bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] hover:opacity-95 text-white'
              }`}
            >
              {!isTyping && (
                <span className="absolute -top-1 -right-1 text-xs select-none animate-bounce">⚽</span>
              )}
              <Send size={18} className="text-white" />
            </motion.button>
          </form>
        </div>
      )}
    </div>
  );
}
