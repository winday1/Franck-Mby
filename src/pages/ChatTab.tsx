import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  Send,
  MessageSquare,
  ArrowLeft,
  Lock,
  Swords,
  Radio,
  Trophy,
  Sparkles,
  Flame,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  ChatMessage,
  FaceOffChallenge,
  LockedPrediction,
  Match,
  RegisteredUserRecord,
  TribuneReaction,
  TribuneReactionType,
  UserProfile,
} from '../types';
import { LiveFeedMatch, computeMatchTimingState } from '../utils/liveMatchSync';
import {
  canLockPredictionForMatch,
  detectScorePredictionDraft,
  getEffectiveUserIdentity,
} from '../utils/predictionsAndChallenges';
import { LockedPredictionCard } from '../components/LockedPredictionCard';
import { LockPredictionModal } from '../components/LockPredictionModal';
import { ChallengeCard } from '../components/ChallengeCard';
import { ChallengeModal } from '../components/ChallengeModal';
import { TribuneLiveView } from '../components/TribuneLiveView';
import { TeamLogo } from '../components/TeamLogo';
import { useToast } from '../components/ToastProvider';
import { isRestrictedAccountName } from '../utils/restrictedNames';
import { ChatTabSkeleton, usePageSkeleton } from '../components/Skeletons';

interface ChatTabProps {
  currentUser: UserProfile;
  registeredUsers: RegisteredUserRecord[];
  messages: ChatMessage[];
  matches: Match[];
  liveFeed?: LiveFeedMatch[];
  nowMs: number;
  lockedPredictions: LockedPrediction[];
  challenges: FaceOffChallenge[];
  tribuneReactions: TribuneReaction[];
  isLoadingData?: boolean;
  isActiveTab?: boolean;
  initialLobbyMode?: 'messages' | 'matchs' | 'tribune';
  initialTribuneMatchId?: string | null;
  onClearInitialTribune?: () => void;
  onSendMessage: (msg: ChatMessage) => void;
  onLockPrediction: (params: {
    match: Match;
    homeScore: number;
    awayScore: number;
    rawText: string;
    recipientId?: string;
    contextMatchId?: string;
  }) => Promise<LockedPrediction | null>;
  onCreateChallenge: (params: {
    opponent: Pick<RegisteredUserRecord, 'id' | 'name' | 'avatar'>;
    match: Match;
    homeScore: number;
    awayScore: number;
    penaltyType: 'jersey' | 'pseudo';
    tauntText: string;
    recipientId?: string;
    contextMatchId?: string;
  }) => Promise<FaceOffChallenge | null>;
  onAcceptChallenge: (challengeId: string, opponentHomeScore: number, opponentAwayScore: number) => void;
  onDeclineChallenge: (challengeId: string) => void;
  onSendTribuneReaction: (matchId: string, matchLabel: string, type: TribuneReactionType) => void;
  onDemoLockedClick?: () => void;
  onBack?: () => void;
}

const WATERMARK_EMOJIS = ['⚽', '💬', '🏆', '⚡', '🔥', '⚽', '🎯', '🏅', '⭐', '🏟️'];

const WatermarkBackdrop = React.memo(function WatermarkBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 pointer-events-none overflow-hidden opacity-[0.18] text-gray-400 grayscale select-none flex flex-wrap gap-10 p-6 text-2xl justify-around items-center z-0"
    >
      {Array.from({ length: 56 }).map((_, i) => (
        <span key={i} className="transform rotate-12">
          {WATERMARK_EMOJIS[i % WATERMARK_EMOJIS.length]}
        </span>
      ))}
    </div>
  );
});

function AvatarCircle({
  avatar,
  name,
  sizeClass = 'w-12 h-12',
  dotClass = 'w-3 h-3',
  textSize = 'text-sm',
  hasJerseyPenalty = false,
}: {
  avatar?: string;
  name: string;
  sizeClass?: string;
  dotClass?: string;
  textSize?: string;
  hasJerseyPenalty?: boolean;
}) {
  return (
    <div className="relative flex-shrink-0">
      <div
        className={`${sizeClass} rounded-full overflow-hidden border ${
          hasJerseyPenalty ? 'border-amber-500 ring-2 ring-amber-400/50' : 'border-slate-200'
        } bg-slate-100 flex items-center justify-center`}
      >
        {avatar ? (
          <img src={avatar} alt={name} className="w-full h-full object-cover" />
        ) : (
          <span className={`text-[#0284C7] font-bold ${textSize}`}>
            {name.charAt(0).toUpperCase() || 'U'}
          </span>
        )}
      </div>
      <span
        className={`absolute bottom-0 right-0 ${dotClass} bg-emerald-500 border-2 border-white rounded-full`}
      />
    </div>
  );
}

export function ChatTab({
  currentUser,
  registeredUsers,
  messages,
  matches,
  liveFeed,
  nowMs,
  lockedPredictions,
  challenges,
  tribuneReactions,
  isLoadingData = false,
  isActiveTab = false,
  initialLobbyMode = 'messages',
  initialTribuneMatchId = null,
  onClearInitialTribune,
  onSendMessage,
  onLockPrediction,
  onCreateChallenge,
  onAcceptChallenge,
  onDeclineChallenge,
  onSendTribuneReaction,
  onDemoLockedClick,
  onBack,
}: ChatTabProps) {
  const [lobbyMode, setLobbyMode] = useState<'messages' | 'matchs' | 'tribune'>(initialLobbyMode);
  const showChatSkeleton = usePageSkeleton(
    Boolean(isLoadingData && messages.length === 0 && registeredUsers.length === 0),
    isActiveTab,
    250,
    lobbyMode
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [matchSearchQuery, setMatchSearchQuery] = useState('');
  const [activeChatUserId, setActiveChatUserId] = useState<string | null>(null);
  const [activeMatchRoomId, setActiveMatchRoomId] = useState<string | null>(null);
  const [activeTribuneMatchId, setActiveTribuneMatchId] = useState<string | null>(
    initialTribuneMatchId
  );
  const [inputText, setInputText] = useState('');
  const [viewportMetrics, setViewportMetrics] = useState<{
    height: number;
    offsetTop: number;
  } | null>(null);

  const [isLockModalOpen, setIsLockModalOpen] = useState(false);
  const [lockPrefill, setLockPrefill] = useState<{
    match: Match | null;
    homeScore: number;
    awayScore: number;
    rawText: string;
  }>({ match: null, homeScore: 2, awayScore: 1, rawText: '' });

  const [challengeTarget, setChallengeTarget] = useState<Pick<
    RegisteredUserRecord,
    'id' | 'name' | 'avatar'
  > | null>(null);
  const [challengeInitialMatch, setChallengeInitialMatch] = useState<Match | null>(null);

  const [selectedSenderMenu, setSelectedSenderMenu] = useState<RegisteredUserRecord | null>(null);

  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (initialTribuneMatchId) {
      setLobbyMode('tribune');
      setActiveTribuneMatchId(initialTribuneMatchId);
      onClearInitialTribune?.();
    }
  }, [initialTribuneMatchId, onClearInitialTribune]);

  const cleanCurrentPhone = (currentUser.whatsapp || '').replace(/\s+/g, '');
  const cleanCurrentName = (currentUser.name || '').trim().toLowerCase();

  const currentUserRecord = useMemo(
    () =>
      registeredUsers.find(
        (u) =>
          (cleanCurrentPhone && u.whatsapp.replace(/\s+/g, '') === cleanCurrentPhone) ||
          (cleanCurrentName && u.name.trim().toLowerCase() === cleanCurrentName)
      ),
    [registeredUsers, cleanCurrentPhone, cleanCurrentName]
  );

  const myIdentifiers = useMemo(() => {
    const ids = new Set<string>();
    if (cleanCurrentName) ids.add(cleanCurrentName);
    if (cleanCurrentPhone) ids.add(cleanCurrentPhone);
    if (currentUserRecord?.id) ids.add(currentUserRecord.id.trim().toLowerCase());
    if (currentUserRecord?.name) ids.add(currentUserRecord.name.trim().toLowerCase());
    return ids;
  }, [cleanCurrentName, cleanCurrentPhone, currentUserRecord]);

  const otherUsers = useMemo(
    () =>
      registeredUsers.filter((u) => {
        if (u.isVerifiedPlayer) return false;
        if (isRestrictedAccountName(u.name, { checkSportsNames: true })) return false;
        const uName = u.name.trim().toLowerCase();
        const uPhone = (u.whatsapp || '').replace(/\s+/g, '');
        if (cleanCurrentPhone && uPhone === cleanCurrentPhone) return false;
        if (cleanCurrentName && uName === cleanCurrentName) return false;
        return true;
      }),
    [registeredUsers, cleanCurrentPhone, cleanCurrentName]
  );

  const identityMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getEffectiveUserIdentity>>();
    for (const u of registeredUsers) {
      map.set(u.id, getEffectiveUserIdentity(u, lockedPredictions, challenges, nowMs));
    }
    return map;
  }, [registeredUsers, lockedPredictions, challenges, nowMs]);

  const myEffectiveIdentity = useMemo(
    () => getEffectiveUserIdentity(currentUser, lockedPredictions, challenges, nowMs),
    [currentUser, lockedPredictions, challenges, nowMs]
  );

  const lockedPredById = useMemo(() => {
    const map = new Map<string, LockedPrediction>();
    for (const lp of lockedPredictions) map.set(lp.id, lp);
    return map;
  }, [lockedPredictions]);

  const challengeById = useMemo(() => {
    const map = new Map<string, FaceOffChallenge>();
    for (const c of challenges) map.set(c.id, c);
    return map;
  }, [challenges]);

  const isMessageBetween = useCallback(
    (m: ChatMessage, partner: RegisteredUserRecord) => {
      if (!m.recipientId || m.matchId) return false;
      const sender = (m.senderId || '').trim().toLowerCase();
      const recipient = m.recipientId.trim().toLowerCase();
      const partnerIds = new Set<string>([
        partner.id.trim().toLowerCase(),
        partner.name.trim().toLowerCase(),
      ]);

      return (
        (myIdentifiers.has(sender) && partnerIds.has(recipient)) ||
        (partnerIds.has(sender) && myIdentifiers.has(recipient))
      );
    },
    [myIdentifiers]
  );

  const isFromMe = useCallback(
    (m: ChatMessage) => {
      const sender = (m.senderId || '').trim().toLowerCase();
      const senderName = (m.senderName || '').trim().toLowerCase();
      return myIdentifiers.has(sender) || (!!cleanCurrentName && senderName === cleanCurrentName);
    },
    [myIdentifiers, cleanCurrentName]
  );

  // Conversations list: ONLY people the user has exchanged DM messages with
  const chattedConversations = useMemo(() => {
    const list: Array<{
      member: RegisteredUserRecord;
      lastMessage: ChatMessage;
    }> = [];

    for (const member of otherUsers) {
      const threadMsgs = messages.filter((m) => isMessageBetween(m, member));
      if (threadMsgs.length === 0) continue;
      let latest = threadMsgs[0];
      for (const m of threadMsgs) {
        if ((m.createdAtMs || 0) >= (latest.createdAtMs || 0)) {
          latest = m;
        }
      }
      list.push({ member, lastMessage: latest });
    }

    list.sort((a, b) => (b.lastMessage.createdAtMs || 0) - (a.lastMessage.createdAtMs || 0));
    return list;
  }, [otherUsers, messages, isMessageBetween]);

  const chattedIdSet = useMemo(
    () => new Set(chattedConversations.map((c) => c.member.id)),
    [chattedConversations]
  );

  // Horizontal suggestions: up to 10 round avatars (prioritize people not chatted with yet)
  const horizontalSuggestions = useMemo(() => {
    const notChatted = otherUsers.filter((u) => !chattedIdSet.has(u.id));
    const ordered =
      notChatted.length > 0
        ? [...notChatted, ...otherUsers.filter((u) => chattedIdSet.has(u.id))]
        : otherUsers;
    return ordered.slice(0, 10);
  }, [otherUsers, chattedIdSet]);

  const filteredSearchUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return otherUsers.filter((u) => {
      const id = identityMap.get(u.id);
      return (
        u.name.toLowerCase().includes(q) ||
        Boolean(id?.displayName.toLowerCase().includes(q))
      );
    });
  }, [otherUsers, searchQuery, identityMap]);

  const activePartner = useMemo(
    () => otherUsers.find((u) => u.id === activeChatUserId) || null,
    [otherUsers, activeChatUserId]
  );

  const activeMatchRoom = useMemo(
    () => matches.find((m) => m.id === activeMatchRoomId) || null,
    [matches, activeMatchRoomId]
  );

  const isOverlayOpen = Boolean(activePartner || activeMatchRoom);

  const currentMessages = useMemo(() => {
    if (activePartner) {
      return messages
        .filter((m) => isMessageBetween(m, activePartner))
        .slice()
        .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
    }
    if (activeMatchRoom) {
      return messages
        .filter((m) => m.matchId === activeMatchRoom.id)
        .slice()
        .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
    }
    return [];
  }, [messages, activePartner, activeMatchRoom, isMessageBetween]);

  // Match rooms list (prioritizing live + upcoming today matches)
  const matchRoomsList = useMemo(() => {
    const q = matchSearchQuery.trim().toLowerCase();
    return matches
      .filter((m) => {
        if (!q) return true;
        return (
          m.team1.toLowerCase().includes(q) ||
          m.team2.toLowerCase().includes(q) ||
          m.league.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const ta = computeMatchTimingState(a, nowMs, liveFeed);
        const tb = computeMatchTimingState(b, nowMs, liveFeed);
        const rank = (m: Match, t: ReturnType<typeof computeMatchTimingState>) =>
          t.isLiveNow && !t.isFinished
            ? 0
            : m.status === 'pending' && !t.isFinished
            ? 1
            : 2;
        const diff = rank(a, ta) - rank(b, tb);
        if (diff !== 0) return diff;
        return `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
      })
      .slice(0, 35);
  }, [matches, matchSearchQuery, nowMs, liveFeed]);

  const liveMatchCount = useMemo(
    () =>
      matches.filter(
        (m) =>
          m.status === 'pending' &&
          computeMatchTimingState(m, nowMs, liveFeed).isLiveNow &&
          !computeMatchTimingState(m, nowMs, liveFeed).isFinished
      ).length +
      (liveFeed ? liveFeed.filter((f) => f.state === 'in').length : 0),
    [matches, nowMs, liveFeed]
  );

  // Detect live score prediction in draft text (e.g. "Real 2-1 Barça")
  const detectedDraft = useMemo(() => {
    if (!inputText.trim()) return null;
    const detected = detectScorePredictionDraft(inputText, matches);
    if (!detected) return null;
    const targetMatch = activeMatchRoom || detected.matchedMatch;
    return {
      ...detected,
      targetMatch,
    };
  }, [inputText, matches, activeMatchRoom]);

  const scrollToBottom = useCallback((smooth = true) => {
    const el = messagesContainerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
  }, []);

  // Track visualViewport so the conversation header stays glued at the top and input rises cleanly above keyboard (WhatsApp-style)
  useEffect(() => {
    if (!isOverlayOpen) {
      setViewportMetrics(null);
      return;
    }

    const vv = window.visualViewport;
    const syncViewport = () => {
      if (vv) {
        setViewportMetrics({
          height: Math.round(vv.height),
          offsetTop: Math.max(0, Math.round(vv.offsetTop)),
        });
      } else {
        setViewportMetrics({
          height: window.innerHeight,
          offsetTop: 0,
        });
      }
    };

    const handleViewportResize = () => {
      syncViewport();
      requestAnimationFrame(() => scrollToBottom(false));
    };

    syncViewport();

    if (vv) {
      vv.addEventListener('resize', handleViewportResize);
      vv.addEventListener('scroll', syncViewport);
    }
    window.addEventListener('resize', handleViewportResize);

    return () => {
      if (vv) {
        vv.removeEventListener('resize', handleViewportResize);
        vv.removeEventListener('scroll', syncViewport);
      }
      window.removeEventListener('resize', handleViewportResize);
    };
  }, [isOverlayOpen, scrollToBottom]);

  useEffect(() => {
    if (!isOverlayOpen) return;
    const raf = requestAnimationFrame(() => scrollToBottom(false));
    return () => cancelAnimationFrame(raf);
  }, [isOverlayOpen, currentMessages.length, scrollToBottom]);

  const handleInputFocus = () => {
    if (window.scrollY !== 0) {
      window.scrollTo(0, 0);
    }
    const vv = window.visualViewport;
    if (vv) {
      setViewportMetrics({
        height: Math.round(vv.height),
        offsetTop: Math.max(0, Math.round(vv.offsetTop)),
      });
    }
    scrollToBottom(false);
    setTimeout(() => {
      if (window.scrollY !== 0) window.scrollTo(0, 0);
      scrollToBottom(false);
    }, 100);
    setTimeout(() => {
      if (window.scrollY !== 0) window.scrollTo(0, 0);
      scrollToBottom(true);
    }, 280);
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || (!activePartner && !activeMatchRoom)) return;
    if (currentUser.isDemo) {
      onDemoLockedClick?.();
      return;
    }

    const newMsg: ChatMessage = {
      id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      senderId: currentUserRecord?.id || currentUser.name,
      senderName: currentUser.name,
      senderAvatar: myEffectiveIdentity.displayAvatar,
      recipientId: activePartner?.id,
      matchId: activeMatchRoom?.id,
      text: inputText.trim(),
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAtMs: Date.now(),
    };

    onSendMessage(newMsg);
    setInputText('');
    requestAnimationFrame(() => scrollToBottom(true));
  };

  const handleQuickLockFromDraft = async () => {
    if (currentUser.isDemo) {
      onDemoLockedClick?.();
      return;
    }
    if (!detectedDraft) {
      setLockPrefill({
        match: activeMatchRoom || null,
        homeScore: 2,
        awayScore: 1,
        rawText: inputText.trim(),
      });
      setIsLockModalOpen(true);
      return;
    }

    if (detectedDraft.targetMatch) {
      const check = canLockPredictionForMatch(detectedDraft.targetMatch, nowMs, liveFeed);
      if (!check.allowed) {
        showToast({
          title: 'Verrouillage impossible',
          message: check.reason || 'Le match a déjà commencé.',
          type: 'warning',
        });
        return;
      }

      const locked = await onLockPrediction({
        match: detectedDraft.targetMatch,
        homeScore: detectedDraft.homeScore,
        awayScore: detectedDraft.awayScore,
        rawText: inputText.trim(),
        recipientId: activePartner?.id,
        contextMatchId: activeMatchRoom?.id || detectedDraft.targetMatch.id,
      });

      if (locked) {
        setInputText('');
        requestAnimationFrame(() => scrollToBottom(true));
      }
      return;
    }

    setLockPrefill({
      match: null,
      homeScore: detectedDraft.homeScore,
      awayScore: detectedDraft.awayScore,
      rawText: inputText.trim(),
    });
    setIsLockModalOpen(true);
  };

  const openChallengeForUser = (
    target: Pick<RegisteredUserRecord, 'id' | 'name' | 'avatar'>,
    preferredMatch: Match | null = null
  ) => {
    if (currentUser.isDemo) {
      onDemoLockedClick?.();
      return;
    }
    setChallengeTarget(target);
    setChallengeInitialMatch(preferredMatch);
  };

  const resolveSenderIdentity = (msg: ChatMessage) => {
    const senderRecord = registeredUsers.find(
      (u) =>
        u.id.toLowerCase() === (msg.senderId || '').toLowerCase() ||
        u.name.trim().toLowerCase() === (msg.senderName || '').trim().toLowerCase()
    );
    if (senderRecord) {
      return {
        record: senderRecord,
        identity: identityMap.get(senderRecord.id) || null,
      };
    }
    return { record: null, identity: null };
  };

  const isTyping = inputText.trim().length > 0;
  const isSearching = searchQuery.trim().length > 0;

  const activePartnerIdentity = activePartner ? identityMap.get(activePartner.id) : null;
  const activeMatchTiming = activeMatchRoom
    ? computeMatchTimingState(activeMatchRoom, nowMs, liveFeed)
    : null;

  const conversationOverlay =
    isOverlayOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-x-0 z-50 bg-white text-black flex flex-col overflow-hidden"
            style={{
              top: viewportMetrics ? `${viewportMetrics.offsetTop}px` : '0px',
              height: viewportMetrics ? `${viewportMetrics.height}px` : '100dvh',
            }}
          >
            <WatermarkBackdrop />

            {/* Immobile Conversation Header */}
            <div
              className="relative z-10 flex-shrink-0 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 py-2.5 flex items-center justify-between gap-2 shadow-sm"
              style={{ paddingTop: 'max(env(safe-area-inset-top, 0px), 10px)' }}
            >
              <div className="flex items-center space-x-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setActiveChatUserId(null);
                    setActiveMatchRoomId(null);
                    setInputText('');
                  }}
                  aria-label="Retour au chat"
                  className="p-2 bg-slate-100 hover:bg-slate-200 rounded-full text-black transition-colors flex-shrink-0"
                >
                  <ArrowLeft size={18} />
                </button>

                {activePartner ? (
                  <>
                    <AvatarCircle
                      avatar={activePartnerIdentity?.displayAvatar ?? activePartner.avatar}
                      name={activePartnerIdentity?.displayName ?? activePartner.name}
                      sizeClass="w-10 h-10"
                      dotClass="w-3 h-3"
                      textSize="text-xs"
                      hasJerseyPenalty={activePartnerIdentity?.activePenalty?.penaltyType === 'jersey'}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center space-x-1.5 min-w-0">
                        <h2 className="text-sm font-bold text-black truncate">
                          {activePartnerIdentity?.displayName ?? activePartner.name}
                        </h2>
                        {activePartnerIdentity?.isCertifiedSeer && (
                          <span className="inline-flex items-center space-x-0.5 text-[9px] font-black text-amber-800 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded-full shrink-0">
                            <Sparkles size={9} />
                            <span>Devin</span>
                          </span>
                        )}
                      </div>
                      {activePartnerIdentity?.activePenalty && (
                        <p className="text-[10px] font-bold text-rose-600 truncate">
                          Gage 24h ({activePartnerIdentity.penaltyRemainingText})
                        </p>
                      )}
                    </div>
                  </>
                ) : activeMatchRoom ? (
                  <div className="flex items-center space-x-2 min-w-0">
                    <TeamLogo teamName={activeMatchRoom.team1} size="w-7 h-7" />
                    <div className="min-w-0">
                      <h2 className="text-xs sm:text-sm font-black text-black truncate">
                        {activeMatchRoom.team1} vs {activeMatchRoom.team2}
                      </h2>
                      <p className="text-[10px] text-slate-500 font-semibold truncate tabular-nums">
                        {activeMatchTiming?.isLiveNow && !activeMatchTiming.isFinished
                          ? `EN DIRECT · ${activeMatchTiming.liveScore || '0-0'} · ${activeMatchTiming.displayClock}`
                          : activeMatchTiming?.isFinished
                          ? `Terminé · ${activeMatchTiming.liveScore || activeMatchRoom.score}`
                          : `${activeMatchRoom.league} · ${activeMatchRoom.time}`}
                      </p>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Right Action: Challenge User OR Switch to Tribune Live */}
              <div className="flex items-center space-x-1.5 flex-shrink-0">
                {activePartner && (
                  <button
                    type="button"
                    onClick={() => openChallengeForUser(activePartner)}
                    className="min-h-[38px] px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-600 text-white text-[11px] font-black inline-flex items-center space-x-1.5 shadow-sm whitespace-nowrap"
                  >
                    <Swords size={13} />
                    <span>Défier</span>
                  </button>
                )}

                {activeMatchRoom &&
                  activeMatchTiming?.isLiveNow &&
                  !activeMatchTiming.isFinished && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = activeMatchRoom.id;
                        setActiveMatchRoomId(null);
                        setLobbyMode('tribune');
                        setActiveTribuneMatchId(targetId);
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-full bg-gradient-to-r from-rose-500 to-orange-500 text-white text-[11px] font-black inline-flex items-center space-x-1 shadow-sm whitespace-nowrap"
                    >
                      <Flame size={13} />
                      <span>Tribune</span>
                    </button>
                  )}
              </div>
            </div>

            {/* Quick Hint Banner in Match Chat Room for Live Matches */}
            {activeMatchRoom && activeMatchTiming?.isLiveNow && !activeMatchTiming.isFinished && (
              <div className="relative z-10 flex-shrink-0 bg-gradient-to-r from-rose-50 to-orange-50 border-b border-orange-200 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-orange-900 truncate">
                  Match en direct ! Passez en mode Tribune TikTok Live
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const targetId = activeMatchRoom.id;
                    setActiveMatchRoomId(null);
                    setLobbyMode('tribune');
                    setActiveTribuneMatchId(targetId);
                  }}
                  className="text-[11px] font-black text-rose-600 hover:underline whitespace-nowrap shrink-0"
                >
                  Ouvrir 🔥
                </button>
              </div>
            )}

            {/* Scrollable Messages Area */}
            <div
              ref={messagesContainerRef}
              className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-3 py-3 space-y-2.5"
            >
              {currentMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-2 text-center px-6">
                  <MessageSquare size={30} className="text-slate-300" />
                  <p className="text-xs font-bold text-slate-600">
                    {activePartner
                      ? activePartnerIdentity?.displayName ?? activePartner.name
                      : activeMatchRoom
                      ? `Salon ${activeMatchRoom.team1} vs ${activeMatchRoom.team2}`
                      : ''}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Écrivez un prono comme &ldquo;Real 2-1 Barça&rdquo; puis verrouillez-le avec 🔒 pour obtenir la preuve !
                  </p>
                </div>
              ) : (
                currentMessages.map((msg) => {
                  const mine = isFromMe(msg);
                  const linkedPred = msg.lockedPredictionId
                    ? lockedPredById.get(msg.lockedPredictionId)
                    : undefined;
                  const linkedChallenge = msg.challengeId
                    ? challengeById.get(msg.challengeId)
                    : undefined;
                  const { record: senderRec, identity: senderIdObj } = resolveSenderIdentity(msg);
                  const senderCertified = Boolean(
                    mine
                      ? myEffectiveIdentity.isCertifiedSeer
                      : senderIdObj?.isCertifiedSeer
                  );
                  const senderShownName = mine
                    ? myEffectiveIdentity.displayName
                    : senderIdObj?.displayName || msg.senderName;

                  // Render Locked Prediction Card
                  if (linkedPred) {
                    return (
                      <div key={msg.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                        <div className="max-w-[88%] sm:max-w-[78%]">
                          <LockedPredictionCard
                            prediction={linkedPred}
                            compact
                            onAuthorClick={
                              !mine && senderRec
                                ? () => setSelectedSenderMenu(senderRec)
                                : undefined
                            }
                          />
                        </div>
                      </div>
                    );
                  }

                  // Render Face-to-Face Challenge Card
                  if (linkedChallenge) {
                    return (
                      <div key={msg.id} className="flex justify-center">
                        <div className="w-full max-w-[94%] sm:max-w-[82%]">
                          <ChallengeCard
                            challenge={linkedChallenge}
                            currentUserKeys={myIdentifiers}
                            nowMs={nowMs}
                            onAcceptChallenge={onAcceptChallenge}
                            onDeclineChallenge={onDeclineChallenge}
                          />
                        </div>
                      </div>
                    );
                  }

                  // Render Regular Chat Bubble (Golden glow when sender is Devin Certifié!)
                  return (
                    <div key={msg.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[80%] rounded-2xl px-3.5 py-2 shadow-sm ${
                          senderCertified
                            ? 'bg-gradient-to-br from-[#FEF3C7] via-[#FDE68A] to-[#F59E0B]/40 border border-amber-400 text-amber-950'
                            : mine
                            ? 'bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] text-white rounded-br-sm'
                            : 'bg-white/95 border border-slate-200 text-black rounded-bl-sm'
                        }`}
                      >
                        {(activeMatchRoom || senderCertified) && (
                          <div className="flex items-center justify-between gap-2 mb-0.5 text-[10px]">
                            <button
                              type="button"
                              disabled={
                                mine ||
                                !senderRec ||
                                Boolean(senderRec.isVerifiedPlayer) ||
                                isRestrictedAccountName(senderRec.name, { checkSportsNames: true })
                              }
                              onClick={() => {
                                if (
                                  !mine &&
                                  senderRec &&
                                  !senderRec.isVerifiedPlayer &&
                                  !isRestrictedAccountName(senderRec.name, { checkSportsNames: true })
                                ) {
                                  setSelectedSenderMenu(senderRec);
                                }
                              }}
                              className={`font-extrabold truncate ${
                                senderCertified
                                  ? 'text-amber-900'
                                  : mine
                                  ? 'text-white/90'
                                  : 'text-[#0284C7] hover:underline'
                              }`}
                            >
                              {senderShownName}
                            </button>
                            {senderCertified && (
                              <span className="inline-flex items-center space-x-0.5 font-black text-amber-800 whitespace-nowrap shrink-0">
                                <Sparkles size={10} />
                                <span>Devin Certifié</span>
                              </span>
                            )}
                          </div>
                        )}
                        <p className="text-[13px] leading-relaxed break-words">{msg.text}</p>
                        <div
                          className={`text-[9px] mt-0.5 text-right ${
                            senderCertified
                              ? 'text-amber-800/80'
                              : mine
                              ? 'text-white/80'
                              : 'text-slate-400'
                          }`}
                        >
                          {msg.createdAt}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Smart Inline "J'l'avais dit 🔒" Lock Pill when user types a score like "Real 2-1 Barça" */}
            {detectedDraft && (
              <div className="relative z-10 flex-shrink-0 bg-sky-50 border-t border-sky-200 px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0 text-[11px] text-slate-800">
                  <span className="font-black text-[#0284C7]">Prono détecté : </span>
                  <span className="font-bold">
                    {detectedDraft.targetMatch
                      ? `${detectedDraft.targetMatch.team1} ${detectedDraft.homeScore}-${detectedDraft.awayScore} ${detectedDraft.targetMatch.team2}`
                      : `Score ${detectedDraft.homeScore}-${detectedDraft.awayScore}`}
                  </span>
                </div>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleQuickLockFromDraft}
                  className="min-h-[34px] px-3 py-1 rounded-full bg-[#0284C7] text-white text-[11px] font-black inline-flex items-center space-x-1 shadow-sm whitespace-nowrap shrink-0"
                >
                  <Lock size={11} />
                  <span>Verrouiller 🔒</span>
                </button>
              </div>
            )}

            {/* Immobile Bottom Input Bar */}
            <form
              onSubmit={handleSend}
              className="relative z-10 flex-shrink-0 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 py-2.5 flex items-center space-x-2"
              style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 10px)' }}
            >
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (currentUser.isDemo) {
                    onDemoLockedClick?.();
                    return;
                  }
                  setLockPrefill({
                    match: activeMatchRoom || null,
                    homeScore: detectedDraft?.homeScore ?? 2,
                    awayScore: detectedDraft?.awayScore ?? 1,
                    rawText: inputText.trim(),
                  });
                  setIsLockModalOpen(true);
                }}
                aria-label="Verrouiller un prono"
                title="Prono Verrouillé · J'l'avais dit"
                className="w-10 h-10 rounded-full bg-sky-50 border border-sky-200 text-[#0284C7] hover:bg-sky-100 flex items-center justify-center flex-shrink-0 transition-colors"
              >
                <Lock size={17} />
              </button>

              <input
                ref={inputRef}
                type="text"
                value={inputText}
                onFocus={handleInputFocus}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  activeMatchRoom
                    ? 'Ex: Real 2-1 Barça ou message...'
                    : 'Message ou prono (ex: Real 2-1 Barça)...'
                }
                className="flex-1 bg-slate-100 border border-slate-200 focus:border-[#0EA5E9] focus:bg-white text-black placeholder-slate-400 rounded-full px-4 py-2.5 text-sm outline-none"
              />
              <motion.button
                type="submit"
                aria-label="Envoyer"
                onMouseDown={(e) => e.preventDefault()}
                animate={
                  !isTyping
                    ? { scale: [1, 1.12, 1], rotate: [0, -6, 6, 0] }
                    : { scale: 1, rotate: 0 }
                }
                transition={
                  !isTyping
                    ? { repeat: Infinity, duration: 1.2, ease: 'easeInOut' }
                    : { duration: 0.1 }
                }
                className={`p-3 rounded-full shadow-md transition-all flex items-center justify-center flex-shrink-0 relative ${
                  !isTyping
                    ? 'bg-gradient-to-r from-[#0284C7] via-[#38BDF8] to-[#0284C7] shadow-[#0EA5E9]/40 ring-2 ring-[#38BDF8]/60'
                    : 'bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] hover:opacity-95 text-white'
                }`}
              >
                {!isTyping && (
                  <>
                    <span className="absolute -top-1.5 -right-1 text-[11px] select-none animate-bounce">
                      ⚽
                    </span>
                    <span className="absolute -bottom-1 -left-1 text-[10px] select-none opacity-80">
                      💬
                    </span>
                  </>
                )}
                <Send size={18} className="text-white" />
              </motion.button>
            </form>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="h-full w-full bg-[#F2F4F7] text-slate-900 pb-4 pt-3 px-3 sm:px-4 max-w-2xl mx-auto flex flex-col relative overflow-hidden">
      <WatermarkBackdrop />

      {/* Immobile BeSoccer Chat Header */}
      <div className="flex items-center justify-between pb-2.5 z-10 flex-shrink-0">
        <div className="flex items-center space-x-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Retour à l'accueil"
              className="w-9 h-9 rounded-full bg-white border border-slate-200 hover:bg-slate-50 text-slate-900 flex items-center justify-center transition-colors"
            >
              <ArrowLeft size={17} />
            </button>
          )}
          <h1 className="text-lg font-black uppercase tracking-tight text-slate-900">
            Chat &amp; Tribune
          </h1>
        </div>

        {/* Quick Certified Badge on Current User */}
        {myEffectiveIdentity.isCertifiedSeer && (
          <div className="inline-flex items-center space-x-1 text-[10.5px] font-black text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded">
            <Sparkles size={11} />
            <span>Devin</span>
          </div>
        )}
      </div>

      {/* BeSoccer Underlined Mode Switcher: Messages | Matchs | Tribune Live */}
      <div className="grid grid-cols-3 bg-white border border-slate-200 rounded-lg z-10 flex-shrink-0 mb-3 overflow-hidden">
        <button
          type="button"
          onClick={() => setLobbyMode('messages')}
          className={`relative h-10 px-2 text-[11.5px] font-extrabold uppercase tracking-tight flex items-center justify-center space-x-1 transition-colors whitespace-nowrap ${
            lobbyMode === 'messages'
              ? 'text-[#009E40]'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <MessageSquare size={12} />
          <span>Messages</span>
          {lobbyMode === 'messages' && (
            <span className="absolute bottom-0 left-2 right-2 h-[2.5px] bg-[#009E40]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setLobbyMode('matchs')}
          className={`relative h-10 px-2 text-[11.5px] font-extrabold uppercase tracking-tight flex items-center justify-center space-x-1 transition-colors whitespace-nowrap ${
            lobbyMode === 'matchs'
              ? 'text-[#009E40]'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Trophy size={12} />
          <span>Matchs</span>
          {lobbyMode === 'matchs' && (
            <span className="absolute bottom-0 left-2 right-2 h-[2.5px] bg-[#009E40]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setLobbyMode('tribune')}
          className={`relative h-10 px-2 text-[11.5px] font-extrabold uppercase tracking-tight flex items-center justify-center space-x-1 transition-colors whitespace-nowrap ${
            lobbyMode === 'tribune'
              ? 'text-rose-600'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Radio size={12} className={lobbyMode === 'tribune' ? 'animate-pulse text-rose-600' : 'text-rose-500'} />
          <span>Tribune</span>
          {liveMatchCount > 0 && (
            <span className="text-[10px] font-black tabular-nums">({liveMatchCount})</span>
          )}
          {lobbyMode === 'tribune' && (
            <span className="absolute bottom-0 left-2 right-2 h-[2.5px] bg-rose-600" />
          )}
        </button>
      </div>

      {/* MODE 1: MESSAGES (Messenger Suggestions + Chatted-With Only) */}
      {lobbyMode === 'messages' && (
        <>
          <div className="relative z-10 flex-shrink-0 mb-3">
            <Search size={16} className="absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Retrouver un ami..."
              className="w-full bg-slate-100/90 border border-slate-200 focus:border-[#0EA5E9] focus:bg-white text-black placeholder-slate-400 rounded-full pl-10 pr-4 py-2.5 text-sm outline-none"
            />
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto z-10 space-y-4 pb-4 scrollbar-none">
            {showChatSkeleton ? (
              <ChatTabSkeleton mode="messages" />
            ) : isSearching ? (
              <div className="space-y-1.5">
                {filteredSearchUsers.length === 0 ? (
                  <p className="text-xs text-slate-400 py-8 text-center">Aucun résultat</p>
                ) : (
                  filteredSearchUsers.map((member) => {
                    const id = identityMap.get(member.id);
                    const shownName = id?.displayName ?? member.name;
                    const shownAvatar = id?.displayAvatar ?? member.avatar;
                    return (
                      <div
                        key={member.id}
                        className="w-full flex items-center justify-between p-2.5 rounded-2xl bg-white/85 hover:bg-slate-100 transition-colors gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveChatUserId(member.id);
                            setSearchQuery('');
                          }}
                          className="flex items-center space-x-3 flex-1 min-w-0 text-left"
                        >
                          <AvatarCircle
                            avatar={shownAvatar}
                            name={shownName}
                            sizeClass="w-11 h-11"
                            dotClass="w-3 h-3"
                            hasJerseyPenalty={id?.activePenalty?.penaltyType === 'jersey'}
                          />
                          <span className="text-sm font-bold text-black truncate">{shownName}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openChallengeForUser(member)}
                          className="px-2.5 py-1.5 rounded-full bg-orange-50 border border-orange-200 text-orange-700 text-[11px] font-black inline-flex items-center space-x-1 shrink-0"
                        >
                          <Swords size={12} />
                          <span>Défier</span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <>
                {/* Horizontal Suggestions Row: Round Profile Photos + Names Only (Messenger style) */}
                {horizontalSuggestions.length > 0 && (
                  <div
                    data-no-tab-swipe="true"
                    className="flex items-start space-x-3.5 overflow-x-auto scrollbar-none py-1 px-0.5"
                  >
                    {horizontalSuggestions.map((member) => {
                      const id = identityMap.get(member.id);
                      const shownName = id?.displayName ?? member.name;
                      const shownAvatar = id?.displayAvatar ?? member.avatar;
                      return (
                        <button
                          key={member.id}
                          type="button"
                          onClick={() => setActiveChatUserId(member.id)}
                          className="flex flex-col items-center space-y-1.5 flex-shrink-0 w-16 group"
                        >
                          <AvatarCircle
                            avatar={shownAvatar}
                            name={shownName}
                            sizeClass="w-14 h-14"
                            dotClass="w-3.5 h-3.5"
                            textSize="text-base"
                            hasJerseyPenalty={id?.activePenalty?.penaltyType === 'jersey'}
                          />
                          <span className="text-[11px] font-semibold text-black truncate w-full text-center group-hover:text-[#0284C7]">
                            {shownName}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Active Conversations: ONLY people you have written to / exchanged with */}
                <div className="space-y-1">
                  {chattedConversations.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-14 text-slate-400 space-y-2">
                      <MessageSquare size={28} className="text-slate-300" />
                      <p className="text-xs font-medium text-slate-400">Aucune discussion</p>
                    </div>
                  ) : (
                    chattedConversations.map(({ member, lastMessage }) => {
                      const mine = isFromMe(lastMessage);
                      const id = identityMap.get(member.id);
                      const shownName = id?.displayName ?? member.name;
                      const shownAvatar = id?.displayAvatar ?? member.avatar;
                      return (
                        <button
                          key={member.id}
                          type="button"
                          onClick={() => setActiveChatUserId(member.id)}
                          className="w-full flex items-center space-x-3 p-2.5 rounded-2xl bg-white/85 hover:bg-slate-100/90 transition-colors text-left"
                        >
                          <AvatarCircle
                            avatar={shownAvatar}
                            name={shownName}
                            sizeClass="w-12 h-12"
                            dotClass="w-3.5 h-3.5"
                            hasJerseyPenalty={id?.activePenalty?.penaltyType === 'jersey'}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-black truncate">
                                {shownName}
                              </span>
                              <span className="text-[10px] text-slate-400 flex-shrink-0">
                                {lastMessage.createdAt}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              {mine ? `Vous : ${lastMessage.text}` : lastMessage.text}
                            </p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* MODE 2: MATCH CHATS ("le chat d'un match quelconque") */}
      {lobbyMode === 'matchs' && (
        <>
          <div className="relative z-10 flex-shrink-0 mb-3">
            <Search size={16} className="absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              value={matchSearchQuery}
              onChange={(e) => setMatchSearchQuery(e.target.value)}
              placeholder="Rechercher un match..."
              className="w-full bg-slate-100/90 border border-slate-200 focus:border-[#0EA5E9] focus:bg-white text-black placeholder-slate-400 rounded-full pl-10 pr-4 py-2.5 text-sm outline-none"
            />
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto z-10 space-y-2 pb-4 scrollbar-none">
            {showChatSkeleton ? (
              <ChatTabSkeleton mode="matchs" />
            ) : matchRoomsList.length === 0 ? (
              <div className="py-14 text-center text-xs text-slate-400">
                Aucun salon de match disponible
              </div>
            ) : (
              matchRoomsList.map((m) => {
                const timing = computeMatchTimingState(m, nowMs, liveFeed);
                const msgCount = messages.filter((msg) => msg.matchId === m.id).length;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setActiveMatchRoomId(m.id)}
                    className="w-full bg-white border border-slate-200 hover:border-[#009E40] rounded-lg p-3 text-left transition-colors space-y-2"
                  >
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span className="font-semibold truncate">{m.league}</span>
                      <span className="font-bold tabular-nums shrink-0">
                        {timing.isLiveNow && !timing.isFinished ? (
                          <span className="text-rose-600">EN DIRECT · {timing.displayClock}</span>
                        ) : timing.isFinished ? (
                          <span>Fin</span>
                        ) : (
                          <span>{m.date} · {m.time}</span>
                        )}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center space-x-2 min-w-0 flex-1">
                        <TeamLogo teamName={m.team1} size="w-6 h-6" />
                        <span className="text-xs font-bold text-black truncate">
                          {m.team1} vs {m.team2}
                        </span>
                        <TeamLogo teamName={m.team2} size="w-6 h-6" />
                      </div>
                      <span className="text-[11px] font-bold text-[#009E40] whitespace-nowrap shrink-0">
                        {msgCount > 0 ? `${msgCount} msg` : 'Ouvrir chat'}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </>
      )}

      {/* MODE 3: LA TRIBUNE LIVE (TikTok Live Card List & Arena) */}
      {lobbyMode === 'tribune' && (
        <div className="flex-1 min-h-0 overflow-y-auto z-10 pb-4 scrollbar-none">
          {showChatSkeleton ? (
            <ChatTabSkeleton mode="tribune" />
          ) : (
            <TribuneLiveView
              matches={matches}
              liveFeed={liveFeed}
              reactions={tribuneReactions}
              nowMs={nowMs}
              selectedMatchId={activeTribuneMatchId}
              onSelectMatchId={setActiveTribuneMatchId}
              onSendReaction={onSendTribuneReaction}
            />
          )}
        </div>
      )}

      {/* Quick User Action Sheet when tapping an author inside Match Chat */}
      {selectedSenderMenu &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[82] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setSelectedSenderMenu(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl p-4 space-y-3 text-slate-900 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2.5 min-w-0">
                  <AvatarCircle
                    avatar={
                      identityMap.get(selectedSenderMenu.id)?.displayAvatar ??
                      selectedSenderMenu.avatar
                    }
                    name={
                      identityMap.get(selectedSenderMenu.id)?.displayName ??
                      selectedSenderMenu.name
                    }
                    sizeClass="w-10 h-10"
                    hasJerseyPenalty={
                      identityMap.get(selectedSenderMenu.id)?.activePenalty?.penaltyType ===
                      'jersey'
                    }
                  />
                  <div className="min-w-0">
                    <h4 className="text-sm font-black truncate">
                      {identityMap.get(selectedSenderMenu.id)?.displayName ??
                        selectedSenderMenu.name}
                    </h4>
                    {identityMap.get(selectedSenderMenu.id)?.isCertifiedSeer && (
                      <p className="text-[11px] font-bold text-amber-700">Devin Certifié ✨</p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSenderMenu(null)}
                  className="p-2 rounded-full hover:bg-slate-100 text-slate-500"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedSenderMenu;
                    setSelectedSenderMenu(null);
                    openChallengeForUser(target, activeMatchRoom);
                  }}
                  className="min-h-[46px] w-full rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white text-xs font-black flex items-center justify-center space-x-2 shadow-sm"
                >
                  <Swords size={16} />
                  <span>Lancer un Défi Face-à-Face</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const targetId = selectedSenderMenu.id;
                    setSelectedSenderMenu(null);
                    setActiveMatchRoomId(null);
                    setLobbyMode('messages');
                    setActiveChatUserId(targetId);
                  }}
                  className="min-h-[44px] w-full rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold flex items-center justify-center space-x-2"
                >
                  <MessageSquare size={15} />
                  <span>Écrire en privé</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      <LockPredictionModal
        isOpen={isLockModalOpen}
        matches={matches}
        liveFeed={liveFeed}
        nowMs={nowMs}
        initialMatch={lockPrefill.match}
        initialHomeScore={lockPrefill.homeScore}
        initialAwayScore={lockPrefill.awayScore}
        initialRawText={lockPrefill.rawText}
        onClose={() => setIsLockModalOpen(false)}
        onConfirmLock={async (params) => {
          const locked = await onLockPrediction({
            ...params,
            recipientId: activePartner?.id,
            contextMatchId: activeMatchRoom?.id || params.match.id,
          });
          if (locked) {
            setInputText('');
            requestAnimationFrame(() => scrollToBottom(true));
          }
        }}
      />

      <ChallengeModal
        isOpen={Boolean(challengeTarget)}
        opponent={challengeTarget}
        challengerName={myEffectiveIdentity.displayName}
        matches={matches}
        liveFeed={liveFeed}
        nowMs={nowMs}
        initialMatch={challengeInitialMatch}
        onClose={() => {
          setChallengeTarget(null);
          setChallengeInitialMatch(null);
        }}
        onSendChallenge={async (params) => {
          if (!challengeTarget) return;
          await onCreateChallenge({
            opponent: challengeTarget,
            ...params,
            recipientId: activePartner?.id || challengeTarget.id,
            contextMatchId: activeMatchRoom?.id,
          });
          requestAnimationFrame(() => scrollToBottom(true));
        }}
      />

      {conversationOverlay}
    </div>
  );
}
