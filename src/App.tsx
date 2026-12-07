import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  Match,
  MatchComment,
  AppNotification,
  ChatMessage,
  LockedPrediction,
  FaceOffChallenge,
  TribuneReaction,
  TribuneReactionType,
  UserPenalty,
  UserProfile,
  RegisteredUserRecord,
  PlayerRatingVote,
  VerifiedPlayerReply,
  ClubRatingVote,
  ClubSubscription,
  NotificationCategory,
  NotificationPreferences,
  DEFAULT_NOTIFICATION_PREFS,
  generateReferenceNumber,
} from './types';
import {
  remoteDb,
  sessionStore,
  SupabaseSyncStatus,
  RemoteMutationResult,
} from './db/remoteDb';
import { isDemoAccount } from './utils/demo';
import { isRestrictedAccountName } from './utils/restrictedNames';
import { stadiumAudio } from './utils/stadiumAudio';
import {
  computeMatchTimingState,
  evaluateMatchScoreStatus,
  findMatchingLiveFeed,
  parseMatchTargetMs,
  useLiveMatchFeed,
} from './utils/liveMatchSync';
import {
  buildUserIdentityKeys,
  canLockPredictionForMatch,
  evaluateChallengeOutcome,
  extractMatchFinalScore,
  formatExactLockTimestamp,
  getEffectiveUserIdentity,
} from './utils/predictionsAndChallenges';
import {
  fetchAndComputeAutoMatchUpdates,
  loadLocalDeletedAutoIds,
  saveLocalDeletedAutoIds,
} from './utils/autoMatchPublisher';
import { SplashScreen } from './components/SplashScreen';
import { AuthScreen } from './components/AuthScreen';
import { Header } from './components/Header';
import { Navbar } from './components/Navbar';
import { NotificationsModal } from './components/NotificationsModal';
import { AdminModal } from './components/AdminModal';
import { AdminLoginModal } from './components/AdminLoginModal';
import { LiveCenterTab, LiveMatchCenterModal } from './components/LiveMatchCenterModal';
import { GlobalLoader } from './components/GlobalLoader';
import { MatchDetailPage } from './components/MatchDetailPage';
import { useCoarseNowMs } from './components/MatchCountdown';
import { DemoAuthPromptModal } from './components/DemoAuthPromptModal';
import { WelcomeModal } from './components/WelcomeModal';
import { RobotGuideModal } from './components/RobotGuideModal';
import { PlayerProfileModal, PlayerTargetDescriptor } from './components/PlayerProfileModal';
import { ClubProfileModal, ClubTargetDescriptor } from './components/ClubProfileModal';
import { PlayersClubsDirectoryModal } from './components/PlayersClubsDirectoryModal';
import { PushPermissionPromptModal } from './components/PushPermissionPromptModal';
import { FavoriteClubPickerModal } from './components/FavoriteClubPickerModal';
import {
  dispatchServerPush,
  getNotificationPermissionState,
  playNotificationChime,
  showSystemNotificationIfGranted,
  subscribeToWeScorePush,
  syncPushPreferencesToServer,
  WESCORE_PUSH_ICON,
} from './utils/pushNotifications';
import { computePlayerAggregatedStats } from './utils/ratingsAndCards';
import {
  triggerConfetti,
  triggerHapticFeedback,
  WonCelebrationBanner,
} from './components/Confetti';
import { useToast } from './components/ToastProvider';
import { HomeTab } from './pages/HomeTab';
import { ScoresTab } from './pages/ScoresTab';
import { VestiaireTab } from './pages/VestiaireTab';
import { ChatTab } from './pages/ChatTab';
import { ProfileTab } from './pages/ProfileTab';
import { SwipeableTabs } from './components/SwipeableTabs';

const BOTTOM_TABS = ['accueil', 'scores', 'vestiaire', 'chat', 'profil'] as const;
const ONE_TIME_UPDATE_KEY = 'wescore_one_time_update_2026_12_noel_v1';
const JUST_UPDATED_SESSION_KEY = 'wescore_just_updated_notice_v1';

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [showUpdateNoticeOnAuth, setShowUpdateNoticeOnAuth] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(JUST_UPDATED_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'signup'>(() => {
    try {
      return sessionStorage.getItem(JUST_UPDATED_SESSION_KEY) === '1' ? 'login' : 'signup';
    } catch {
      return 'signup';
    }
  });
  const [currentTab, setCurrentTab] = useState('accueil');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('Chargement en cours...');

  // Starts empty as requested: "L'application doit démarrer vide. Toutes les données viennent de Firebase et de la page Admin"
  const [matches, setMatches] = useState<Match[]>([]);
  const [matchComments, setMatchComments] = useState<MatchComment[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUserRecord[]>([]);
  const [favoriteMatchIds, setFavoriteMatchIds] = useState<string[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [lockedPredictions, setLockedPredictions] = useState<LockedPrediction[]>([]);
  const [challenges, setChallenges] = useState<FaceOffChallenge[]>([]);
  const [tribuneReactions, setTribuneReactions] = useState<TribuneReaction[]>([]);
  const [playerRatings, setPlayerRatings] = useState<PlayerRatingVote[]>([]);
  const [playerReplies, setPlayerReplies] = useState<VerifiedPlayerReply[]>([]);
  const [clubRatings, setClubRatings] = useState<ClubRatingVote[]>([]);
  const [clubSubscriptions, setClubSubscriptions] = useState<ClubSubscription[]>([]);
  const [pendingTribuneMatchId, setPendingTribuneMatchId] = useState<string | null>(null);
  const [favoriteCountSinceReward, setFavoriteCountSinceReward] = useState(0);

  const [user, setUser] = useState<UserProfile>({
    name: '',
    whatsapp: '',
    avatar: '',
  });

  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isDemoAuthModalOpen, setIsDemoAuthModalOpen] = useState(false);
  const [isLiveCenterOpen, setIsLiveCenterOpen] = useState(false);
  const [liveCenterTab, setLiveCenterTab] = useState<LiveCenterTab>('scores');
  const [liveCenterSearchHint, setLiveCenterSearchHint] = useState('');
  const [isDirectoryOpen, setIsDirectoryOpen] = useState(false);
  const [isFavoriteClubPickerOpen, setIsFavoriteClubPickerOpen] = useState(false);
  const [isPushPromptOpen, setIsPushPromptOpen] = useState(false);
  const [activePlayerTarget, setActivePlayerTarget] = useState<PlayerTargetDescriptor | null>(null);
  const [activeClubTarget, setActiveClubTarget] = useState<ClubTargetDescriptor | null>(null);
  const [welcomeAuthType, setWelcomeAuthType] = useState<'signup' | 'login' | 'demo' | null>(null);
  const [hasSeenRobotGuide, setHasSeenRobotGuide] = useState(true);
  const [isRobotGuideOpen, setIsRobotGuideOpen] = useState(false);
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);
  const [supabaseStatus, setSupabaseStatus] = useState<SupabaseSyncStatus>(() =>
    remoteDb.getSupabaseStatus()
  );

  const {
    liveFeed,
    isRefreshing: isLiveFeedRefreshing,
    refresh: refreshLiveFeed,
  } = useLiveMatchFeed(isAuthenticated);
  const nowMs = useCoarseNowMs(isAuthenticated, 20_000);
  const autoPromotedLiveIdsRef = useRef<Set<string>>(new Set());

  const lastMutationAtRef = useRef(0);
  const seenNotificationIdsRef = useRef<Set<string> | null>(null);
  const seenChatIdsRef = useRef<Set<string> | null>(null);
  const seenChallengeIdsRef = useRef<Set<string> | null>(null);
  const seenGoalEventIdsRef = useRef<Set<string>>(new Set());
  const notifiedPreMatchIdsRef = useRef<Set<string>>(new Set());
  const lastLiveGoalPollMsRef = useRef<number>(Date.now());
  const localEphemeralNotifsRef = useRef<AppNotification[]>([]);
  const previousMatchStatusesRef = useRef<Map<string, Match['status']> | null>(null);
  const celebratedMatchIdsRef = useRef<Set<string>>(new Set());
  const [showWonBanner, setShowWonBanner] = useState(false);
  const wonBannerTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { showToast } = useToast();
  const userRef = useRef(user);
  const matchesRef = useRef<Match[]>(matches);
  const deletedAutoIdsRef = useRef<string[]>(loadLocalDeletedAutoIds());
  const hasHydratedRemoteRef = useRef(false);
  const [isHydratingData, setIsHydratingData] = useState(true);
  const autoSyncInFlightRef = useRef(false);
  const lastAutoSyncAtRef = useRef(0);
  const [isAutoSyncing, setIsAutoSyncing] = useState(false);
  const shouldRunOneTimeUpdateRef = useRef(false);
  const oneTimeUpdateScheduledRef = useRef(false);

  useEffect(() => {
    userRef.current = user;
  }, [user]);
  useEffect(() => {
    matchesRef.current = matches;
  }, [matches]);

  const launchWonCelebration = useCallback(() => {
    triggerHapticFeedback(100);
    triggerConfetti();
    setShowWonBanner(true);
    if (wonBannerTimeoutRef.current) {
      clearTimeout(wonBannerTimeoutRef.current);
    }
    wonBannerTimeoutRef.current = setTimeout(() => {
      setShowWonBanner(false);
      wonBannerTimeoutRef.current = null;
    }, 2000);
  }, []);

  useEffect(() => {
    return () => {
      if (wonBannerTimeoutRef.current) {
        clearTimeout(wonBannerTimeoutRef.current);
      }
    };
  }, []);

  // Background stadium supporters ambiance (auto-starts when permitted or on first tap/click)
  useEffect(() => {
    let unlocked = false;

    const tryStartAudio = async (fromUserGesture: boolean) => {
      if (unlocked) return;
      const started = await stadiumAudio.unlockAndPlay(fromUserGesture);
      if (started && fromUserGesture) {
        unlocked = true;
        cleanupGestureListeners();
      }
    };

    const handleUserGesture = () => {
      void tryStartAudio(true);
    };

    const cleanupGestureListeners = () => {
      window.removeEventListener('pointerdown', handleUserGesture, true);
      window.removeEventListener('touchstart', handleUserGesture, true);
      window.removeEventListener('click', handleUserGesture, true);
      window.removeEventListener('keydown', handleUserGesture, true);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stadiumAudio.pauseForVisibility();
      } else {
        stadiumAudio.resumeFromVisibility();
      }
    };

    stadiumAudio.prewarm();
    void tryStartAudio(false);
    window.addEventListener('pointerdown', handleUserGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', handleUserGesture, { capture: true, passive: true });
    window.addEventListener('click', handleUserGesture, { capture: true, passive: true });
    window.addEventListener('keydown', handleUserGesture, { capture: true, passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cleanupGestureListeners();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const markMutated = () => {
    lastMutationAtRef.current = Date.now();
  };

  const isCategoryEnabled = useCallback((cat?: NotificationCategory): boolean => {
    const prefs = userRef.current.notificationPrefs || DEFAULT_NOTIFICATION_PREFS;
    if (!cat || cat === 'general') return prefs.general;
    if (cat === 'goals') return prefs.goals;
    if (cat === 'ratings') return prefs.ratings;
    if (cat === 'chat') return prefs.chat;
    if (cat === 'prematch') return prefs.prematch;
    return true;
  }, []);

  const navigateFromNotification = useCallback(
    (
      target: {
        category?: NotificationCategory;
        matchId?: string;
        targetTab?: 'accueil' | 'scores' | 'vestiaire' | 'chat' | 'profil';
        playerName?: string;
        clubName?: string;
      },
      allMatches: Match[]
    ) => {
      if (target.playerName) {
        setActivePlayerTarget({
          name: target.playerName,
          clubName: target.clubName || 'Club',
        });
        return;
      }
      if (target.clubName && !target.matchId) {
        setActiveClubTarget({
          name: target.clubName,
          sport: 'Football',
        });
        return;
      }
      if (target.targetTab === 'chat' || target.category === 'goals' || target.category === 'chat') {
        if (target.matchId) {
          setPendingTribuneMatchId(target.matchId);
        }
        setCurrentTab('chat');
        return;
      }
      if (target.matchId) {
        const found = allMatches.find((m) => m.id === target.matchId);
        if (found) {
          setSelectedMatch(found);
          return;
        }
      }
      if (target.targetTab) {
        setCurrentTab(target.targetTab);
        return;
      }
      setIsNotificationsOpen(true);
    },
    []
  );

  const getToastTypeForNotification = (notif: AppNotification) => {
    const lower = notif.title.toLowerCase();
    if (lower.includes('non validé') || lower.includes('refus')) return 'error' as const;
    if (lower.includes('vérification')) return 'info' as const;
    return 'notification' as const;
  };

  const pushLocalNotification = useCallback((notif: AppNotification) => {
    const nextLocal = [
      notif,
      ...localEphemeralNotifsRef.current.filter((n) => n.id !== notif.id),
    ].slice(0, 35);
    localEphemeralNotifsRef.current = nextLocal;
    setNotifications((prev) => [notif, ...prev.filter((n) => n.id !== notif.id)].slice(0, 60));
  }, []);

  const triggerToastForNotification = useCallback(
    (notif: AppNotification, allMatches: Match[]) => {
      if (notif.category && !isCategoryEnabled(notif.category)) {
        return;
      }
      if (notif.category) {
        playNotificationChime(notif.category);
      }
      showToast({
        title: notif.title,
        message: notif.message,
        type: getToastTypeForNotification(notif),
        avatarUrl: notif.avatarUrl,
        duration: 5500,
        onClick: () => {
          navigateFromNotification(notif, allMatches);
        },
      });
    },
    [showToast, isCategoryEnabled, navigateFromNotification]
  );

  const applyRemoteSnapshot = useCallback(
    (snapshot: {
      matches: Match[];
      notifications: AppNotification[];
      users: RegisteredUserRecord[];
      comments?: MatchComment[];
      chats?: ChatMessage[];
      lockedPredictions?: LockedPrediction[];
      challenges?: FaceOffChallenge[];
      tribuneReactions?: TribuneReaction[];
      playerRatings?: PlayerRatingVote[];
      playerReplies?: VerifiedPlayerReply[];
      clubRatings?: ClubRatingVote[];
      clubSubscriptions?: ClubSubscription[];
      deletedAutoIds?: string[];
    }) => {
      if (snapshot.deletedAutoIds && snapshot.deletedAutoIds.length > 0) {
        const mergedDeleted = Array.from(
          new Set([...deletedAutoIdsRef.current, ...snapshot.deletedAutoIds])
        );
        deletedAutoIdsRef.current = mergedDeleted;
        saveLocalDeletedAutoIds(mergedDeleted);
      }
      if (seenNotificationIdsRef.current === null) {
        seenNotificationIdsRef.current = new Set(snapshot.notifications.map((n) => n.id));
      } else {
        const newlyArrived = snapshot.notifications.filter(
          (n) => !seenNotificationIdsRef.current!.has(n.id) && !n.read
        );
        snapshot.notifications.forEach((n) => seenNotificationIdsRef.current!.add(n.id));
        newlyArrived.slice(0, 3).forEach((n) => {
          triggerToastForNotification(n, snapshot.matches);
          if (document.visibilityState === 'hidden' && isCategoryEnabled(n.category)) {
            void showSystemNotificationIfGranted({
              title: n.title,
              body: n.message,
              icon: n.avatarUrl || WESCORE_PUSH_ICON,
              tag: n.id,
              category: n.category || 'general',
              data: {
                matchId: n.matchId,
                targetTab: n.targetTab,
                playerName: n.playerName,
                clubName: n.clubName,
              },
            });
          }
        });
      }

      // WhatsApp-style incoming Chat & Challenge notifications with sender avatar
      const incomingChats = snapshot.chats || [];
      const incomingChallenges = snapshot.challenges || [];
      const curU = userRef.current;
      const curKeys = curU.name
        ? buildUserIdentityKeys(curU.name, curU.whatsapp)
        : new Set<string>();

      if (seenChatIdsRef.current === null) {
        seenChatIdsRef.current = new Set(incomingChats.map((c) => c.id));
      } else {
        const newChats = incomingChats.filter((c) => !seenChatIdsRef.current!.has(c.id));
        incomingChats.forEach((c) => seenChatIdsRef.current!.add(c.id));

        if (isCategoryEnabled('chat') && curKeys.size > 0) {
          for (const chatMsg of newChats.slice(0, 2)) {
            const fromSelf =
              curKeys.has(chatMsg.senderId.trim().toLowerCase()) ||
              curKeys.has(chatMsg.senderName.trim().toLowerCase());
            if (fromSelf || chatMsg.challengeId) continue;

            const isDmToMe =
              !chatMsg.recipientId || curKeys.has(chatMsg.recipientId.trim().toLowerCase());
            if (!isDmToMe) continue;

            const senderAvatar =
              chatMsg.senderAvatar ||
              snapshot.users.find(
                (u) =>
                  u.id.toLowerCase() === chatMsg.senderId.toLowerCase() ||
                  u.name.trim().toLowerCase() === chatMsg.senderName.trim().toLowerCase()
              )?.avatar ||
              WESCORE_PUSH_ICON;

            const chatNotif: AppNotification = {
              id: `notif_chat_${chatMsg.id}`,
              title: chatMsg.recipientId
                ? `💬 ${chatMsg.senderName} a répondu`
                : `💬 ${chatMsg.senderName} dans le chat`,
              message: `"${chatMsg.text}"`,
              time: "À l'instant",
              read: false,
              category: 'chat',
              avatarUrl: senderAvatar,
              actionLabel: 'Répondre dans le chat',
              targetTab: 'chat',
              matchId: chatMsg.matchId,
              senderId: chatMsg.senderId,
              createdAtMs: chatMsg.createdAtMs || Date.now(),
            };
            playNotificationChime('chat');
            showToast({
              title: chatNotif.title,
              message: chatNotif.message,
              type: 'notification',
              avatarUrl: senderAvatar,
              duration: 5500,
              onClick: () => navigateFromNotification(chatNotif, snapshot.matches),
            });
            pushLocalNotification(chatNotif);
            if (document.visibilityState === 'hidden') {
              void showSystemNotificationIfGranted({
                title: chatNotif.title,
                body: chatNotif.message,
                icon: senderAvatar,
                tag: chatNotif.id,
                category: 'chat',
                data: {
                  matchId: chatMsg.matchId,
                  targetTab: 'chat',
                  senderId: chatMsg.senderId,
                },
              });
            }
          }
        }
      }

      if (seenChallengeIdsRef.current === null) {
        seenChallengeIdsRef.current = new Set(incomingChallenges.map((c) => c.id));
      } else {
        const newChals = incomingChallenges.filter((c) => !seenChallengeIdsRef.current!.has(c.id));
        incomingChallenges.forEach((c) => seenChallengeIdsRef.current!.add(c.id));

        if (isCategoryEnabled('chat') && curKeys.size > 0) {
          for (const ch of newChals.slice(0, 2)) {
            const targetsMe =
              curKeys.has(ch.opponentId.trim().toLowerCase()) ||
              curKeys.has(ch.opponentName.trim().toLowerCase());
            if (!targetsMe || ch.status !== 'pending') continue;

            const avatar = ch.challengerAvatar || WESCORE_PUSH_ICON;
            const chalNotif: AppNotification = {
              id: `notif_chal_${ch.id}`,
              title: '🔥 Défi lancé !',
              message: `${ch.challengerName} te défie : "${ch.tauntText || `${ch.team1} ${ch.challengerHomeScore}-${ch.challengerAwayScore} ${ch.team2}`}"`,
              time: "À l'instant",
              read: false,
              category: 'chat',
              avatarUrl: avatar,
              actionLabel: 'Relever le défi',
              targetTab: 'chat',
              matchId: ch.matchId,
              senderId: ch.challengerId,
              createdAtMs: ch.createdAtMs || Date.now(),
            };
            playNotificationChime('chat');
            showToast({
              title: chalNotif.title,
              message: chalNotif.message,
              type: 'notification',
              avatarUrl: avatar,
              duration: 6000,
              onClick: () => navigateFromNotification(chalNotif, snapshot.matches),
            });
            pushLocalNotification(chalNotif);
            if (document.visibilityState === 'hidden') {
              void showSystemNotificationIfGranted({
                title: chalNotif.title,
                body: chalNotif.message,
                icon: avatar,
                tag: chalNotif.id,
                category: 'chat',
                data: {
                  matchId: ch.matchId,
                  targetTab: 'chat',
                  senderId: ch.challengerId,
                },
              });
            }
          }
        }
      }

      if (previousMatchStatusesRef.current === null) {
        const initialMap = new Map<string, Match['status']>();
        snapshot.matches.forEach((m) => {
          initialMap.set(m.id, m.status);
          if (m.status === 'won') {
            celebratedMatchIdsRef.current.add(m.id);
          }
        });
        previousMatchStatusesRef.current = initialMap;
      } else {
        let shouldCelebrateWin = false;
        const nextMap = new Map<string, Match['status']>();

        snapshot.matches.forEach((m) => {
          const prevStatus = previousMatchStatusesRef.current!.get(m.id);
          nextMap.set(m.id, m.status);

          if (m.status === 'won') {
            if (
              prevStatus !== 'won' &&
              !celebratedMatchIdsRef.current.has(m.id)
            ) {
              shouldCelebrateWin = true;
              celebratedMatchIdsRef.current.add(m.id);
            }
          } else {
            celebratedMatchIdsRef.current.delete(m.id);
          }
        });

        previousMatchStatusesRef.current = nextMap;
        if (shouldCelebrateWin) {
          launchWonCelebration();
        }
      }

      const rawMatches = snapshot.matches;
      const manualMatches = rawMatches.filter((m) => !m.isAuto && !m.id.startsWith('auto_'));
      const autoMatches = rawMatches
        .filter((m) => m.isAuto || m.id.startsWith('auto_'))
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
      setMatches([...manualMatches, ...autoMatches]);
      setMatchComments(snapshot.comments || []);
      setChatMessages(snapshot.chats || []);
      setLockedPredictions(snapshot.lockedPredictions || []);
      setChallenges(snapshot.challenges || []);
      setTribuneReactions(snapshot.tribuneReactions || []);
      setPlayerRatings(snapshot.playerRatings || []);
      setPlayerReplies(snapshot.playerReplies || []);
      setClubRatings(snapshot.clubRatings || []);
      setClubSubscriptions(snapshot.clubSubscriptions || []);

      // Merge recent local ephemeral alerts (goals, chat, challenge, prematch) with remote notifications
      const cutoffMs = Date.now() - 30 * 60_000;
      const activeLocal = localEphemeralNotifsRef.current.filter(
        (n) => (n.createdAtMs || Date.now()) >= cutoffMs
      );
      localEphemeralNotifsRef.current = activeLocal;
      const remoteIds = new Set(snapshot.notifications.map((n) => n.id));
      const mergedNotifs = [
        ...activeLocal.filter((n) => !remoteIds.has(n.id)),
        ...snapshot.notifications,
      ].slice(0, 60);
      setNotifications(mergedNotifs);
      setRegisteredUsers(snapshot.users);

      // Keep local active user points / Devin Certifié / 24h penalty / Vérifié par WeScore / Push prefs synchronized
      const curUser = userRef.current;
      if (curUser && curUser.name) {
        const curKeys2 = buildUserIdentityKeys(curUser.name, curUser.whatsapp);
        const matchingRec = snapshot.users.find(
          (u) =>
            curKeys2.has(u.id.toLowerCase()) ||
            curKeys2.has(u.name.trim().toLowerCase()) ||
            (u.whatsapp && curKeys2.has(u.whatsapp.replace(/\s+/g, '')))
        );
        if (matchingRec) {
          const nextPoints = Math.max(curUser.points || 0, matchingRec.points || 0);
          const nextCertified = Boolean(
            curUser.isCertifiedSeer || matchingRec.isCertifiedSeer
          );
          const nextCount = Math.max(
            curUser.certifiedSeerCount || 0,
            matchingRec.certifiedSeerCount || 0
          );
          const nextPenalty =
            matchingRec.activePenalty !== undefined
              ? matchingRec.activePenalty
              : curUser.activePenalty;
          const nextVerifiedPlayer = Boolean(matchingRec.isVerifiedPlayer);
          const nextVerifiedName = matchingRec.verifiedPlayerName;
          const nextVerifiedClub = matchingRec.verifiedPlayerClub;
          const nextFavClub = curUser.favoriteClub || matchingRec.favoriteClub;
          const nextFavPlayers = curUser.favoritePlayers || matchingRec.favoritePlayers;
          const nextPrefs = curUser.notificationPrefs || matchingRec.notificationPrefs;
          const nextAnsweredPush = Boolean(
            curUser.hasAnsweredPushPrompt || matchingRec.hasAnsweredPushPrompt
          );
          if (
            nextPoints !== (curUser.points || 0) ||
            nextCertified !== Boolean(curUser.isCertifiedSeer) ||
            nextCount !== (curUser.certifiedSeerCount || 0) ||
            nextVerifiedPlayer !== Boolean(curUser.isVerifiedPlayer) ||
            nextVerifiedName !== curUser.verifiedPlayerName ||
            nextVerifiedClub !== curUser.verifiedPlayerClub ||
            nextFavClub !== curUser.favoriteClub ||
            nextAnsweredPush !== Boolean(curUser.hasAnsweredPushPrompt) ||
            JSON.stringify(nextPenalty || null) !== JSON.stringify(curUser.activePenalty || null)
          ) {
            const syncedProfile: UserProfile = {
              ...curUser,
              points: nextPoints,
              isCertifiedSeer: nextCertified,
              certifiedSeerCount: nextCount,
              activePenalty: nextPenalty,
              isVerifiedPlayer: nextVerifiedPlayer,
              verifiedPlayerName: nextVerifiedName,
              verifiedPlayerClub: nextVerifiedClub,
              favoriteClub: nextFavClub,
              favoritePlayers: nextFavPlayers,
              notificationPrefs: nextPrefs,
              hasAnsweredPushPrompt: nextAnsweredPush,
            };
            userRef.current = syncedProfile;
            setUser(syncedProfile);
            sessionStore.saveUser(syncedProfile);
          }
        }
      }
    },
    [
      triggerToastForNotification,
      launchWonCelebration,
      isCategoryEnabled,
      navigateFromNotification,
      pushLocalNotification,
      showToast,
    ]
  );

  const syncFromRemote = useCallback(async () => {
    const fetchStartedAt = Date.now();
    const result = await remoteDb.fetchAll();
    setSupabaseStatus(result.supabaseStatus);

    if (lastMutationAtRef.current > fetchStartedAt) {
      return result;
    }

    if (result.ok && result.changed !== false) {
      applyRemoteSnapshot(result.snapshot);
    }
    return result;
  }, [applyRemoteSnapshot]);

  const runAutoMatchSync = useCallback(
    async (manualTrigger = false): Promise<{ addedCount: number; updatedCount: number }> => {
      const now = Date.now();
      if (autoSyncInFlightRef.current) {
        return { addedCount: 0, updatedCount: 0 };
      }
      if (!manualTrigger && now - lastAutoSyncAtRef.current < 90_000) {
        return { addedCount: 0, updatedCount: 0 };
      }

      autoSyncInFlightRef.current = true;
      if (manualTrigger) setIsAutoSyncing(true);

      try {
        const diff = await fetchAndComputeAutoMatchUpdates(
          matchesRef.current,
          [],
          deletedAutoIdsRef.current
        );
        lastAutoSyncAtRef.current = Date.now();

        if (diff.toUpsert.length > 0) {
          markMutated();
          const upsertMap = new Map(diff.toUpsert.map((m) => [m.id, m]));
          setMatches((prev) => {
            const updatedExisting = prev.map((m) => upsertMap.get(m.id) || m);
            const existingIds = new Set(prev.map((m) => m.id));
            const brandNew = diff.toUpsert.filter((m) => !existingIds.has(m.id));
            // Keep Admin manual matches first, and sort auto matches chronologically by date + time
            const combined = [...updatedExisting, ...brandNew];
            const manualOnes = combined.filter((m) => !m.isAuto && !m.id.startsWith('auto_'));
            const autoOnes = combined
              .filter((m) => m.isAuto || m.id.startsWith('auto_'))
              .sort((a, b) => {
                const da = `${a.date} ${a.time}`;
                const db = `${b.date} ${b.time}`;
                return da.localeCompare(db);
              });
            return [...manualOnes, ...autoOnes];
          });

          await remoteDb.saveMatchesBatch(diff.toUpsert);
        }

        if (manualTrigger) {
          const totalUpdates = diff.addedCount + diff.updatedCount;
          showToast({
            title:
              totalUpdates > 0
                ? 'Synchronisation WeScore terminée'
                : 'Matchs à jour',
            message:
              totalUpdates > 0
                ? `${diff.addedCount} match(s) · ${diff.updatedCount} mis à jour`
                : 'Aucun nouveau match à publier pour le moment.',
            type: diff.addedCount > 0 ? 'success' : 'info',
            duration: 3200,
          });
        }

        return { addedCount: diff.addedCount, updatedCount: diff.updatedCount };
      } catch (err) {
        if (manualTrigger) {
          showToast({
            title: 'Synchronisation impossible',
            message: err instanceof Error ? err.message : 'Flux temporairement indisponible.',
            type: 'warning',
          });
        }
        return { addedCount: 0, updatedCount: 0 };
      } finally {
        autoSyncInFlightRef.current = false;
        if (manualTrigger) setIsAutoSyncing(false);
      }
    },
    [showToast]
  );

  // Hydrate all app data directly from Supabase + real-time subscription and auto match publishing
  useEffect(() => {
    let mounted = true;
    remoteDb.clearLegacyLocalDb();

    const unsubscribeStatus = remoteDb.onStatusChange((status) => {
      if (mounted) setSupabaseStatus(status);
    });

    const loadData = async () => {
      const session = sessionStore.load();
      if (!mounted) return;
      setFavoriteMatchIds(session.favoriteMatchIds);
      setHasSeenRobotGuide(session.hasSeenRobotGuide);

      let justUpdatedRedirect = false;
      try {
        if (sessionStorage.getItem(JUST_UPDATED_SESSION_KEY) === '1') {
          justUpdatedRedirect = true;
          sessionStorage.removeItem(JUST_UPDATED_SESSION_KEY);
          setShowUpdateNoticeOnAuth(true);
          setAuthInitialMode('login');
        }
      } catch {
        // ignore storage access issues
      }

      if (justUpdatedRedirect) {
        if (session.user) {
          userRef.current = session.user;
          setUser(session.user);
        }
        setIsAuthenticated(false);
      } else if (session.isAuthenticated && session.user) {
        userRef.current = session.user;
        setUser(session.user);
        setIsAuthenticated(true);
        if (!isDemoAccount(session.user)) {
          try {
            if (localStorage.getItem(ONE_TIME_UPDATE_KEY) !== 'done') {
              shouldRunOneTimeUpdateRef.current = true;
            }
          } catch {
            // ignore storage errors
          }
        }
      }

      const fetchStartedAt = Date.now();
      const remote = await remoteDb.fetchAll();
      if (!mounted) return;
      setSupabaseStatus(remote.supabaseStatus);

      if (remote.ok && lastMutationAtRef.current <= fetchStartedAt) {
        applyRemoteSnapshot(remote.snapshot);
        matchesRef.current = remote.snapshot.matches;
      }

      hasHydratedRemoteRef.current = true;
      if (mounted) {
        setIsHydratingData(false);
        void runAutoMatchSync(false);
      }
    };

    const hydrationSafetyTimer = setTimeout(() => {
      if (mounted) setIsHydratingData(false);
    }, 3000);

    void loadData();

    let realtimeDebounce: ReturnType<typeof setTimeout> | null = null;
    const unsubscribeRealtime = remoteDb.subscribeRealtime(() => {
      if (!mounted) return;
      if (realtimeDebounce) clearTimeout(realtimeDebounce);
      realtimeDebounce = setTimeout(() => {
        if (mounted) {
          void syncFromRemote();
        }
      }, 350);
    });

    const pollInterval = setInterval(() => {
      if (mounted) {
        void syncFromRemote();
      }
    }, 10_000);

    const autoPublishInterval = setInterval(() => {
      if (mounted && hasHydratedRemoteRef.current) {
        void runAutoMatchSync(false);
      }
    }, 180_000);

    const handleVisibilityOrFocus = () => {
      if (mounted && document.visibilityState !== 'hidden') {
        void syncFromRemote();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      mounted = false;
      unsubscribeStatus();
      unsubscribeRealtime();
      if (realtimeDebounce) clearTimeout(realtimeDebounce);
      clearInterval(pollInterval);
      clearInterval(autoPublishInterval);
      clearTimeout(hydrationSafetyTimer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [applyRemoteSnapshot, syncFromRemote, runAutoMatchSync]);

  // One-time automatic update refresh -> returns existing registered users to login once only
  useEffect(() => {
    if (
      showSplash ||
      !isAuthenticated ||
      !shouldRunOneTimeUpdateRef.current ||
      oneTimeUpdateScheduledRef.current ||
      isDemoAccount(user) ||
      isAdminOpen ||
      isAdminLoginOpen
    ) {
      return;
    }

    oneTimeUpdateScheduledRef.current = true;
    let reloadTimer: ReturnType<typeof setTimeout> | null = null;

    const triggerTimer = setTimeout(() => {
      shouldRunOneTimeUpdateRef.current = false;
      setLoadingMessage('Mise à jour WeScore en cours...');
      setIsLoading(true);
      showToast({
        title: 'Mise à jour WeScore disponible',
        message: 'Actualisation automatique de la plateforme...',
        type: 'info',
        duration: 2400,
      });

      reloadTimer = setTimeout(() => {
        try {
          localStorage.setItem(ONE_TIME_UPDATE_KEY, 'done');
          sessionStorage.setItem(JUST_UPDATED_SESSION_KEY, '1');
        } catch {
          // ignore storage errors
        }
        sessionStore.saveAuth(false);
        window.location.reload();
        // Fallback if a restricted browser context blocks location.reload()
        setShowUpdateNoticeOnAuth(true);
        setAuthInitialMode('login');
        setIsAuthenticated(false);
        setIsLoading(false);
      }, 1300);
    }, 3200);

    return () => {
      clearTimeout(triggerTimer);
      if (reloadTimer) clearTimeout(reloadTimer);
    };
  }, [showSplash, isAuthenticated, user, isAdminOpen, isAdminLoginOpen, showToast]);

  // Automatically open WeScore Bot tour on the user's first arrival in the app
  useEffect(() => {
    if (
      !showSplash &&
      isAuthenticated &&
      !hasSeenRobotGuide &&
      welcomeAuthType === null &&
      !isLoading &&
      !shouldRunOneTimeUpdateRef.current
    ) {
      setIsRobotGuideOpen(true);
    }
  }, [showSplash, isAuthenticated, hasSeenRobotGuide, welcomeAuthType, isLoading]);

  // Fast 2-second Live Goal Poller (<3s notification delivery)
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;

    const pollGoals = async () => {
      if (cancelled || !isCategoryEnabled('goals')) return;
      try {
        const since = lastLiveGoalPollMsRef.current;
        const res = await fetch(`/api/live/goal-events?since=${since}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          goals?: Array<{
            id: string;
            homeTeam: string;
            awayTeam: string;
            homeScore: number;
            awayScore: number;
            scorer?: string;
            clock: string;
            title: string;
            body: string;
            createdAtMs: number;
          }>;
          events?: Array<{
            id: string;
            homeTeam: string;
            awayTeam: string;
            homeScore: number;
            awayScore: number;
            scorer?: string;
            clock: string;
            title: string;
            body: string;
            createdAtMs: number;
          }>;
        };
        const goalList = data.goals || data.events || [];
        if (!data.ok || goalList.length === 0) return;

        for (const ev of goalList) {
          if (ev.createdAtMs > lastLiveGoalPollMsRef.current) {
            lastLiveGoalPollMsRef.current = ev.createdAtMs;
          }
          if (seenGoalEventIdsRef.current.has(ev.id)) continue;
          seenGoalEventIdsRef.current.add(ev.id);

          const matchedLocal = matchesRef.current.find((m) => {
            const t1 = m.team1.toLowerCase();
            const t2 = m.team2.toLowerCase();
            const h = ev.homeTeam.toLowerCase();
            const a = ev.awayTeam.toLowerCase();
            return (t1.includes(h) || h.includes(t1)) && (t2.includes(a) || a.includes(t2));
          });

          const goalNotif: AppNotification = {
            id: `notif_goal_${ev.id}`,
            title: ev.title,
            message: ev.body,
            time: "À l'instant",
            read: false,
            category: 'goals',
            avatarUrl: WESCORE_PUSH_ICON,
            actionLabel: 'Voir la réaction dans le chat',
            targetTab: 'chat',
            matchId: matchedLocal?.id,
            createdAtMs: ev.createdAtMs,
          };

          pushLocalNotification(goalNotif);
          triggerToastForNotification(goalNotif, matchesRef.current);
          if (document.visibilityState === 'hidden') {
            void showSystemNotificationIfGranted({
              title: goalNotif.title,
              body: goalNotif.message,
              icon: WESCORE_PUSH_ICON,
              tag: goalNotif.id,
              category: 'goals',
              data: { matchId: matchedLocal?.id, targetTab: 'chat' },
            });
          }
        }
      } catch {
        // Non-blocking poll
      }
    };

    void pollGoals();
    const interval = setInterval(() => void pollGoals(), 2000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isAuthenticated, isCategoryEnabled, pushLocalNotification, triggerToastForNotification]);

  // 15-minute Pre-Match Notification Checker ("⏰ Dans 15 min : Mazembe vs Vita Club")
  useEffect(() => {
    if (!isAuthenticated || matches.length === 0) return;
    if (!isCategoryEnabled('prematch')) return;

    const cleanPhone = (user.whatsapp || '').replace(/\s+/g, '');
    const cleanName = (user.name || '').trim().toLowerCase();
    const curUserId = cleanPhone ? `user_${cleanPhone}` : `user_${cleanName}`;

    for (const m of matches) {
      if (m.status !== 'pending' || m.isLive) continue;
      if (notifiedPreMatchIdsRef.current.has(m.id)) continue;
      const targetMs = parseMatchTargetMs(m.date, m.time);
      if (targetMs === null) continue;
      const diffMs = targetMs - nowMs;
      if (diffMs > 0 && diffMs <= 16 * 60_000) {
        notifiedPreMatchIdsRef.current.add(m.id);
        const minsLeft = Math.max(1, Math.round(diffMs / 60_000));
        const preNotif: AppNotification = {
          id: `notif_pre_${m.id}`,
          title: `⏰ Dans ${minsLeft} min : ${m.team1} vs ${m.team2}`,
          message: 'Viens noter les joueurs avant le coup d’envoi et donne ton prono verrouillé.',
          time: "À l'instant",
          read: false,
          category: 'prematch',
          avatarUrl: WESCORE_PUSH_ICON,
          actionLabel: 'Noter & verrouiller mon prono',
          matchId: m.id,
          createdAtMs: nowMs,
        };
        pushLocalNotification(preNotif);
        triggerToastForNotification(preNotif, matches);
        void dispatchServerPush({
          category: 'prematch',
          title: preNotif.title,
          body: preNotif.message,
          tag: preNotif.id,
          targetUserIds: curUserId ? [curUserId] : undefined,
          data: { category: 'prematch', matchId: m.id },
        });
      }
    }
  }, [
    isAuthenticated,
    matches,
    nowMs,
    user.name,
    user.whatsapp,
    isCategoryEnabled,
    pushLocalNotification,
    triggerToastForNotification,
  ]);

  // Listen for Service Worker notification clicks & URL deep-links on app launch
  useEffect(() => {
    if (!isAuthenticated) return;

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      const notifCat = url.searchParams.get('notifCat') as NotificationCategory | null;
      const matchId = url.searchParams.get('matchId') || undefined;
      const targetTab =
        (url.searchParams.get('tab') as
          | 'accueil'
          | 'scores'
          | 'vestiaire'
          | 'chat'
          | 'profil'
          | null) || undefined;
      const playerName = url.searchParams.get('player') || undefined;
      const clubName = url.searchParams.get('club') || undefined;
      if (notifCat || matchId || targetTab || playerName || clubName) {
        navigateFromNotification(
          { category: notifCat || undefined, matchId, targetTab, playerName, clubName },
          matchesRef.current
        );
        url.searchParams.delete('notifCat');
        url.searchParams.delete('matchId');
        url.searchParams.delete('tab');
        url.searchParams.delete('player');
        url.searchParams.delete('club');
        window.history.replaceState({}, '', url.pathname + url.search);
      }
    }

    if (!('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      const payload = event.data as {
        type?: string;
        data?: {
          category?: NotificationCategory;
          matchId?: string;
          targetTab?: 'accueil' | 'scores' | 'vestiaire' | 'chat' | 'profil';
          playerName?: string;
          clubName?: string;
        };
      } | null;
      if (payload?.type === 'WESCORE_NOTIFICATION_CLICK' && payload.data) {
        navigateFromNotification(payload.data, matchesRef.current);
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, [isAuthenticated, navigateFromNotification]);

  // Prompt user to choose their favorite club -> right after, ask to allow WeScore notifications
  useEffect(() => {
    if (
      !showSplash &&
      isAuthenticated &&
      hasSeenRobotGuide &&
      !isRobotGuideOpen &&
      welcomeAuthType === null &&
      !isLoading &&
      !isDemoAccount(user) &&
      !user.favoriteClub &&
      !user.hasAnsweredPushPrompt &&
      getNotificationPermissionState() === 'default'
    ) {
      const timer = setTimeout(() => {
        setIsFavoriteClubPickerOpen(true);
      }, 900);
      return () => clearTimeout(timer);
    }
  }, [
    showSplash,
    isAuthenticated,
    hasSeenRobotGuide,
    isRobotGuideOpen,
    welcomeAuthType,
    isLoading,
    user,
  ]);

  // Automatically promote Pre-Match -> EN DIRECT and transition finished live matches -> Fin
  useEffect(() => {
    if (!isAuthenticated || matches.length === 0) return;

    const toUpdate: Match[] = [];
    let promotedAny = false;

    for (const m of matches) {
      if (m.status !== 'pending') continue;

      const matched = findMatchingLiveFeed(m, liveFeed);
      const timing = computeMatchTimingState(m, nowMs, liveFeed);

      // 1) Finished match: external feed is 'post' OR elapsed match clock passed full-time
      if (timing.isFinished) {
        const hasRealScore = matched?.state === 'post' && Boolean(matched.score);
        const evaluatedStatus = hasRealScore
          ? evaluateMatchScoreStatus(m, matched!.score)
          : null;

        if (m.isLive || hasRealScore || evaluatedStatus) {
          const nowDate = new Date(nowMs);
          const resolvedDate =
            evaluatedStatus
              ? `${String(nowDate.getDate()).padStart(2, '0')}/${String(nowDate.getMonth() + 1).padStart(
                  2,
                  '0'
                )}/${nowDate.getFullYear()}`
              : m.resolvedDate;
          const resolvedTime =
            evaluatedStatus
              ? `${String(nowDate.getHours()).padStart(2, '0')}:${String(nowDate.getMinutes()).padStart(2, '0')}`
              : m.resolvedTime;

          toUpdate.push({
            ...m,
            isLive: false,
            isPreMatch: false,
            score: hasRealScore ? matched!.score : m.score,
            status: evaluatedStatus ?? m.status,
            resolvedDate,
            resolvedTime,
          });
        }
        continue;
      }

      // 2) Pre-Match countdown reached 0 -> EN DIRECT
      if (!m.isLive && !autoPromotedLiveIdsRef.current.has(m.id)) {
        const targetMs = parseMatchTargetMs(m.date, m.time);
        if (targetMs !== null && targetMs <= nowMs) {
          autoPromotedLiveIdsRef.current.add(m.id);
          promotedAny = true;
          toUpdate.push({
            ...m,
            isLive: true,
            isPreMatch: false,
          });
        }
      }
    }

    if (toUpdate.length === 0) return;

    const updatedMap = new Map(toUpdate.map((m) => [m.id, m]));
    setMatches((prev) => prev.map((m) => updatedMap.get(m.id) || m));

    void remoteDb.saveMatchesBatch(toUpdate);
    if (promotedAny) {
      void refreshLiveFeed();
    }
  }, [isAuthenticated, matches, nowMs, liveFeed, refreshLiveFeed]);

  // Automatic verification of Locked Predictions ("J'l'avais dit") & Face-to-Face Challenges after match ends
  useEffect(() => {
    if (!isAuthenticated || matches.length === 0) return;

    const matchById = new Map(matches.map((m) => [m.id, m]));
    const updatedPredictions: LockedPrediction[] = [];
    const updatedChallenges: FaceOffChallenge[] = [];
    const userPointsDelta = new Map<string, number>();
    const userCertifiedDelta = new Map<string, number>();
    const userNewPenalty = new Map<string, UserPenalty>();
    let currentUserWonSeer = false;

    const curUser = userRef.current;
    const curKeys = buildUserIdentityKeys(curUser.name, curUser.whatsapp);

    const resolveUserKey = (userId?: string, userName?: string) => {
      const found = registeredUsers.find(
        (u) =>
          (userId && u.id === userId) ||
          (userName && u.name.trim().toLowerCase() === userName.trim().toLowerCase())
      );
      return found ? found.id : (userId || userName || '').trim().toLowerCase();
    };

    // 1. Evaluate Locked Predictions
    for (const lp of lockedPredictions) {
      if (lp.status !== 'locked') continue;
      const match = matchById.get(lp.matchId);
      if (!match) continue;
      const finalScore = extractMatchFinalScore(match, nowMs, liveFeed);
      if (!finalScore) continue;

      const isHit =
        lp.predictedHomeScore === finalScore.home &&
        lp.predictedAwayScore === finalScore.away;

      const resolvedPred: LockedPrediction = {
        ...lp,
        status: isHit ? 'won' : 'lost',
        finalScore: finalScore.formatted,
        pointsAwarded: isHit ? 50 : 0,
        resolvedAtMs: nowMs,
      };
      updatedPredictions.push(resolvedPred);

      if (isHit) {
        const uKey = resolveUserKey(lp.userId, lp.userName);
        if (uKey) {
          userPointsDelta.set(uKey, (userPointsDelta.get(uKey) || 0) + 50);
          userCertifiedDelta.set(uKey, (userCertifiedDelta.get(uKey) || 0) + 1);
        }
        if (
          curKeys.has(lp.userId.trim().toLowerCase()) ||
          curKeys.has(lp.userName.trim().toLowerCase())
        ) {
          currentUserWonSeer = true;
        }
      }
    }

    // 2. Evaluate Accepted Face-to-Face Challenges
    for (const ch of challenges) {
      if (ch.status !== 'accepted') continue;
      if (ch.opponentHomeScore === undefined || ch.opponentAwayScore === undefined) continue;
      const match = matchById.get(ch.matchId);
      if (!match) continue;
      const finalScore = extractMatchFinalScore(match, nowMs, liveFeed);
      if (!finalScore) continue;

      const outcome = evaluateChallengeOutcome(
        ch.challengerHomeScore,
        ch.challengerAwayScore,
        ch.opponentHomeScore,
        ch.opponentAwayScore,
        finalScore.home,
        finalScore.away
      );

      const expiresAtMs = nowMs + 24 * 60 * 60 * 1000;
      const winningTeam =
        finalScore.home > finalScore.away
          ? ch.team1
          : finalScore.away > finalScore.home
          ? ch.team2
          : ch.team1;

      if (outcome === 'draw') {
        updatedChallenges.push({
          ...ch,
          status: 'draw',
          finalScore: finalScore.formatted,
          resolvedAtMs: nowMs,
        });
      } else {
        const winnerIsChallenger = outcome === 'challenger';
        const winnerId = winnerIsChallenger ? ch.challengerId : ch.opponentId;
        const winnerName = winnerIsChallenger ? ch.challengerName : ch.opponentName;
        const loserId = winnerIsChallenger ? ch.opponentId : ch.challengerId;
        const loserName = winnerIsChallenger ? ch.opponentName : ch.challengerName;

        updatedChallenges.push({
          ...ch,
          status: winnerIsChallenger ? 'won_challenger' : 'won_opponent',
          winnerId,
          winnerName,
          loserId,
          loserName,
          winningTeam,
          finalScore: finalScore.formatted,
          penaltyExpiresAtMs: expiresAtMs,
          resolvedAtMs: nowMs,
        });

        const winKey = resolveUserKey(winnerId, winnerName);
        const loseKey = resolveUserKey(loserId, loserName);
        if (winKey) {
          userPointsDelta.set(winKey, (userPointsDelta.get(winKey) || 0) + 40);
        }
        if (loseKey) {
          userNewPenalty.set(loseKey, {
            challengeId: ch.id,
            winnerId,
            winnerName,
            loserId,
            winningTeam,
            penaltyType: ch.penaltyType,
            startedAtMs: nowMs,
            expiresAtMs,
          });
        }
      }
    }

    if (updatedPredictions.length === 0 && updatedChallenges.length === 0) return;

    markMutated();

    if (updatedPredictions.length > 0) {
      const predMap = new Map(updatedPredictions.map((p) => [p.id, p]));
      setLockedPredictions((prev) => prev.map((p) => predMap.get(p.id) || p));
      void remoteDb.saveLockedPredictionsBatch(updatedPredictions);
    }

    if (updatedChallenges.length > 0) {
      const chMap = new Map(updatedChallenges.map((c) => [c.id, c]));
      setChallenges((prev) => prev.map((c) => chMap.get(c.id) || c));
      void remoteDb.saveChallengesBatch(updatedChallenges);
    }

    if (
      userPointsDelta.size > 0 ||
      userCertifiedDelta.size > 0 ||
      userNewPenalty.size > 0
    ) {
      const changedUserRecords: RegisteredUserRecord[] = [];
      setRegisteredUsers((prev) =>
        prev.map((u) => {
          const ptsAdd = userPointsDelta.get(u.id) || 0;
          const certAdd = userCertifiedDelta.get(u.id) || 0;
          const newPen = userNewPenalty.get(u.id);
          if (ptsAdd === 0 && certAdd === 0 && !newPen) return u;
          const nextRec: RegisteredUserRecord = {
            ...u,
            points: (u.points || 0) + ptsAdd,
            isCertifiedSeer: u.isCertifiedSeer || certAdd > 0,
            certifiedSeerCount: (u.certifiedSeerCount || 0) + certAdd,
            activePenalty: newPen || u.activePenalty,
          };
          changedUserRecords.push(nextRec);
          return nextRec;
        })
      );

      if (changedUserRecords.length > 0) {
        void remoteDb.saveRegisteredUsersBatch(changedUserRecords);
      }

      const matchedCur = registeredUsers.find(
        (u) =>
          curKeys.has(u.id.toLowerCase()) ||
          curKeys.has(u.name.trim().toLowerCase()) ||
          (u.whatsapp && curKeys.has(u.whatsapp.replace(/\s+/g, '')))
      );
      if (matchedCur) {
        const ptsAdd = userPointsDelta.get(matchedCur.id) || 0;
        const certAdd = userCertifiedDelta.get(matchedCur.id) || 0;
        const newPen = userNewPenalty.get(matchedCur.id);
        if (ptsAdd > 0 || certAdd > 0 || newPen) {
          setUser((prev) => {
            const nextProfile: UserProfile = {
              ...prev,
              points: (prev.points || 0) + ptsAdd,
              isCertifiedSeer: prev.isCertifiedSeer || certAdd > 0,
              certifiedSeerCount: (prev.certifiedSeerCount || 0) + certAdd,
              activePenalty: newPen || prev.activePenalty,
            };
            sessionStore.saveUser(nextProfile);
            return nextProfile;
          });
        }
      }
    }

    if (currentUserWonSeer) {
      launchWonCelebration();
      showToast({
        title: "🏆 J'l'avais dit ! Badge Devin Certifié débloqué",
        message: 'Votre prono verrouillé est exact ! +50 points et messages dorés activés.',
        type: 'success',
        duration: 5500,
      });
    }
  }, [
    isAuthenticated,
    matches,
    liveFeed,
    lockedPredictions,
    challenges,
    registeredUsers,
    nowMs,
    launchWonCelebration,
    showToast,
  ]);

  const handleSendMessage = (msg: ChatMessage) => {
    markMutated();
    setChatMessages((prev) => [msg, ...prev]);
    void remoteDb.saveChatMessage(msg);
    const senderId = getCurrentUserRecordId();
    void dispatchServerPush({
      category: 'chat',
      title: msg.recipientId
        ? `💬 ${msg.senderName} a répondu`
        : `💬 ${msg.senderName} dans le chat`,
      body: `"${msg.text.slice(0, 140)}"`,
      icon: msg.senderAvatar || WESCORE_PUSH_ICON,
      tag: `chat_${msg.id}`,
      excludeUserId: senderId,
      targetUserIds: msg.recipientId ? [msg.recipientId] : undefined,
      data: {
        category: 'chat',
        targetTab: 'chat',
        matchId: msg.matchId,
        senderId,
      },
    });
  };

  const getCurrentUserRecordId = () => {
    const cleanPhone = (user.whatsapp || '').replace(/\s+/g, '');
    const cleanName = (user.name || '').trim().toLowerCase();
    const rec = registeredUsers.find(
      (u) =>
        (cleanPhone && u.whatsapp.replace(/\s+/g, '') === cleanPhone) ||
        (cleanName && u.name.trim().toLowerCase() === cleanName)
    );
    return rec?.id || (cleanPhone ? `user_${cleanPhone}` : `user_${cleanName}`);
  };

  const handleLockPrediction = async (params: {
    match: Match;
    homeScore: number;
    awayScore: number;
    rawText: string;
    recipientId?: string;
    contextMatchId?: string;
  }): Promise<LockedPrediction | null> => {
    if (isDemoAccount(user)) return null;
    const now = Date.now();
    const check = canLockPredictionForMatch(params.match, now, liveFeed);
    if (!check.allowed) {
      showToast({
        title: 'Verrouillage fermé',
        message: check.reason || 'Impossible après le coup d’envoi.',
        type: 'warning',
      });
      return null;
    }

    const userId = getCurrentUserRecordId();
    const effective = getEffectiveUserIdentity(user, lockedPredictions, challenges, now);
    const predId = `lpred_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const pred: LockedPrediction = {
      id: predId,
      matchId: params.match.id,
      matchLabel: `${params.match.team1} vs ${params.match.team2}`,
      team1: params.match.team1,
      team2: params.match.team2,
      league: params.match.league,
      sport: params.match.sport,
      matchDate: params.match.date,
      matchTime: params.match.time,
      userId,
      userName: effective.displayName,
      userAvatar: effective.displayAvatar,
      rawText: params.rawText,
      predictedHomeScore: params.homeScore,
      predictedAwayScore: params.awayScore,
      lockedAtStr: formatExactLockTimestamp(now),
      lockedAtMs: now,
      status: 'locked',
    };

    const linkedChatMsg: ChatMessage = {
      id: `chat_${now}_${Math.random().toString(36).slice(2, 7)}`,
      senderId: userId,
      senderName: effective.displayName,
      senderAvatar: effective.displayAvatar,
      recipientId: params.recipientId,
      matchId: params.recipientId ? undefined : params.contextMatchId || params.match.id,
      lockedPredictionId: predId,
      text: params.rawText,
      createdAt: new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAtMs: now,
    };

    markMutated();
    setLockedPredictions((prev) => [pred, ...prev]);
    setChatMessages((prev) => [linkedChatMsg, ...prev]);
    void remoteDb.saveLockedPrediction(pred);
    void remoteDb.saveChatMessage(linkedChatMsg);

    showToast({
      title: "Prono verrouillé ! 🔒",
      message: `${params.match.team1} ${params.homeScore}-${params.awayScore} ${params.match.team2} scellé à ${pred.lockedAtStr}`,
      type: 'success',
      duration: 3400,
    });
    return pred;
  };

  const handleCreateChallenge = async (params: {
    opponent: Pick<RegisteredUserRecord, 'id' | 'name' | 'avatar'>;
    match: Match;
    homeScore: number;
    awayScore: number;
    penaltyType: 'jersey' | 'pseudo';
    tauntText: string;
    recipientId?: string;
    contextMatchId?: string;
  }): Promise<FaceOffChallenge | null> => {
    if (isDemoAccount(user)) return null;
    const now = Date.now();
    const challengerId = getCurrentUserRecordId();
    const effective = getEffectiveUserIdentity(user, lockedPredictions, challenges, now);
    const challengeId = `chl_${now}_${Math.random().toString(36).slice(2, 7)}`;

    const newChallenge: FaceOffChallenge = {
      id: challengeId,
      matchId: params.match.id,
      matchLabel: `${params.match.team1} vs ${params.match.team2}`,
      team1: params.match.team1,
      team2: params.match.team2,
      league: params.match.league,
      sport: params.match.sport,
      matchDate: params.match.date,
      matchTime: params.match.time,
      challengerId,
      challengerName: effective.displayName,
      challengerAvatar: effective.displayAvatar,
      challengerHomeScore: params.homeScore,
      challengerAwayScore: params.awayScore,
      opponentId: params.opponent.id,
      opponentName: params.opponent.name,
      opponentAvatar: params.opponent.avatar,
      penaltyType: params.penaltyType,
      tauntText: params.tauntText,
      status: 'pending',
      createdAt: new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAtMs: now,
    };

    const linkedChatMsg: ChatMessage = {
      id: `chat_${now}_${Math.random().toString(36).slice(2, 7)}`,
      senderId: challengerId,
      senderName: effective.displayName,
      senderAvatar: effective.displayAvatar,
      recipientId: params.recipientId || params.opponent.id,
      matchId: params.contextMatchId,
      challengeId,
      text: params.tauntText,
      createdAt: newChallenge.createdAt,
      createdAtMs: now,
    };

    markMutated();
    setChallenges((prev) => [newChallenge, ...prev]);
    setChatMessages((prev) => [linkedChatMsg, ...prev]);
    void remoteDb.saveChallenge(newChallenge);
    void remoteDb.saveChatMessage(linkedChatMsg);

    void dispatchServerPush({
      category: 'chat',
      title: '🔥 Défi lancé !',
      body: `${effective.displayName} te défie : "${
        params.tauntText ||
        `Moi je dis ${params.homeScore}-${params.awayScore} pour ${params.match.team1} vs ${params.match.team2}, toi tu dis quoi ?`
      }"`,
      icon: effective.displayAvatar || WESCORE_PUSH_ICON,
      tag: `chal_${challengeId}`,
      excludeUserId: challengerId,
      targetUserIds: [params.opponent.id],
      data: {
        category: 'chat',
        targetTab: 'chat',
        matchId: params.match.id,
        senderId: challengerId,
      },
    });

    showToast({
      title: `Défi envoyé à ${params.opponent.name} ⚔️`,
      message: `${params.match.team1} ${params.homeScore}-${params.awayScore} ${params.match.team2}`,
      type: 'success',
      duration: 3200,
    });
    return newChallenge;
  };

  const handleAcceptChallenge = (
    challengeId: string,
    opponentHomeScore: number,
    opponentAwayScore: number
  ) => {
    markMutated();
    const now = Date.now();
    setChallenges((prev) =>
      prev.map((c) => {
        if (c.id !== challengeId) return c;
        const updated: FaceOffChallenge = {
          ...c,
          opponentHomeScore,
          opponentAwayScore,
          status: 'accepted',
          acceptedAtMs: now,
        };
        void remoteDb.saveChallenge(updated);
        return updated;
      })
    );
    showToast({
      title: 'Défi relevé ! ⚔️',
      message: `Votre score ${opponentHomeScore}-${opponentAwayScore} est verrouillé pour le duel.`,
      type: 'success',
    });
  };

  const handleDeclineChallenge = (challengeId: string) => {
    markMutated();
    setChallenges((prev) =>
      prev.map((c) => {
        if (c.id !== challengeId) return c;
        const updated: FaceOffChallenge = {
          ...c,
          status: 'declined',
        };
        void remoteDb.saveChallenge(updated);
        return updated;
      })
    );
    showToast({
      title: 'Défi refusé',
      type: 'info',
    });
  };

  const handleSendTribuneReaction = (
    matchId: string,
    matchLabel: string,
    type: TribuneReactionType
  ) => {
    const now = Date.now();
    // Strict guard: block reactions before kickoff
    const matchedLocal = matches.find((m) => m.id === matchId);
    if (matchedLocal) {
      const timing = computeMatchTimingState(matchedLocal, now, liveFeed);
      if (!timing.isLiveNow || timing.isFinished) {
        showToast({
          title: 'Tribune verrouillée avant le coup d’envoi',
          message: 'Les réactions s’ouvrent uniquement au coup d’envoi.',
          type: 'warning',
        });
        return;
      }
    }

    const userId = getCurrentUserRecordId();
    const effective = getEffectiveUserIdentity(user, lockedPredictions, challenges, now);
    const reaction: TribuneReaction = {
      id: `trib_${now}_${Math.random().toString(36).slice(2, 8)}`,
      matchId,
      matchLabel,
      userId,
      userName: effective.displayName || 'Supporter',
      type,
      createdAtMs: now,
    };

    markMutated();
    setTribuneReactions((prev) => [reaction, ...prev.slice(0, 199)]);
    void remoteDb.saveTribuneReaction(reaction);
  };

  const handleSubmitPlayerVote = async (vote: PlayerRatingVote): Promise<boolean> => {
    if (isDemoAccount(user)) return false;
    markMutated();
    const oldStats = computePlayerAggregatedStats(vote.playerName, playerRatings);
    const nextRatings = [vote, ...playerRatings.filter((v) => v.id !== vote.id)];
    const newStats = computePlayerAggregatedStats(vote.playerName, nextRatings);
    setPlayerRatings(nextRatings);
    const res = await remoteDb.savePlayerRating(vote);
    if (res.ok && (newStats.displayNote !== oldStats.displayNote || vote.phase === 'verdict')) {
      const prevDisplay = oldStats.totalFans > 0 ? oldStats.displayNote.toFixed(1) : '7.0';
      const nextDisplay = newStats.displayNote.toFixed(1);
      const totalFans = Math.max(1, newStats.totalFans);
      void dispatchServerPush({
        category: 'ratings',
        title: '⭐ Ta note a bougé !',
        body: `${vote.playerName} vient de passer de ${prevDisplay} à ${nextDisplay} sur WeScore. ${totalFans} fan(s) viennent de le noter.`,
        icon: activePlayerTarget?.photoUrl || WESCORE_PUSH_ICON,
        tag: `rating_player_${vote.playerName.toLowerCase()}`,
        excludeUserId: vote.userId,
        data: {
          category: 'ratings',
          playerName: vote.playerName,
          clubName: vote.clubName,
        },
      });
    }
    return res.ok;
  };

  const handleSubmitVerifiedReply = async (reply: VerifiedPlayerReply): Promise<boolean> => {
    if (isDemoAccount(user) || !user.isVerifiedPlayer) return false;
    markMutated();
    setPlayerReplies((prev) => [reply, ...prev.filter((r) => r.id !== reply.id)]);
    const res = await remoteDb.saveVerifiedPlayerReply(reply);
    return res.ok;
  };

  const handleSubmitClubVote = async (vote: ClubRatingVote): Promise<boolean> => {
    if (isDemoAccount(user)) return false;
    markMutated();
    setClubRatings((prev) => [vote, ...prev.filter((v) => v.id !== vote.id)]);
    const res = await remoteDb.saveClubRating(vote);
    if (res.ok) {
      void dispatchServerPush({
        category: 'ratings',
        title: '📈 Ton club monte !',
        body: `${vote.clubName} vient de recevoir une nouvelle note fans (${vote.overallScore.toFixed(1)}/10) sur WeScore.`,
        icon: WESCORE_PUSH_ICON,
        tag: `rating_club_${vote.clubName.toLowerCase()}`,
        excludeUserId: vote.userId,
        data: {
          category: 'ratings',
          clubName: vote.clubName,
        },
      });
    }
    return res.ok;
  };

  const handleToggleClubSubscription = async (
    sub: ClubSubscription,
    subscribe: boolean
  ): Promise<boolean> => {
    if (isDemoAccount(user)) return false;
    markMutated();
    if (subscribe) {
      setClubSubscriptions((prev) => [sub, ...prev.filter((s) => s.id !== sub.id)]);
      const res = await remoteDb.saveClubSubscription(sub);
      if (res.ok) {
        const chosenClub = sub.clubName;
        const curUser = userRef.current;
        if (!curUser.favoriteClub) {
          const updatedProfile: UserProfile = { ...curUser, favoriteClub: chosenClub };
          userRef.current = updatedProfile;
          setUser(updatedProfile);
          sessionStore.saveUser(updatedProfile);
          void syncPushPreferencesToServer({
            userId: getCurrentUserRecordId(),
            userName: updatedProfile.name,
            favoriteClub: chosenClub,
            favoritePlayers: updatedProfile.favoritePlayers,
            prefs: updatedProfile.notificationPrefs || DEFAULT_NOTIFICATION_PREFS,
          });
        }
        if (!curUser.hasAnsweredPushPrompt && getNotificationPermissionState() === 'default') {
          setIsPushPromptOpen(true);
        }
      }
      return res.ok;
    } else {
      setClubSubscriptions((prev) => prev.filter((s) => s.id !== sub.id));
      const res = await remoteDb.deleteClubSubscription(sub.id);
      return res.ok;
    }
  };

  const handleTogglePlayerSubscription = (playerName: string) => {
    if (isDemoAccount(user)) {
      setIsDemoAuthModalOpen(true);
      return;
    }
    markMutated();
    const userId = getCurrentUserRecordId();
    const prefs = user.notificationPrefs || DEFAULT_NOTIFICATION_PREFS;
    const existing = user.favoritePlayers || [];
    const targetKey = playerName.trim().toLowerCase();
    const alreadyFollowing = existing.some((p) => p.trim().toLowerCase() === targetKey);
    const nextPlayers = alreadyFollowing
      ? existing.filter((p) => p.trim().toLowerCase() !== targetKey)
      : [playerName, ...existing];

    const nextProfile: UserProfile = {
      ...user,
      favoritePlayers: nextPlayers,
    };
    userRef.current = nextProfile;
    setUser(nextProfile);
    sessionStore.saveUser(nextProfile);

    const existingRec = registeredUsers.find((u) => u.id === userId);
    if (existingRec) {
      const updatedRec: RegisteredUserRecord = {
        ...existingRec,
        favoritePlayers: nextPlayers,
      };
      setRegisteredUsers((prev) => [updatedRec, ...prev.filter((u) => u.id !== userId)]);
      void remoteDb.saveRegisteredUser(updatedRec);
    }

    void syncPushPreferencesToServer({
      userId,
      userName: nextProfile.name || 'Supporter',
      favoriteClub: nextProfile.favoriteClub,
      favoritePlayers: nextPlayers,
      prefs,
    });

    showToast({
      title: alreadyFollowing ? `Désabonné de ${playerName}` : `Vous suivez ${playerName} !`,
      type: alreadyFollowing ? 'info' : 'success',
      duration: 2400,
    });
  };

  const handleToggleVerifiedPlayer = (
    userId: string,
    verified: boolean,
    playerName?: string,
    playerClub?: string
  ) => {
    markMutated();
    let updatedRec: RegisteredUserRecord | null = null;
    setRegisteredUsers((prev) =>
      prev.map((u) => {
        if (u.id !== userId) return u;
        updatedRec = {
          ...u,
          isVerifiedPlayer: verified,
          verifiedPlayerName: verified ? playerName || u.name : undefined,
          verifiedPlayerClub: verified ? playerClub : undefined,
        };
        void remoteDb.saveRegisteredUser(updatedRec);
        return updatedRec;
      })
    );

    const curId = getCurrentUserRecordId();
    if (userId === curId) {
      setUser((prev) => {
        const nextProfile: UserProfile = {
          ...prev,
          isVerifiedPlayer: verified,
          verifiedPlayerName: verified ? playerName || prev.name : undefined,
          verifiedPlayerClub: verified ? playerClub : undefined,
        };
        sessionStore.saveUser(nextProfile);
        return nextProfile;
      });
    }

    showToast({
      title: verified ? 'Badge Vérifié par WeScore accordé ✓' : 'Badge Vérifié retiré',
      message: playerName || undefined,
      type: verified ? 'success' : 'info',
    });
  };

  const toggleFavorite = (matchId: string) => {
    const isAlreadyFav = favoriteMatchIds.includes(matchId);
    const matchObj = matches.find((m) => m.id === matchId);
    const matchLabel = matchObj ? `${matchObj.team1} vs ${matchObj.team2}` : undefined;
    setFavoriteMatchIds(prev => {
      const next = prev.includes(matchId)
        ? prev.filter(id => id !== matchId)
        : [matchId, ...prev];
      sessionStore.saveFavorites(next);
      return next;
    });

    if (!isAlreadyFav) {
      const newCount = favoriteCountSinceReward + 1;
      setFavoriteCountSinceReward(newCount);
      if (newCount >= 3) {
        setFavoriteCountSinceReward(0);
        setUser(prev => {
          const nextPoints = (prev.points || 0) + 20;
          const updatedUser = { ...prev, points: nextPoints };
          sessionStore.saveUser(updatedUser);
          return updatedUser;
        });
        showToast({
          title: 'Félicitations ! +20 points bonus 🎉',
          message: 'Vous favorisez souvent les matchs ! Votre activité rapporte 20 points.',
          type: 'success',
          duration: 5000,
        });
        triggerConfetti();
      }
    }

    showToast({
      title: isAlreadyFav ? 'Retiré des favoris' : 'Ajouté aux favoris',
      message: matchLabel,
      type: isAlreadyFav ? 'info' : 'success',
      duration: 2800,
    });
  };

  const extraKnownClubs = useMemo(() => {
    const set = new Set<string>();
    for (const m of matches) {
      if (m.team1?.trim()) set.add(m.team1.trim());
      if (m.team2?.trim()) set.add(m.team2.trim());
    }
    for (const c of clubRatings) {
      if (c.clubName?.trim()) set.add(c.clubName.trim());
    }
    return Array.from(set);
  }, [matches, clubRatings]);

  const extraKnownPlayers = useMemo(() => {
    const set = new Set<string>();
    for (const p of playerRatings) {
      if (p.playerName?.trim()) set.add(p.playerName.trim());
    }
    for (const r of playerReplies) {
      if (r.playerName?.trim()) set.add(r.playerName.trim());
    }
    return Array.from(set);
  }, [playerRatings, playerReplies]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const runWithLoader = (action: () => void, message = 'Chargement en cours...') => {
    setLoadingMessage(message);
    setIsLoading(true);
    setTimeout(() => {
      action();
      setIsLoading(false);
    }, 120);
  };

  // Show 3-second animated splash screen on startup, then AuthScreen
  if (showSplash || !isAuthenticated) {
    return (
      <>
        <AnimatePresence mode="wait">
          {showSplash && (
            <SplashScreen key="splash" onComplete={() => setShowSplash(false)} />
          )}
        </AnimatePresence>
        {!showSplash && (
          <AuthScreen
            initialMode={authInitialMode}
            showUpdateNotice={showUpdateNoticeOnAuth}
            prefillName={showUpdateNoticeOnAuth ? user.name : ''}
            prefillWhatsapp={showUpdateNoticeOnAuth ? user.whatsapp : ''}
            registeredUsers={registeredUsers}
            extraKnownClubs={extraKnownClubs}
            extraKnownPlayers={extraKnownPlayers}
            onLogin={(profile, authType) => {
              if (
                isRestrictedAccountName(profile.name, {
                  checkSportsNames: authType === 'signup',
                  extraKnownClubs,
                  extraKnownPlayers,
                })
              ) {
                return;
              }
              try {
                localStorage.setItem(ONE_TIME_UPDATE_KEY, 'done');
                sessionStorage.removeItem(JUST_UPDATED_SESSION_KEY);
              } catch {
                // ignore storage errors
              }
              shouldRunOneTimeUpdateRef.current = false;
              setShowUpdateNoticeOnAuth(false);
              markMutated();
              runWithLoader(() => {
                const cleanPhone = profile.whatsapp.replace(/\s+/g, '');
                const cleanName = profile.name.trim().toLowerCase();
                const savedUserMatches =
                  authType === 'login' &&
                  user.name &&
                  ((cleanPhone && user.whatsapp.replace(/\s+/g, '') === cleanPhone) ||
                    user.name.trim().toLowerCase() === cleanName);

                const finalProfile: UserProfile = savedUserMatches
                  ? {
                      ...user,
                      name: profile.name,
                      whatsapp: profile.whatsapp,
                      country: profile.country ?? user.country,
                      countryCode: profile.countryCode ?? user.countryCode,
                      promoCode: profile.promoCode ?? user.promoCode,
                      isDemo: false,
                    }
                  : profile;

                setUser(finalProfile);
                setIsAuthenticated(true);
                setCurrentTab('accueil');
                setWelcomeAuthType(authType);
                sessionStore.saveAuth(true, finalProfile);

                const recordId =
                  authType === 'demo'
                    ? 'user_demo'
                    : `user_${cleanPhone || cleanName}`;
                const nowStr = new Date().toLocaleString('fr-FR');

                setRegisteredUsers((prev) => {
                  const existing = prev.find((u) => u.id === recordId);
                  const updatedRecord: RegisteredUserRecord = existing
                    ? {
                        ...existing,
                        name: profile.name,
                        whatsapp: profile.whatsapp,
                        country: profile.country ?? existing.country,
                        countryCode: profile.countryCode ?? existing.countryCode,
                        authType: existing.authType === 'signup' ? 'signup' : authType,
                        lastLoginAt: nowStr,
                        loginCount: existing.loginCount + 1,
                      }
                    : {
                        id: recordId,
                        name: profile.name,
                        whatsapp: profile.whatsapp,
                        country: profile.country,
                        countryCode: profile.countryCode,
                        authType,
                        firstSeenAt: nowStr,
                        lastLoginAt: nowStr,
                        loginCount: 1,
                      };
                  void remoteDb.saveRegisteredUser(updatedRecord);
                  return [updatedRecord, ...prev.filter((u) => u.id !== recordId)];
                });
                showToast({
                  title:
                    authType === 'signup'
                      ? 'Compte créé avec succès !'
                      : authType === 'demo'
                      ? 'Mode Démo activé'
                      : 'Connexion réussie !',
                  message:
                    authType === 'demo'
                      ? 'Créez un compte pour débloquer tous les pronostics.'
                      : `Bienvenue sur WeScore, ${profile.name} !`,
                  type: authType === 'demo' ? 'info' : 'success',
                });
              }, 'Connexion à WeScore...');
            }}
          />
        )}
        <GlobalLoader isLoading={isLoading} message={loadingMessage} />
        {!showSplash && <WonCelebrationBanner visible={showWonBanner} />}
      </>
    );
  }

  const handleAddMatch = async (
    matchData: Omit<Match, 'id' | 'status'>
  ): Promise<RemoteMutationResult> => {
    markMutated();
    setLoadingMessage('Publication sur Supabase...');
    setIsLoading(true);
    try {
      const now = Date.now();
      const newMatchId = 'm_' + now;
      const newMatch: Match = {
        ...matchData,
        id: newMatchId,
        betNumber: matchData.betNumber || generateReferenceNumber(),
        status: 'pending',
      };

      const saveRes = await remoteDb.saveMatch(newMatch);
      if (!saveRes.ok) {
        showToast({
          title: 'Erreur de publication',
          message: saveRes.error || 'Impossible d’enregistrer sur Supabase.',
          type: 'error',
        });
        return saveRes;
      }

      const statusLabel = newMatch.isLive
        ? ' [EN DIRECT]'
        : newMatch.isPreMatch
        ? ' [Avant-match]'
        : '';
      const newNotif: AppNotification = {
        id: 'notif_' + now,
        title: `Nouveau Pronostic Publié !${statusLabel}`,
        message: `${newMatch.team1} vs ${newMatch.team2} (${newMatch.league}) - Cote: ${newMatch.odds}${
          newMatch.points ? ` · ${newMatch.points} pts` : ''
        }`,
        time: "À l'instant",
        read: false,
        matchId: newMatchId,
      };

      seenNotificationIdsRef.current?.add(newNotif.id);
      await remoteDb.saveNotification(newNotif);
      const nextMatches = [newMatch, ...matches];
      setMatches(nextMatches);
      setNotifications(prev => [newNotif, ...prev]);
      triggerToastForNotification(newNotif, nextMatches);
      return { ok: true };
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdateMatchStatus = (matchId: string, status: 'pending' | 'won' | 'lost') => {
    markMutated();
    const targetMatch = matches.find((m) => m.id === matchId);
    runWithLoader(() => {
      const now = new Date();
      const resolvedDate =
        status === 'pending'
          ? undefined
          : `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(
              2,
              '0'
            )}/${now.getFullYear()}`;
      const resolvedTime =
        status === 'pending'
          ? undefined
          : `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      setMatches(prev =>
        prev.map(m => {
          if (m.id === matchId) {
            if (status === 'won') {
              if (m.status !== 'won' && !celebratedMatchIdsRef.current.has(matchId)) {
                celebratedMatchIdsRef.current.add(matchId);
                launchWonCelebration();
              }
            } else {
              celebratedMatchIdsRef.current.delete(matchId);
            }
            previousMatchStatusesRef.current?.set(matchId, status);
            const updated: Match = {
              ...m,
              status,
              isLive: status === 'pending' ? m.isLive : false,
              resolvedDate,
              resolvedTime,
              adminEdited: true,
            };
            void remoteDb.saveMatch(updated);
            return updated;
          }
          return m;
        })
      );

      showToast({
        title:
          status === 'won'
            ? 'Pronostic marqué GAGNÉ !'
            : status === 'lost'
            ? 'Pronostic marqué PERDU'
            : 'Match remis en attente',
        message: targetMatch ? `${targetMatch.team1} vs ${targetMatch.team2}` : undefined,
        type: status === 'won' ? 'success' : status === 'lost' ? 'warning' : 'info',
      });
    }, 'Mise à jour du score...');
  };

  const handleToggleMatchLive = (matchId: string) => {
    markMutated();
    const targetMatch = matches.find((m) => m.id === matchId);
    const nextLive = targetMatch ? !targetMatch.isLive : true;
    setMatches(prev =>
      prev.map(m => {
        if (m.id === matchId) {
          const updated: Match = {
            ...m,
            isLive: !m.isLive,
            isPreMatch: !m.isLive ? false : m.isPreMatch,
            adminEdited: true,
          };
          void remoteDb.saveMatch(updated);
          return updated;
        }
        return m;
      })
    );
    showToast({
      title: nextLive ? 'Match passé EN DIRECT' : 'Match repassé Avant-match',
      message: targetMatch ? `${targetMatch.team1} vs ${targetMatch.team2}` : undefined,
      type: nextLive ? 'notification' : 'info',
    });
  };

  const handleUpdateMatchScore = (matchId: string, newScore: string) => {
    markMutated();
    const targetMatch = matches.find((m) => m.id === matchId);
    const scoreChanged = targetMatch && targetMatch.score !== newScore && targetMatch.status === 'pending';
    setMatches(prev =>
      prev.map(m => {
        if (m.id === matchId) {
          const updated: Match = {
            ...m,
            score: newScore,
            adminEdited: true,
          };
          void remoteDb.saveMatch(updated);
          return updated;
        }
        return m;
      })
    );
    if (scoreChanged && targetMatch) {
      const title = `⚽ BUT ! ${targetMatch.team1} ${newScore} ${targetMatch.team2}`;
      const body = 'Score mis à jour en direct - Clique pour voir la réaction dans le chat';
      const goalNotif: AppNotification = {
        id: `notif_score_${matchId}_${Date.now()}`,
        title,
        message: body,
        time: "À l'instant",
        read: false,
        category: 'goals',
        avatarUrl: WESCORE_PUSH_ICON,
        actionLabel: 'Voir la réaction dans le chat',
        targetTab: 'chat',
        matchId,
        createdAtMs: Date.now(),
      };
      if (isCategoryEnabled('goals')) {
        pushLocalNotification(goalNotif);
        triggerToastForNotification(goalNotif, matches);
      }
      void dispatchServerPush({
        category: 'goals',
        title,
        body,
        tag: `goal_${matchId}_${newScore}`,
        data: { category: 'goals', targetTab: 'chat', matchId },
      });
    } else {
      showToast({
        title: `Score mis à jour : ${newScore}`,
        message: targetMatch ? `${targetMatch.team1} vs ${targetMatch.team2}` : undefined,
        type: 'success',
      });
    }
  };

  const handleDeleteMatch = (matchId: string) => {
    markMutated();
    const targetMatch = matches.find((m) => m.id === matchId);
    if (matchId.startsWith('auto_') || targetMatch?.isAuto) {
      const nextDeleted = Array.from(new Set([...deletedAutoIdsRef.current, matchId]));
      deletedAutoIdsRef.current = nextDeleted;
      saveLocalDeletedAutoIds(nextDeleted);
      void remoteDb.saveDeletedAutoIds(nextDeleted);
    }
    runWithLoader(() => {
      setMatches(prev => prev.filter(m => m.id !== matchId));
      setFavoriteMatchIds(prev => {
        const next = prev.filter(id => id !== matchId);
        sessionStore.saveFavorites(next);
        return next;
      });
      void remoteDb.deleteMatch(matchId);
      showToast({
        title: 'Match supprimé',
        type: 'info',
      });
    }, 'Suppression...');
  };

  const handleAddMatchComment = async (matchId: string, text: string): Promise<boolean> => {
    if (isDemoAccount(user)) return false;
    const cleanText = text.trim().slice(0, 400);
    if (!cleanText) return false;

    const now = Date.now();
    const authorId = getCurrentUserRecordId();
    const effective = getEffectiveUserIdentity(user, lockedPredictions, challenges, now);
    const newComment: MatchComment = {
      id: `cmt_${now}_${Math.random().toString(36).slice(2, 7)}`,
      matchId,
      authorId,
      authorName: effective.displayName?.trim() || 'Membre WeScore',
      authorCountry: user.country,
      text: cleanText,
      createdAt: new Date(now).toLocaleString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
      createdAtMs: now,
    };

    markMutated();
    setMatchComments((prev) => [newComment, ...prev]);
    const res = await remoteDb.saveComment(newComment);
    if (!res.ok) {
      showToast({
        title: 'Envoi impossible',
        message: res.error || 'Le commentaire n’a pas pu être enregistré.',
        type: 'error',
      });
      return false;
    }

    const matchedMatch = matches.find((m) => m.id === matchId);
    void dispatchServerPush({
      category: 'chat',
      title: `💬 ${newComment.authorName} a commenté${matchedMatch ? ` (${matchedMatch.team1} vs ${matchedMatch.team2})` : ''}`,
      body: `"${cleanText.slice(0, 140)}"`,
      icon: user.avatar || WESCORE_PUSH_ICON,
      tag: `cmt_${newComment.id}`,
      excludeUserId: authorId,
      data: {
        category: 'chat',
        matchId,
        senderId: authorId,
      },
    });

    showToast({
      title: 'Commentaire publié !',
      message: 'Votre avis est désormais visible par tout le monde.',
      type: 'success',
      duration: 2400,
    });
    return true;
  };

  const handleSelectFavoriteClub = (clubName: string) => {
    markMutated();
    const userId = getCurrentUserRecordId();
    const prefs = user.notificationPrefs || DEFAULT_NOTIFICATION_PREFS;
    const nextProfile: UserProfile = {
      ...user,
      favoriteClub: clubName,
      notificationPrefs: prefs,
    };
    userRef.current = nextProfile;
    setUser(nextProfile);
    sessionStore.saveUser(nextProfile);

    const existingRec = registeredUsers.find((u) => u.id === userId);
    if (existingRec) {
      const updatedRec: RegisteredUserRecord = {
        ...existingRec,
        favoriteClub: clubName,
        notificationPrefs: prefs,
      };
      setRegisteredUsers((prev) => [updatedRec, ...prev.filter((u) => u.id !== userId)]);
      void remoteDb.saveRegisteredUser(updatedRec);
    }

    void syncPushPreferencesToServer({
      userId,
      userName: nextProfile.name || 'Supporter',
      favoriteClub: clubName,
      favoritePlayers: nextProfile.favoritePlayers,
      prefs,
    });

    setIsFavoriteClubPickerOpen(false);

    if (!nextProfile.hasAnsweredPushPrompt && getNotificationPermissionState() === 'default') {
      setIsPushPromptOpen(true);
    } else {
      showToast({
        title: `Club préféré : ${clubName}`,
        message: 'Vos alertes de buts et classements sont réglées sur ce club.',
        type: 'success',
      });
    }
  };

  const handleAcceptPushPrompt = async () => {
    const userId = getCurrentUserRecordId();
    const prefs = user.notificationPrefs || DEFAULT_NOTIFICATION_PREFS;
    const res = await subscribeToWeScorePush({
      userId,
      userName: user.name || 'Supporter',
      favoriteClub: user.favoriteClub,
      favoritePlayers: user.favoritePlayers,
      prefs,
    });

    const nextProfile: UserProfile = {
      ...user,
      hasAnsweredPushPrompt: true,
      notificationPrefs: prefs,
    };
    userRef.current = nextProfile;
    setUser(nextProfile);
    sessionStore.saveUser(nextProfile);

    const existingRec = registeredUsers.find((u) => u.id === userId);
    if (existingRec) {
      const updatedRec: RegisteredUserRecord = {
        ...existingRec,
        hasAnsweredPushPrompt: true,
        notificationPrefs: prefs,
      };
      setRegisteredUsers((prev) => [updatedRec, ...prev.filter((u) => u.id !== userId)]);
      void remoteDb.saveRegisteredUser(updatedRec);
    }

    setIsPushPromptOpen(false);
    if (res.permission === 'granted') {
      playNotificationChime('goals');
      showToast({
        title: 'Notifications WeScore activées 🔔',
        message: 'Vous recevrez les buts en direct (<3s), notes et messages même app fermée.',
        type: 'success',
        duration: 4500,
      });
    } else {
      showToast({
        title: 'Autorisation non accordée',
        message: res.error || 'Vous pouvez les activer à tout moment dans Profil → Réglages.',
        type: 'info',
      });
    }
  };

  const handleDeclinePushPrompt = () => {
    const userId = getCurrentUserRecordId();
    const nextProfile: UserProfile = {
      ...user,
      hasAnsweredPushPrompt: true,
    };
    userRef.current = nextProfile;
    setUser(nextProfile);
    sessionStore.saveUser(nextProfile);
    const existingRec = registeredUsers.find((u) => u.id === userId);
    if (existingRec) {
      const updatedRec: RegisteredUserRecord = { ...existingRec, hasAnsweredPushPrompt: true };
      void remoteDb.saveRegisteredUser(updatedRec);
    }
    setIsPushPromptOpen(false);
  };

  const handleUpdateNotificationPrefs = (prefs: NotificationPreferences) => {
    markMutated();
    const userId = getCurrentUserRecordId();
    const nextProfile: UserProfile = {
      ...user,
      notificationPrefs: prefs,
    };
    userRef.current = nextProfile;
    setUser(nextProfile);
    sessionStore.saveUser(nextProfile);

    const existingRec = registeredUsers.find((u) => u.id === userId);
    if (existingRec) {
      const updatedRec: RegisteredUserRecord = {
        ...existingRec,
        notificationPrefs: prefs,
      };
      setRegisteredUsers((prev) => [updatedRec, ...prev.filter((u) => u.id !== userId)]);
      void remoteDb.saveRegisteredUser(updatedRec);
    }

    void syncPushPreferencesToServer({
      userId,
      userName: nextProfile.name || 'Supporter',
      favoriteClub: nextProfile.favoriteClub,
      favoritePlayers: nextProfile.favoritePlayers,
      prefs,
    });
  };

  const handleSendTestNotification = () => {
    const sampleClub = user.favoriteClub || 'Real Madrid';
    const testNotif: AppNotification = {
      id: `notif_goal_test_${Date.now()}`,
      title: `⚽ BUT ! ${sampleClub} 1-0 Barça`,
      message: "Mbappé vient de marquer à la 67' - Clique pour voir la réaction dans le chat",
      time: "À l'instant",
      read: false,
      category: 'goals',
      avatarUrl: WESCORE_PUSH_ICON,
      actionLabel: 'Voir la réaction dans le chat',
      targetTab: 'chat',
      createdAtMs: Date.now(),
    };
    pushLocalNotification(testNotif);
    playNotificationChime('goals');
    showToast({
      title: testNotif.title,
      message: testNotif.message,
      type: 'notification',
      avatarUrl: WESCORE_PUSH_ICON,
      duration: 6000,
      onClick: () => navigateFromNotification(testNotif, matches),
    });
    void showSystemNotificationIfGranted({
      title: testNotif.title,
      body: testNotif.message,
      icon: WESCORE_PUSH_ICON,
      tag: testNotif.id,
      category: 'goals',
      data: { category: 'goals', targetTab: 'chat' },
    });
    void dispatchServerPush({
      category: 'goals',
      title: testNotif.title,
      body: testNotif.message,
      tag: testNotif.id,
      targetUserIds: [getCurrentUserRecordId()],
      data: { category: 'goals', targetTab: 'chat' },
    });
  };

  const handleDeleteRegisteredUser = (userId: string) => {
    markMutated();
    setRegisteredUsers(prev => prev.filter(u => u.id !== userId));
    void remoteDb.deleteRegisteredUser(userId);
    showToast({
      title: 'Membre supprimé',
      type: 'info',
    });
  };

  const handleMarkAllRead = () => {
    markMutated();
    runWithLoader(() => {
      localEphemeralNotifsRef.current = localEphemeralNotifsRef.current.map((n) => ({
        ...n,
        read: true,
      }));
      setNotifications(prev => {
        const next = prev.map(n => ({ ...n, read: true }));
        void remoteDb.saveAllNotifications(next);
        return next;
      });
      showToast({
        title: 'Notifications lues',
        message: 'Toutes vos notifications sont marquées comme lues.',
        type: 'success',
      });
    }, 'Actualisation...');
  };

  const handleClearNotifications = () => {
    markMutated();
    runWithLoader(() => {
      localEphemeralNotifsRef.current = [];
      setNotifications([]);
      void remoteDb.clearNotifications();
      showToast({
        title: 'Notifications effacées',
        type: 'info',
      });
    }, 'Nettoyage...');
  };

  const handleLogout = () => {
    runWithLoader(() => {
      setAuthInitialMode('signup');
      setCurrentTab('accueil');
      setIsAuthenticated(false);
      sessionStore.saveAuth(false);
      showToast({
        title: 'Déconnexion réussie',
        type: 'info',
      });
    }, 'Déconnexion...');
  };

  const handleRequestAuthFromDemo = (mode: 'login' | 'signup') => {
    runWithLoader(() => {
      setAuthInitialMode(mode);
      setCurrentTab('accueil');
      setIsAuthenticated(false);
      sessionStore.saveAuth(false);
    }, mode === 'signup' ? 'Ouverture inscription...' : 'Ouverture connexion...');
  };

  const isDemo = isDemoAccount(user);
  const effectiveUser: UserProfile = isDemo
    ? { ...user, isDemo: true }
    : user;
  const visibleMatches = matches;

  const liveMatchCount = matches.filter(
    (m) => m.status === 'pending' && computeMatchTimingState(m, nowMs, liveFeed).isLiveNow
  ).length;
  const hasLiveMatch = liveMatchCount > 0;

  const showTopHeader = !['scores', 'vestiaire', 'chat'].includes(currentTab);

  return (
    <div className="h-[100dvh] w-full bg-white text-slate-900 font-sans relative selection:bg-[#0EA5E9] selection:text-white overflow-hidden flex flex-col">
      {/* Top Header (hidden on Scores, Vestiaire, and Chat) */}
      <Header
        unreadCount={unreadCount}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
        onTriggerAdminAccess={() => setIsAdminLoginOpen(true)}
        user={effectiveUser}
        onLogout={handleLogout}
        visible={showTopHeader}
        hasLiveMatch={hasLiveMatch}
        liveMatchCount={liveMatchCount}
      />

      {/* Main Swipeable Tab Content */}
      <main
        className="flex-1 w-full overflow-hidden relative transition-[padding] duration-250 ease-out"
        style={{
          paddingTop: showTopHeader
            ? 'calc(max(env(safe-area-inset-top, 0px), 3px) + 58px)'
            : 'max(env(safe-area-inset-top, 0px), 6px)',
        }}
      >
        <SwipeableTabs
          tabs={BOTTOM_TABS}
          currentTab={currentTab}
          onTabChange={setCurrentTab}
          selfScrollingIndices={[0, 1, 2, 3]}
        >
          <HomeTab
            matches={visibleMatches}
            liveFeed={liveFeed}
            user={effectiveUser}
            favoriteMatchIds={favoriteMatchIds}
            isLoadingData={isHydratingData}
            isActiveTab={currentTab === 'accueil'}
            onToggleFavorite={toggleFavorite}
            onSelectMatch={(match) => setSelectedMatch(match)}
            onDemoLockedClick={() => setIsDemoAuthModalOpen(true)}
            onOpenLiveCenter={() => {
              setLiveCenterTab('scores');
              setLiveCenterSearchHint('');
              setIsLiveCenterOpen(true);
            }}
            onOpenLiveStream={(matchLabel) => {
              setLiveCenterTab('streaming');
              setLiveCenterSearchHint(matchLabel || '');
              setIsLiveCenterOpen(true);
            }}
            onOpenDirectory={() => setCurrentTab('vestiaire')}
          />
          <ScoresTab
            matches={visibleMatches}
            liveFeed={liveFeed}
            user={effectiveUser}
            favoriteMatchIds={favoriteMatchIds}
            isLoadingData={isHydratingData}
            isActiveTab={currentTab === 'scores'}
            onToggleFavorite={toggleFavorite}
            onSelectMatch={(match) => setSelectedMatch(match)}
            onDemoLockedClick={() => setIsDemoAuthModalOpen(true)}
            onOpenLiveCenter={() => {
              setLiveCenterTab('scores');
              setLiveCenterSearchHint('');
              setIsLiveCenterOpen(true);
            }}
            onOpenLiveStream={(matchLabel) => {
              setLiveCenterTab('streaming');
              setLiveCenterSearchHint(matchLabel || '');
              setIsLiveCenterOpen(true);
            }}
          />
          <VestiaireTab
            user={effectiveUser}
            currentUserId={getCurrentUserRecordId()}
            matches={visibleMatches}
            allPlayerVotes={playerRatings}
            allClubVotes={clubRatings}
            allClubSubscriptions={clubSubscriptions}
            isLoadingData={isHydratingData}
            isActiveTab={currentTab === 'vestiaire'}
            onSelectPlayer={(p) => setActivePlayerTarget(p)}
            onSelectClub={(c) => setActiveClubTarget(c)}
            onToggleClubSubscription={handleToggleClubSubscription}
            onTogglePlayerSubscription={handleTogglePlayerSubscription}
            onDemoLockedClick={() => setIsDemoAuthModalOpen(true)}
          />
          <ChatTab
            currentUser={effectiveUser}
            registeredUsers={registeredUsers}
            messages={chatMessages}
            matches={visibleMatches}
            liveFeed={liveFeed}
            nowMs={nowMs}
            lockedPredictions={lockedPredictions}
            challenges={challenges}
            tribuneReactions={tribuneReactions}
            isLoadingData={isHydratingData}
            isActiveTab={currentTab === 'chat'}
            initialTribuneMatchId={pendingTribuneMatchId}
            onClearInitialTribune={() => setPendingTribuneMatchId(null)}
            onSendMessage={handleSendMessage}
            onLockPrediction={handleLockPrediction}
            onCreateChallenge={handleCreateChallenge}
            onAcceptChallenge={handleAcceptChallenge}
            onDeclineChallenge={handleDeclineChallenge}
            onSendTribuneReaction={handleSendTribuneReaction}
            onDemoLockedClick={() => setIsDemoAuthModalOpen(true)}
            onBack={() => setCurrentTab('accueil')}
          />
          <ProfileTab
            user={effectiveUser}
            matches={visibleMatches}
            lockedPredictions={lockedPredictions}
            challenges={challenges}
            clubSubscriptions={clubSubscriptions}
            extraKnownClubs={extraKnownClubs}
            extraKnownPlayers={extraKnownPlayers}
            nowMs={nowMs}
            isLoadingData={isHydratingData}
            isActiveTab={currentTab === 'profil'}
            onAcceptChallenge={handleAcceptChallenge}
            onDeclineChallenge={handleDeclineChallenge}
            onOpenMyVerifiedPlayerPage={
              effectiveUser.isVerifiedPlayer
                ? () =>
                    setActivePlayerTarget({
                      name: effectiveUser.verifiedPlayerName || effectiveUser.name,
                      clubName: effectiveUser.verifiedPlayerClub || 'Club',
                      photoUrl: effectiveUser.avatar,
                    })
                : undefined
            }
            onOpenClub={(clubName) => setActiveClubTarget({ name: clubName, sport: 'Football' })}
            onUpdateUser={(updated) => {
              if (
                updated.name &&
                isRestrictedAccountName(updated.name, {
                  checkSportsNames: true,
                  extraKnownClubs,
                  extraKnownPlayers,
                })
              ) {
                return;
              }
              markMutated();
              runWithLoader(() => {
                setUser(prev => {
                  const next = { ...prev, ...updated, isDemo: prev.isDemo };
                  sessionStore.saveUser(next);
                  const cleanPhone = next.whatsapp.replace(/\s+/g, '');
                  const cleanName = next.name.trim().toLowerCase();
                  setRegisteredUsers(prevUsers =>
                    prevUsers.map(u => {
                      const matches =
                        (cleanPhone && u.whatsapp.replace(/\s+/g, '') === cleanPhone) ||
                        (cleanName && u.name.trim().toLowerCase() === cleanName);
                      if (!matches) return u;
                      const updatedRec: RegisteredUserRecord = {
                        ...u,
                        name: next.name,
                        whatsapp: next.whatsapp,
                        country: next.country ?? u.country,
                        countryCode: next.countryCode ?? u.countryCode,
                      };
                      void remoteDb.saveRegisteredUser(updatedRec);
                      return updatedRec;
                    })
                  );
                  return next;
                });
                showToast({
                  title: 'Profil mis à jour !',
                  type: 'success',
                });
              }, 'Mise à jour du profil...');
            }}
            onUpdateNotificationPrefs={handleUpdateNotificationPrefs}
            onOpenFavoriteClubPicker={() => setIsFavoriteClubPickerOpen(true)}
            onRequestEnablePush={() => setIsPushPromptOpen(true)}
            onSendTestNotification={handleSendTestNotification}
            onLogout={handleLogout}
            onOpenRobotGuide={() => setIsRobotGuideOpen(true)}
          />
        </SwipeableTabs>
      </main>

      {/* Bottom Navigation (Hidden in Chat Tab) */}
      {currentTab !== 'chat' && (
        <Navbar
          currentTab={currentTab}
          onTabChange={setCurrentTab}
        />
      )}

      {/* Notifications Modal */}
      <NotificationsModal
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        notifications={notifications}
        isLoadingData={isHydratingData}
        onMarkAllAsRead={handleMarkAllRead}
        onClear={handleClearNotifications}
        onSelectNotification={(notif) => {
          setIsNotificationsOpen(false);
          localEphemeralNotifsRef.current = localEphemeralNotifsRef.current.map((n) =>
            n.id === notif.id ? { ...n, read: true } : n
          );
          setNotifications((prev) =>
            prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
          );
          navigateFromNotification(notif, matches);
        }}
        onOpenSettings={() => setCurrentTab('profil')}
      />

      {/* Admin Login Modal (Secret PIN) */}
      <AdminLoginModal
        isOpen={isAdminLoginOpen}
        onClose={() => setIsAdminLoginOpen(false)}
        onSuccess={() => {
          setIsAdminLoginOpen(false);
          runWithLoader(() => setIsAdminOpen(true), 'Ouverture Admin...');
        }}
      />

      {/* Admin Modal */}
      <AdminModal
        isOpen={isAdminOpen}
        onClose={() => setIsAdminOpen(false)}
        matches={matches}
        registeredUsers={registeredUsers}
        liveFeed={liveFeed}
        supabaseStatus={supabaseStatus}
        onRetrySync={async () => {
          await syncFromRemote();
        }}
        isAutoSyncing={isAutoSyncing}
        onTriggerAutoSync={() => runAutoMatchSync(true)}
        onAddMatch={handleAddMatch}
        onUpdateMatchStatus={handleUpdateMatchStatus}
        onToggleMatchLive={handleToggleMatchLive}
        onUpdateMatchScore={handleUpdateMatchScore}
        onDeleteMatch={handleDeleteMatch}
        onDeleteRegisteredUser={handleDeleteRegisteredUser}
        onToggleVerifiedPlayer={handleToggleVerifiedPlayer}
      />

      {/* Live Matchs & TV Streaming Modal */}
      <LiveMatchCenterModal
        isOpen={isLiveCenterOpen}
        onClose={() => setIsLiveCenterOpen(false)}
        liveFeed={liveFeed}
        isRefreshing={isLiveFeedRefreshing}
        onRefresh={refreshLiveFeed}
        initialTab={liveCenterTab}
        initialSearchHint={liveCenterSearchHint}
      />

      {/* Players & Clubs Directory Modal */}
      <PlayersClubsDirectoryModal
        isOpen={isDirectoryOpen}
        matches={visibleMatches}
        allPlayerVotes={playerRatings}
        allClubVotes={clubRatings}
        allClubSubscriptions={clubSubscriptions}
        currentUserId={getCurrentUserRecordId()}
        onSelectPlayer={(p) => setActivePlayerTarget(p)}
        onSelectClub={(c) => setActiveClubTarget(c)}
        onClose={() => setIsDirectoryOpen(false)}
      />

      {/* Demo Locked Match Auth Prompt Modal */}
      <DemoAuthPromptModal
        isOpen={isDemoAuthModalOpen}
        onClose={() => setIsDemoAuthModalOpen(false)}
        onRequestAuth={handleRequestAuthFromDemo}
      />

      {/* Welcome Modal with WeScore Logo on Signup / Login */}
      <WelcomeModal
        isOpen={welcomeAuthType !== null}
        authType={welcomeAuthType}
        user={effectiveUser}
        onClose={() => setWelcomeAuthType(null)}
      />

      {/* First-Time WeScore Bot Interactive Feature Guide */}
      <RobotGuideModal
        isOpen={isRobotGuideOpen}
        onNavigateTab={(tab) => setCurrentTab(tab)}
        onClose={() => {
          setIsRobotGuideOpen(false);
          setHasSeenRobotGuide(true);
          sessionStore.saveRobotGuideSeen(true);
        }}
      />

      {/* Global Center Loader */}
      <GlobalLoader isLoading={isLoading} message={loadingMessage} />

      {/* Full-Page Match Detail with Pitch Rectangle, Minutes, Prediction & Public Comments */}
      <MatchDetailPage
        match={
          selectedMatch
            ? matches.find((m) => m.id === selectedMatch.id) || selectedMatch
            : null
        }
        liveFeed={liveFeed}
        user={effectiveUser}
        registeredUsers={registeredUsers}
        isFavorite={selectedMatch ? favoriteMatchIds.includes(selectedMatch.id) : false}
        comments={
          selectedMatch
            ? matchComments.filter((c) => c.matchId === selectedMatch.id)
            : []
        }
        matchLockedPredictions={
          selectedMatch
            ? lockedPredictions.filter((p) => p.matchId === selectedMatch.id)
            : []
        }
        allLockedPredictions={lockedPredictions}
        challenges={challenges}
        allPlayerVotes={playerRatings}
        currentUserId={getCurrentUserRecordId()}
        onQuickPlayerVote={handleSubmitPlayerVote}
        onOpenPlayerPage={(p) => setActivePlayerTarget(p)}
        onOpenClubPage={(c) => setActiveClubTarget(c)}
        onToggleFavorite={toggleFavorite}
        onAddComment={handleAddMatchComment}
        onLockPrediction={handleLockPrediction}
        onCreateChallenge={handleCreateChallenge}
        onOpenTribuneLive={(matchId) => {
          setPendingTribuneMatchId(matchId);
          setCurrentTab('chat');
        }}
        onOpenLiveStream={(matchLabel) => {
          setLiveCenterTab('streaming');
          setLiveCenterSearchHint(matchLabel);
          setIsLiveCenterOpen(true);
        }}
        onDemoLockedClick={() => setIsDemoAuthModalOpen(true)}
        onClose={() => setSelectedMatch(null)}
      />

      {/* FIFA-Style Real Fan Player Profile Modal */}
      <PlayerProfileModal
        player={activePlayerTarget}
        currentUser={effectiveUser}
        currentUserId={getCurrentUserRecordId()}
        registeredUsers={registeredUsers}
        allPlayerVotes={playerRatings}
        allPlayerReplies={playerReplies}
        liveFeed={liveFeed}
        nowMs={nowMs}
        onSubmitVote={handleSubmitPlayerVote}
        onSubmitVerifiedReply={handleSubmitVerifiedReply}
        onOpenClub={(clubName, league, sport) =>
          setActiveClubTarget({
            name: clubName,
            league,
            sport,
            matchId: activePlayerTarget?.match?.id,
          })
        }
        isFollowingPlayer={Boolean(
          activePlayerTarget &&
            (effectiveUser.favoritePlayers || []).some(
              (p) => p.trim().toLowerCase() === activePlayerTarget.name.trim().toLowerCase()
            )
        )}
        onToggleFollowPlayer={handleTogglePlayerSubscription}
        onDemoLockedClick={() => setIsDemoAuthModalOpen(true)}
        onClose={() => setActivePlayerTarget(null)}
      />

      {/* Club Profile Modal */}
      <ClubProfileModal
        club={activeClubTarget}
        currentUser={effectiveUser}
        currentUserId={getCurrentUserRecordId()}
        allClubVotes={clubRatings}
        allClubSubscriptions={clubSubscriptions}
        onSubmitClubVote={handleSubmitClubVote}
        onToggleClubSubscription={handleToggleClubSubscription}
        onDemoLockedClick={() => setIsDemoAuthModalOpen(true)}
        onClose={() => setActiveClubTarget(null)}
      />

      {/* Favorite Club Picker (Triggers Notification Permission Prompt right after selection) */}
      <FavoriteClubPickerModal
        isOpen={isFavoriteClubPickerOpen}
        currentFavoriteClub={effectiveUser.favoriteClub}
        availableClubs={extraKnownClubs}
        onSelectClub={handleSelectFavoriteClub}
        onClose={() => setIsFavoriteClubPickerOpen(false)}
      />

      {/* Push Notification Permission Prompt ("Autoriser WeScore à vous envoyer des notifications ?") */}
      <PushPermissionPromptModal
        isOpen={isPushPromptOpen}
        favoriteClub={effectiveUser.favoriteClub}
        onAccept={handleAcceptPushPrompt}
        onDecline={handleDeclinePushPrompt}
      />

      <WonCelebrationBanner visible={showWonBanner} />
    </div>
  );
}
