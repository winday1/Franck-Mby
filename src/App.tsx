import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  Match,
  Coupon,
  MatchComment,
  AppNotification,
  ChatMessage,
  UserProfile,
  RegisteredUserRecord,
  generateReferenceNumber,
} from './types';
import {
  remoteDb,
  sessionStore,
  SupabaseSyncStatus,
  RemoteMutationResult,
} from './db/remoteDb';
import { parseSharedCouponFromUrl, clearCouponUrlParams } from './utils/couponLink';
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
  fetchAndComputeAutoMatchUpdates,
  loadLocalDeletedAutoIds,
  saveLocalDeletedAutoIds,
} from './utils/autoMatchPublisher';
import { SplashScreen } from './components/SplashScreen';
import { AuthScreen } from './components/AuthScreen';
import { Header } from './components/Header';
import { Navbar } from './components/Navbar';
import { NotificationsModal } from './components/NotificationsModal';
import { AdminModal, DraftCouponMatch, CouponPublishMetadata } from './components/AdminModal';
import { AdminLoginModal } from './components/AdminLoginModal';
import { SharedCouponModal } from './components/SharedCouponModal';
import { LiveMatchCenterModal } from './components/LiveMatchCenterModal';
import { GlobalLoader } from './components/GlobalLoader';
import { MatchDetailPage } from './components/MatchDetailPage';
import { useSharedNowMs } from './components/MatchCountdown';
import { DemoAuthPromptModal } from './components/DemoAuthPromptModal';
import { WelcomeModal } from './components/WelcomeModal';
import { RobotGuideModal } from './components/RobotGuideModal';
import {
  triggerConfetti,
  triggerHapticFeedback,
  WonCelebrationBanner,
} from './components/Confetti';
import { useToast } from './components/ToastProvider';
import { HomeTab } from './pages/HomeTab';
import { ScoresTab } from './pages/ScoresTab';
import { ChatTab } from './pages/ChatTab';
import { ProfileTab } from './pages/ProfileTab';
import { SwipeableTabs } from './components/SwipeableTabs';

const BOTTOM_TABS = ['accueil', 'scores', 'chat', 'profil'] as const;

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'signup'>('signup');
  const [currentTab, setCurrentTab] = useState('accueil');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('Chargement en cours...');

  // Starts empty as requested: "L'application doit démarrer vide. Toutes les données viennent de Firebase et de la page Admin"
  const [matches, setMatches] = useState<Match[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [matchComments, setMatchComments] = useState<MatchComment[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUserRecord[]>([]);
  const [favoriteMatchIds, setFavoriteMatchIds] = useState<string[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [favoriteCountSinceReward, setFavoriteCountSinceReward] = useState(0);
  const [sharedCoupon, setSharedCoupon] = useState<Coupon | null>(null);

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
  const nowMs = useSharedNowMs(isAuthenticated);
  const autoPromotedLiveIdsRef = useRef<Set<string>>(new Set());

  const lastMutationAtRef = useRef(0);
  const seenNotificationIdsRef = useRef<Set<string> | null>(null);
  const previousMatchStatusesRef = useRef<Map<string, Match['status']> | null>(null);
  const celebratedMatchIdsRef = useRef<Set<string>>(new Set());
  const [showWonBanner, setShowWonBanner] = useState(false);
  const wonBannerTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { showToast } = useToast();
  const userRef = useRef(user);
  const matchesRef = useRef<Match[]>(matches);
  const couponsRef = useRef<Coupon[]>(coupons);
  const deletedAutoIdsRef = useRef<string[]>(loadLocalDeletedAutoIds());
  const hasHydratedRemoteRef = useRef(false);
  const autoSyncInFlightRef = useRef(false);
  const lastAutoSyncAtRef = useRef(0);
  const [isAutoSyncing, setIsAutoSyncing] = useState(false);

  useEffect(() => {
    userRef.current = user;
  }, [user]);
  useEffect(() => {
    matchesRef.current = matches;
  }, [matches]);
  useEffect(() => {
    couponsRef.current = coupons;
  }, [coupons]);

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

  const getToastTypeForNotification = (notif: AppNotification) => {
    const lower = notif.title.toLowerCase();
    if (lower.includes('non validé') || lower.includes('refus')) return 'error' as const;
    if (lower.includes('vérification')) return 'info' as const;
    return 'notification' as const;
  };

  const triggerToastForNotification = useCallback(
    (notif: AppNotification, allMatches: Match[]) => {
      showToast({
        title: notif.title,
        message: notif.message,
        type: getToastTypeForNotification(notif),
        duration: 5000,
        onClick: () => {
          if (notif.matchId) {
            const found = allMatches.find((m) => m.id === notif.matchId);
            if (found) {
              setSelectedMatch(found);
              return;
            }
          }
          setIsNotificationsOpen(true);
        },
      });
    },
    [showToast]
  );

  const applyRemoteSnapshot = useCallback(
    (snapshot: {
      matches: Match[];
      coupons: Coupon[];
      notifications: AppNotification[];
      users: RegisteredUserRecord[];
      comments?: MatchComment[];
      chats?: ChatMessage[];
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
        // Show newest first (up to 3)
        newlyArrived.slice(0, 3).forEach((n) => {
          triggerToastForNotification(n, snapshot.matches);
        });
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
      setCoupons(snapshot.coupons);
      setMatchComments(snapshot.comments || []);
      setChatMessages(snapshot.chats || []);
      setNotifications(snapshot.notifications);
      setRegisteredUsers(snapshot.users);
    },
    [triggerToastForNotification, launchWonCelebration]
  );

  const syncFromRemote = useCallback(async () => {
    const fetchStartedAt = Date.now();
    const result = await remoteDb.fetchAll();
    setSupabaseStatus(result.supabaseStatus);

    if (lastMutationAtRef.current > fetchStartedAt) {
      return result;
    }

    if (result.ok) {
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
          couponsRef.current,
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

        if (diff.couponsToUpsert.length > 0) {
          markMutated();
          const couponUpsertMap = new Map(diff.couponsToUpsert.map((c) => [c.id, c]));
          setCoupons((prev) => {
            const updatedExisting = prev.map((c) => couponUpsertMap.get(c.id) || c);
            const existingIds = new Set(prev.map((c) => c.id));
            const brandNewCoupons = diff.couponsToUpsert.filter((c) => !existingIds.has(c.id));
            const manualCoupons = updatedExisting.filter((c) => !c.isAuto && !c.id.startsWith('auto_'));
            const autoCoupons = [
              ...brandNewCoupons,
              ...updatedExisting.filter((c) => c.isAuto || c.id.startsWith('auto_')),
            ];
            return [...manualCoupons, ...autoCoupons];
          });

          await remoteDb.saveCouponsBatch(diff.couponsToUpsert);
        }

        if (manualTrigger) {
          const totalUpdates = diff.addedCount + diff.updatedCount + diff.addedCouponsCount;
          showToast({
            title:
              totalUpdates > 0
                ? 'Synchronisation WeScore terminée'
                : 'Matchs & coupons à jour',
            message:
              totalUpdates > 0
                ? `${diff.addedCount} match(s) · ${diff.addedCouponsCount} coupon(s) · ${diff.updatedCount} mis à jour`
                : 'Aucun nouveau match ou coupon à publier pour le moment.',
            type: diff.addedCount + diff.addedCouponsCount > 0 ? 'success' : 'info',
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

      if (session.isAuthenticated && session.user) {
        userRef.current = session.user;
        setUser(session.user);
        setIsAuthenticated(true);
      }

      const fetchStartedAt = Date.now();
      const remote = await remoteDb.fetchAll();
      if (!mounted) return;
      setSupabaseStatus(remote.supabaseStatus);

      if (remote.ok && lastMutationAtRef.current <= fetchStartedAt) {
        applyRemoteSnapshot(remote.snapshot);
        matchesRef.current = remote.snapshot.matches;
        const urlCoupon = parseSharedCouponFromUrl(remote.snapshot.coupons);
        if (urlCoupon) {
          setSharedCoupon(urlCoupon);
        }
      }

      hasHydratedRemoteRef.current = true;
      if (mounted) {
        void runAutoMatchSync(false);
      }
    };

    void loadData();

    const unsubscribeRealtime = remoteDb.subscribeRealtime(() => {
      if (mounted) {
        void syncFromRemote();
      }
    });

    const pollInterval = setInterval(() => {
      if (mounted) {
        void syncFromRemote();
      }
    }, 1500);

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
      clearInterval(pollInterval);
      clearInterval(autoPublishInterval);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [applyRemoteSnapshot, syncFromRemote, runAutoMatchSync]);

  // Automatically open WeScore Bot tour on the user's first arrival in the app
  useEffect(() => {
    if (
      !showSplash &&
      isAuthenticated &&
      !hasSeenRobotGuide &&
      welcomeAuthType === null &&
      !isLoading
    ) {
      setIsRobotGuideOpen(true);
    }
  }, [showSplash, isAuthenticated, hasSeenRobotGuide, welcomeAuthType, isLoading]);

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
    setCoupons((prev) =>
      prev.map((coupon) => {
        if (!coupon.matches.some((cm) => updatedMap.has(cm.id))) return coupon;
        const nextCoupon: Coupon = {
          ...coupon,
          matches: coupon.matches.map((cm) => {
            const p = updatedMap.get(cm.id);
            return p ? { ...cm, ...p } : cm;
          }),
        };
        void remoteDb.saveCoupon(nextCoupon);
        return nextCoupon;
      })
    );

    void remoteDb.saveMatchesBatch(toUpdate);
    if (promotedAny) {
      void refreshLiveFeed();
    }
  }, [isAuthenticated, matches, nowMs, liveFeed, refreshLiveFeed]);

  const handleSendMessage = (msg: ChatMessage) => {
    markMutated();
    setChatMessages((prev) => [msg, ...prev]);
    void remoteDb.saveChatMessage(msg);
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

  const handleSaveSharedCoupon = (coupon: Coupon) => {
    markMutated();
    setCoupons(prev => {
      if (prev.some(c => c.id === coupon.id)) return prev;
      return [coupon, ...prev];
    });
    void remoteDb.saveCoupon(coupon);
    setSharedCoupon(null);
    clearCouponUrlParams();
    showToast({
      title: 'Coupon sauvegardé !',
      message: `${coupon.title} (${coupon.matches.length} match${coupon.matches.length > 1 ? 's' : ''})`,
      type: 'success',
    });
    if (isAuthenticated) {
      setCurrentTab('coupons');
    }
  };

  const handleCloseSharedCoupon = () => {
    setSharedCoupon(null);
    clearCouponUrlParams();
  };

  const unreadCount = notifications.filter(n => !n.read).length;

  const runWithLoader = (action: () => void, message = 'Chargement en cours...') => {
    setLoadingMessage(message);
    setIsLoading(true);
    setTimeout(() => {
      action();
      setIsLoading(false);
    }, 700);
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
            registeredUsers={registeredUsers}
            onLogin={(profile, authType) => {
              if (isRestrictedAccountName(profile.name)) return;
              markMutated();
              runWithLoader(() => {
                setUser(profile);
                setIsAuthenticated(true);
                setCurrentTab('accueil');
                setWelcomeAuthType(authType);
                sessionStore.saveAuth(true, profile);

                const cleanPhone = profile.whatsapp.replace(/\s+/g, '');
                const cleanName = profile.name.trim().toLowerCase();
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
        {!showSplash && (
          <SharedCouponModal
            coupon={sharedCoupon}
            onClose={handleCloseSharedCoupon}
            onSaveToLocal={handleSaveSharedCoupon}
            alreadySaved={sharedCoupon ? coupons.some(c => c.id === sharedCoupon.id) : false}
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

  const handleAddCoupon = async (
    title: string,
    draftMatches: DraftCouponMatch[],
    metadata?: CouponPublishMetadata
  ): Promise<RemoteMutationResult> => {
    markMutated();
    setLoadingMessage('Publication du coupon sur Supabase...');
    setIsLoading(true);
    try {
      const now = Date.now();
      const resolvedMatches: Match[] = [];
      const brandNewMatches: Match[] = [];

      draftMatches.forEach((draft, idx) => {
        const { existingId, ...matchFields } = draft;
        if (existingId) {
          const existing = matches.find(m => m.id === existingId);
          if (existing) {
            resolvedMatches.push({
              ...existing,
              points: matchFields.points ?? existing.points,
            });
            return;
          }
        }
        const created: Match = {
          ...matchFields,
          id: `m_${now}_${idx}`,
          betNumber: matchFields.betNumber || generateReferenceNumber(),
          status: 'pending',
          isCarousel: false,
        };
        resolvedMatches.push(created);
        brandNewMatches.push(created);
      });

      const totalPoints =
        metadata?.totalPointsOverride !== undefined
          ? metadata.totalPointsOverride
          : resolvedMatches.reduce((sum, m) => sum + (Number(m.points) || 0), 0);
      const totalOdds =
        metadata?.totalOddsOverride ||
        (resolvedMatches.length > 0
          ? resolvedMatches
              .reduce((prod, m) => prod * (parseFloat(m.odds.replace(',', '.')) || 1), 1)
              .toFixed(2)
          : '1.00');

      const newCoupon: Coupon = {
        id: 'c_' + now,
        couponNumber: generateReferenceNumber(),
        title,
        bookingCode: metadata?.bookingCode,
        bookmaker: metadata?.bookmaker,
        description: metadata?.description,
        date: metadata?.date,
        matches: resolvedMatches,
        totalOdds,
        totalPoints,
        createdAt: new Date().toLocaleTimeString(),
      };

      const matchResults = await Promise.all(
        brandNewMatches.map((m) => remoteDb.saveMatch(m))
      );
      const failedMatch = matchResults.find((r) => !r.ok);
      if (failedMatch) {
        showToast({
          title: 'Erreur de publication',
          message: failedMatch.error || 'Impossible d’enregistrer le match.',
          type: 'error',
        });
        return failedMatch;
      }

      const couponRes = await remoteDb.saveCoupon(newCoupon);
      if (!couponRes.ok) {
        showToast({
          title: 'Erreur de publication',
          message: couponRes.error || 'Impossible d’enregistrer le coupon.',
          type: 'error',
        });
        return couponRes;
      }

      const isCodeCoupon = resolvedMatches.length === 0 && Boolean(newCoupon.bookingCode);
      const newNotif: AppNotification = {
        id: 'notif_' + now,
        title: isCodeCoupon ? 'Nouveau Code de Pari Publié !' : 'Nouveau Pari Combiné Publié !',
        message: isCodeCoupon
          ? `${newCoupon.title} (${newCoupon.bookmaker || 'Code'} : ${newCoupon.bookingCode})`
          : `${newCoupon.title} (${resolvedMatches.length} matchs · ${totalPoints} pts · Cote ${totalOdds})`,
        time: "À l'instant",
        read: false,
      };
      seenNotificationIdsRef.current?.add(newNotif.id);
      await remoteDb.saveNotification(newNotif);

      if (brandNewMatches.length > 0) {
        setMatches(prev => [...brandNewMatches, ...prev]);
      }
      setCoupons(prev => [newCoupon, ...prev]);
      setNotifications(prev => [newNotif, ...prev]);
      triggerToastForNotification(newNotif, matches);
      return { ok: true };
    } finally {
      setIsLoading(false);
    }
  };

  const syncMatchUpdateInCoupons = (updatedMatch: Match) => {
    setCoupons(prev =>
      prev.map(coupon => {
        if (!coupon.matches.some(m => m.id === updatedMatch.id)) return coupon;
        const nextCoupon: Coupon = {
          ...coupon,
          matches: coupon.matches.map(m => (m.id === updatedMatch.id ? { ...m, ...updatedMatch } : m)),
        };
        void remoteDb.saveCoupon(nextCoupon);
        return nextCoupon;
      })
    );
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
            syncMatchUpdateInCoupons(updated);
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
          syncMatchUpdateInCoupons(updated);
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
    setMatches(prev =>
      prev.map(m => {
        if (m.id === matchId) {
          const updated: Match = {
            ...m,
            score: newScore,
            adminEdited: true,
          };
          void remoteDb.saveMatch(updated);
          syncMatchUpdateInCoupons(updated);
          return updated;
        }
        return m;
      })
    );
    showToast({
      title: `Score mis à jour : ${newScore}`,
      message: targetMatch ? `${targetMatch.team1} vs ${targetMatch.team2}` : undefined,
      type: 'success',
    });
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

  const handleDeleteCoupon = (couponId: string) => {
    markMutated();
    const targetCoupon = coupons.find((c) => c.id === couponId);
    if (couponId.startsWith('auto_') || targetCoupon?.isAuto) {
      const nextDeleted = Array.from(new Set([...deletedAutoIdsRef.current, couponId]));
      deletedAutoIdsRef.current = nextDeleted;
      saveLocalDeletedAutoIds(nextDeleted);
      void remoteDb.saveDeletedAutoIds(nextDeleted);
    }
    runWithLoader(() => {
      setCoupons(prev => prev.filter(c => c.id !== couponId));
      void remoteDb.deleteCoupon(couponId);
      showToast({
        title: 'Coupon supprimé',
        type: 'info',
      });
    }, 'Suppression du coupon...');
  };

  const handleAddMatchComment = async (matchId: string, text: string): Promise<boolean> => {
    if (isDemoAccount(user)) return false;
    const cleanText = text.trim().slice(0, 400);
    if (!cleanText) return false;

    const now = Date.now();
    const newComment: MatchComment = {
      id: `cmt_${now}_${Math.random().toString(36).slice(2, 7)}`,
      matchId,
      authorName: user.name?.trim() || 'Membre WeScore',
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

    showToast({
      title: 'Commentaire publié !',
      message: 'Votre avis est désormais visible par tout le monde.',
      type: 'success',
      duration: 2400,
    });
    return true;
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
  const visibleCoupons = coupons;

  const liveMatchCount = matches.filter(
    (m) => m.status === 'pending' && computeMatchTimingState(m, nowMs, liveFeed).isLiveNow
  ).length;
  const hasLiveMatch = liveMatchCount > 0;

  const showTopHeader = !['scores', 'coupons'].includes(currentTab);

  return (
    <div className="h-[100dvh] w-full bg-[#0A0A0A] text-white font-sans relative selection:bg-[#0EA5E9] selection:text-white overflow-hidden flex flex-col">
      {/* Top Header (hidden on Scores, Coupons) */}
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
          selfScrollingIndices={[0, 1, 2]}
        >
          <HomeTab
            matches={visibleMatches}
            coupons={visibleCoupons}
            liveFeed={liveFeed}
            user={effectiveUser}
            favoriteMatchIds={favoriteMatchIds}
            onToggleFavorite={toggleFavorite}
            onSelectMatch={(match) => setSelectedMatch(match)}
            onDemoLockedClick={() => setIsDemoAuthModalOpen(true)}
            onOpenLiveCenter={() => setIsLiveCenterOpen(true)}
          />
          <ScoresTab
            matches={visibleMatches}
            liveFeed={liveFeed}
            user={effectiveUser}
            favoriteMatchIds={favoriteMatchIds}
            onToggleFavorite={toggleFavorite}
            onSelectMatch={(match) => setSelectedMatch(match)}
            onDemoLockedClick={() => setIsDemoAuthModalOpen(true)}
            onOpenLiveCenter={() => setIsLiveCenterOpen(true)}
          />
          <ChatTab
            currentUser={effectiveUser}
            registeredUsers={registeredUsers}
            messages={chatMessages}
            onSendMessage={handleSendMessage}
          />
          <ProfileTab
            user={effectiveUser}
            matches={visibleMatches}
            onUpdateUser={(updated) => {
              if (updated.name && isRestrictedAccountName(updated.name)) return;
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
        onMarkAllAsRead={handleMarkAllRead}
        onClear={handleClearNotifications}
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
        coupons={coupons}
        registeredUsers={registeredUsers}
        liveFeed={liveFeed}
        supabaseStatus={supabaseStatus}
        onRetrySync={async () => {
          await syncFromRemote();
        }}
        isAutoSyncing={isAutoSyncing}
        onTriggerAutoSync={() => runAutoMatchSync(true)}
        onAddMatch={handleAddMatch}
        onAddCoupon={handleAddCoupon}
        onUpdateMatchStatus={handleUpdateMatchStatus}
        onToggleMatchLive={handleToggleMatchLive}
        onUpdateMatchScore={handleUpdateMatchScore}
        onDeleteMatch={handleDeleteMatch}
        onDeleteCoupon={handleDeleteCoupon}
        onDeleteRegisteredUser={handleDeleteRegisteredUser}
      />

      {/* Shared Coupon Modal (opened from shared coupon URL) */}
      <SharedCouponModal
        coupon={sharedCoupon}
        onClose={handleCloseSharedCoupon}
        onSaveToLocal={handleSaveSharedCoupon}
        alreadySaved={sharedCoupon ? coupons.some(c => c.id === sharedCoupon.id) : false}
        authorName={effectiveUser.name}
        liveFeed={liveFeed}
      />

      {/* Live Matchs Modal */}
      <LiveMatchCenterModal
        isOpen={isLiveCenterOpen}
        onClose={() => setIsLiveCenterOpen(false)}
        liveFeed={liveFeed}
        isRefreshing={isLiveFeedRefreshing}
        onRefresh={refreshLiveFeed}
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
        isFavorite={selectedMatch ? favoriteMatchIds.includes(selectedMatch.id) : false}
        comments={
          selectedMatch
            ? matchComments.filter((c) => c.matchId === selectedMatch.id)
            : []
        }
        onToggleFavorite={toggleFavorite}
        onAddComment={handleAddMatchComment}
        onDemoLockedClick={() => setIsDemoAuthModalOpen(true)}
        onClose={() => setSelectedMatch(null)}
      />
      <WonCelebrationBanner visible={showWonBanner} />
    </div>
  );
}
