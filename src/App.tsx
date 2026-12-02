import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AnimatePresence } from 'motion/react';
import { ExternalLink, PauseCircle, Radio } from 'lucide-react';
import {
  Match,
  Coupon,
  AppNotification,
  UserProfile,
  VipPaymentRequest,
  RegisteredUserRecord,
  generateReferenceNumber,
  getMatchBetNumber,
  isExactScoreMatch,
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
  getBeSoccerLiveUrl,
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
import { VIPUnlockModal } from './components/VIPUnlockModal';
import { SharedCouponModal } from './components/SharedCouponModal';
import { LiveBeSoccerModal } from './components/LiveBeSoccerModal';
import { GlobalLoader } from './components/GlobalLoader';
import { FavoriteHeartButton } from './components/FavoriteHeartButton';
import { LeagueLogo } from './components/LeagueLogo';
import { TeamLogo } from './components/TeamLogo';
import { MatchCountdown, useSharedNowMs } from './components/MatchCountdown';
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
import { CouponsTab } from './pages/CouponsTab';
import { VIPTab } from './pages/VIPTab';
import { ProfileTab } from './pages/ProfileTab';
import { SwipeableTabs } from './components/SwipeableTabs';

const BOTTOM_TABS = ['accueil', 'scores', 'coupons', 'vip', 'profil'] as const;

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
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [vipRequests, setVipRequests] = useState<VipPaymentRequest[]>([]);
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUserRecord[]>([]);
  const [favoriteMatchIds, setFavoriteMatchIds] = useState<string[]>([]);
  const [sharedCoupon, setSharedCoupon] = useState<Coupon | null>(null);

  const [user, setUser] = useState<UserProfile>({
    name: '',
    whatsapp: '',
    avatar: '',
    isVip: false,
    vipStatus: 'none',
    plan: null,
  });

  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isVipModalOpen, setIsVipModalOpen] = useState(false);
  const [isDemoAuthModalOpen, setIsDemoAuthModalOpen] = useState(false);
  const [isBeSoccerModalOpen, setIsBeSoccerModalOpen] = useState(false);
  const [welcomeAuthType, setWelcomeAuthType] = useState<'signup' | 'login' | 'demo' | null>(null);
  const [hasSeenRobotGuide, setHasSeenRobotGuide] = useState(true);
  const [isRobotGuideOpen, setIsRobotGuideOpen] = useState(false);
  const [unlockedPlanName, setUnlockedPlanName] = useState('Semaine');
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
    if (lower.includes('vip approuvé')) return 'vip' as const;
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
      vipRequests: VipPaymentRequest[];
      users: RegisteredUserRecord[];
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
      setNotifications(snapshot.notifications);
      setVipRequests(snapshot.vipRequests);
      setRegisteredUsers(snapshot.users);

      const currentUser = userRef.current;
      if (
        currentUser &&
        !isDemoAccount(currentUser) &&
        (currentUser.whatsapp || currentUser.name)
      ) {
        const cleanPhone = currentUser.whatsapp.replace(/\s+/g, '');
        const cleanName = currentUser.name.trim().toLowerCase();

        const matchingUserRecord = snapshot.users.find(
          (u) =>
            (cleanPhone && u.whatsapp.replace(/\s+/g, '') === cleanPhone) ||
            (cleanName && u.name.trim().toLowerCase() === cleanName)
        );
        const matchingVipReq = snapshot.vipRequests.find(
          (r) =>
            (cleanPhone && r.userWhatsapp.replace(/\s+/g, '') === cleanPhone) ||
            (cleanName && r.userName.trim().toLowerCase() === cleanName)
        );

        let nextIsVip = currentUser.isVip;
        let nextVipStatus = currentUser.vipStatus;
        let nextPlan = currentUser.plan;

        if (matchingUserRecord?.isVip) {
          nextIsVip = true;
          nextVipStatus = 'approved';
          nextPlan = matchingUserRecord.plan ?? nextPlan;
        } else if (matchingVipReq) {
          if (matchingVipReq.status === 'approved') {
            nextIsVip = true;
            nextVipStatus = 'approved';
            nextPlan = matchingVipReq.plan;
          } else if (matchingVipReq.status === 'rejected') {
            nextIsVip = false;
            nextVipStatus = 'rejected';
          } else if (matchingVipReq.status === 'pending') {
            nextIsVip = false;
            nextVipStatus = 'pending';
            nextPlan = matchingVipReq.plan;
          }
        }

        if (
          nextIsVip !== currentUser.isVip ||
          nextVipStatus !== currentUser.vipStatus ||
          nextPlan !== currentUser.plan
        ) {
          const syncedProfile: UserProfile = {
            ...currentUser,
            isVip: nextIsVip,
            vipStatus: nextVipStatus,
            plan: nextPlan,
          };
          setUser(syncedProfile);
          sessionStore.saveUser(syncedProfile);
        }
      }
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
          showToast({
            title:
              diff.addedCount > 0 || diff.updatedCount > 0
                ? 'Synchronisation BeSoccer terminée'
                : 'Matchs déjà à jour',
            message:
              diff.addedCount > 0 || diff.updatedCount > 0
                ? `${diff.addedCount} publié(s) · ${diff.updatedCount} mis à jour`
                : 'Aucun nouveau match avant-match à ajouter pour le moment.',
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
    }, 2500);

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

  // Automatically open WinDay Bot tour on the user's first arrival in the app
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

  // Automatically promote Pre-Match -> EN DIRECT when countdown hits 00:00 and trigger live feed sync
  useEffect(() => {
    if (!isAuthenticated || matches.length === 0) return;

    const toPromote: Match[] = [];
    for (const m of matches) {
      if (m.status !== 'pending' || m.isLive || autoPromotedLiveIdsRef.current.has(m.id)) {
        continue;
      }
      const targetMs = parseMatchTargetMs(m.date, m.time);
      if (targetMs !== null && targetMs <= nowMs) {
        autoPromotedLiveIdsRef.current.add(m.id);
        toPromote.push({
          ...m,
          isLive: true,
          isPreMatch: false,
        });
      }
    }

    if (toPromote.length === 0) return;

    const promotedMap = new Map(toPromote.map((m) => [m.id, m]));
    setMatches((prev) => prev.map((m) => promotedMap.get(m.id) || m));
    setCoupons((prev) =>
      prev.map((coupon) => {
        if (!coupon.matches.some((cm) => promotedMap.has(cm.id))) return coupon;
        const nextCoupon: Coupon = {
          ...coupon,
          matches: coupon.matches.map((cm) => {
            const p = promotedMap.get(cm.id);
            return p ? { ...cm, ...p } : cm;
          }),
        };
        void remoteDb.saveCoupon(nextCoupon);
        return nextCoupon;
      })
    );

    toPromote.forEach((updated) => {
      void remoteDb.saveMatch(updated);
    });
    void refreshLiveFeed();
  }, [isAuthenticated, matches, nowMs, refreshLiveFeed]);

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
                        isVip: Boolean(profile.isVip),
                        plan: profile.plan ?? null,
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
                      : `Bienvenue sur WinDay, ${profile.name} !`,
                  type: authType === 'demo' ? 'info' : 'success',
                });
              }, 'Connexion à WinDay...');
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
        isVip: metadata?.isVip,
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
    runWithLoader(() => {
      setCoupons(prev => prev.filter(c => c.id !== couponId));
      void remoteDb.deleteCoupon(couponId);
      showToast({
        title: 'Coupon supprimé',
        type: 'info',
      });
    }, 'Suppression du coupon...');
  };

  const handleSubmitVipPaymentProof = (payload: {
    plan: 'Jour' | 'Semaine' | 'Mois';
    amount: string;
    provider: 'Orange Money' | 'Airtel Money';
    paymentPhone: string;
    screenshots: string[];
  }) => {
    if (isDemoAccount(user)) {
      return;
    }
    markMutated();
    runWithLoader(() => {
      const now = Date.now();
      const newRequest: VipPaymentRequest = {
        id: 'vip_' + now,
        userName: user.name || 'Utilisateur',
        userWhatsapp: user.whatsapp || payload.paymentPhone,
        paymentPhone: payload.paymentPhone,
        provider: payload.provider,
        plan: payload.plan,
        amount: payload.amount,
        screenshots: payload.screenshots,
        status: 'pending',
        submittedAt: new Date().toLocaleString('fr-FR'),
      };

      setVipRequests(prev => [newRequest, ...prev]);
      void remoteDb.saveVipRequest(newRequest);

      setUser(prev => {
        const updated: UserProfile = {
          ...prev,
          isVip: false,
          vipStatus: 'pending',
          plan: payload.plan,
        };
        sessionStore.saveUser(updated);
        return updated;
      });

      const newNotif: AppNotification = {
        id: 'notif_' + now,
        title: 'Preuve VIP en vérification',
        message: `Pass ${payload.plan} (${payload.amount}) via ${payload.provider}. En attente de validation Admin.`,
        time: "À l'instant",
        read: false,
      };
      seenNotificationIdsRef.current?.add(newNotif.id);
      setNotifications(prev => [newNotif, ...prev]);
      void remoteDb.saveNotification(newNotif);
      triggerToastForNotification(newNotif, matches);
    }, 'Envoi de la preuve...');
  };

  const handleApproveVipRequest = (reqId: string) => {
    const target = vipRequests.find(r => r.id === reqId);
    if (!target) return;

    markMutated();
    runWithLoader(() => {
      const updatedReq: VipPaymentRequest = {
        ...target,
        status: 'approved',
        reviewedAt: new Date().toLocaleString('fr-FR'),
      };
      setVipRequests(prev => prev.map(r => (r.id === reqId ? updatedReq : r)));
      void remoteDb.saveVipRequest(updatedReq);

      setUser(prev => {
        const cleanPrevPhone = prev.whatsapp.replace(/\s+/g, '');
        const cleanTargetPhone = target.userWhatsapp.replace(/\s+/g, '');
        const matchesCurrent =
          (cleanPrevPhone && cleanPrevPhone === cleanTargetPhone) ||
          prev.name.trim().toLowerCase() === target.userName.trim().toLowerCase();
        if (!matchesCurrent) return prev;
        const updatedUser: UserProfile = {
          ...prev,
          isVip: true,
          vipStatus: 'approved',
          plan: target.plan,
        };
        sessionStore.saveUser(updatedUser);
        return updatedUser;
      });

      setRegisteredUsers(prev =>
        prev.map(u => {
          const matchesPhone =
            u.whatsapp.replace(/\s+/g, '') === target.userWhatsapp.replace(/\s+/g, '');
          const matchesName = u.name.trim().toLowerCase() === target.userName.trim().toLowerCase();
          if (matchesPhone || matchesName) {
            const nextRec: RegisteredUserRecord = { ...u, isVip: true, plan: target.plan };
            void remoteDb.saveRegisteredUser(nextRec);
            return nextRec;
          }
          return u;
        })
      );

      const newNotif: AppNotification = {
        id: 'notif_' + Date.now(),
        title: 'Abonnement VIP Approuvé !',
        message: `Votre Pass ${target.plan} est activé. Votre badge VIP et l'accès à la chaîne privée sont débloqués.`,
        time: "À l'instant",
        read: false,
      };
      seenNotificationIdsRef.current?.add(newNotif.id);
      setNotifications(prev => [newNotif, ...prev]);
      void remoteDb.saveNotification(newNotif);
      triggerToastForNotification(newNotif, matches);

      setUnlockedPlanName(target.plan);
      setIsAdminOpen(false);
      setIsVipModalOpen(true);
    }, 'Approbation VIP...');
  };

  const handleRejectVipRequest = (reqId: string) => {
    const target = vipRequests.find(r => r.id === reqId);
    if (!target) return;

    markMutated();
    runWithLoader(() => {
      const updatedReq: VipPaymentRequest = {
        ...target,
        status: 'rejected',
        reviewedAt: new Date().toLocaleString('fr-FR'),
      };
      setVipRequests(prev => prev.map(r => (r.id === reqId ? updatedReq : r)));
      void remoteDb.saveVipRequest(updatedReq);

      setUser(prev => {
        const cleanPrevPhone = prev.whatsapp.replace(/\s+/g, '');
        const cleanTargetPhone = target.userWhatsapp.replace(/\s+/g, '');
        const matchesCurrent =
          (cleanPrevPhone && cleanPrevPhone === cleanTargetPhone) ||
          prev.name.trim().toLowerCase() === target.userName.trim().toLowerCase();
        if (!matchesCurrent) return prev;
        const updatedUser: UserProfile = {
          ...prev,
          isVip: false,
          vipStatus: 'rejected',
        };
        sessionStore.saveUser(updatedUser);
        return updatedUser;
      });

      const newNotif: AppNotification = {
        id: 'notif_' + Date.now(),
        title: 'Paiement VIP non validé',
        message: 'Votre preuve de paiement a été refusée. Veuillez soumettre une capture claire.',
        time: "À l'instant",
        read: false,
      };
      seenNotificationIdsRef.current?.add(newNotif.id);
      setNotifications(prev => [newNotif, ...prev]);
      void remoteDb.saveNotification(newNotif);
      triggerToastForNotification(newNotif, matches);
    }, 'Mise à jour...');
  };

  const handleDeleteVipRequest = (reqId: string) => {
    markMutated();
    setVipRequests(prev => prev.filter(r => r.id !== reqId));
    void remoteDb.deleteVipRequest(reqId);
    showToast({
      title: 'Demande VIP supprimée',
      type: 'info',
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
    ? { ...user, isDemo: true, isVip: false, vipStatus: 'none', plan: null }
    : user;
  const visibleMatches = matches;
  const visibleCoupons = coupons;

  const liveMatchCount = matches.filter(
    (m) => m.status === 'pending' && computeMatchTimingState(m, nowMs, liveFeed).isLiveNow
  ).length;
  const hasLiveMatch = liveMatchCount > 0;

  const showTopHeader = !['scores', 'coupons', 'vip'].includes(currentTab);

  return (
    <div className="h-[100dvh] w-full bg-[#0A0A0A] text-white font-sans relative selection:bg-[#FF2D00] selection:text-white overflow-hidden flex flex-col">
      {/* Top Header (hidden on Scores, Coupons, VIP) */}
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
            coupons={visibleCoupons}
            liveFeed={liveFeed}
            user={effectiveUser}
            favoriteMatchIds={favoriteMatchIds}
            onToggleFavorite={toggleFavorite}
            onSelectMatch={(match) => setSelectedMatch(match)}
            onGoToVip={() => setCurrentTab('vip')}
            onDemoLockedClick={() => setIsDemoAuthModalOpen(true)}
            onOpenBeSoccerLive={() => setIsBeSoccerModalOpen(true)}
          />
          <ScoresTab
            matches={visibleMatches}
            liveFeed={liveFeed}
            user={effectiveUser}
            favoriteMatchIds={favoriteMatchIds}
            onToggleFavorite={toggleFavorite}
            onGoToVip={() => setCurrentTab('vip')}
            onSelectMatch={(match) => setSelectedMatch(match)}
            onDemoLockedClick={() => setIsDemoAuthModalOpen(true)}
            onOpenBeSoccerLive={() => setIsBeSoccerModalOpen(true)}
          />
          <CouponsTab
            coupons={visibleCoupons}
            allMatches={visibleMatches}
            liveFeed={liveFeed}
            user={effectiveUser}
            onGoToVip={() => setCurrentTab('vip')}
            onDemoLockedClick={() => setIsDemoAuthModalOpen(true)}
          />
          <VIPTab
            user={effectiveUser}
            vipRequests={isDemo ? [] : vipRequests}
            isDemo={isDemo}
            onRequestAuth={handleRequestAuthFromDemo}
            onSubmitPaymentProof={handleSubmitVipPaymentProof}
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

      {/* Bottom Navigation */}
      <Navbar
        currentTab={currentTab}
        onTabChange={setCurrentTab}
      />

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
        vipRequests={vipRequests}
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
        onApproveVipRequest={handleApproveVipRequest}
        onRejectVipRequest={handleRejectVipRequest}
        onDeleteVipRequest={handleDeleteVipRequest}
        onDeleteRegisteredUser={handleDeleteRegisteredUser}
      />

      {/* VIP Unlock Celebration Modal */}
      <VIPUnlockModal
        isOpen={isVipModalOpen}
        onClose={() => setIsVipModalOpen(false)}
        planName={unlockedPlanName}
      />

      {/* Shared Coupon Modal (opened from shared coupon URL) */}
      <SharedCouponModal
        coupon={sharedCoupon}
        onClose={handleCloseSharedCoupon}
        onSaveToLocal={handleSaveSharedCoupon}
        alreadySaved={sharedCoupon ? coupons.some(c => c.id === sharedCoupon.id) : false}
        userIsVip={effectiveUser.isVip}
        authorName={effectiveUser.name}
        liveFeed={liveFeed}
      />

      {/* Live Matchs Modal connected to BeSoccer */}
      <LiveBeSoccerModal
        isOpen={isBeSoccerModalOpen}
        onClose={() => setIsBeSoccerModalOpen(false)}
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

      {/* Welcome Modal with WinDay Logo on Signup / Login */}
      <WelcomeModal
        isOpen={welcomeAuthType !== null}
        authType={welcomeAuthType}
        user={effectiveUser}
        onClose={() => setWelcomeAuthType(null)}
      />

      {/* First-Time WinDay Bot Interactive Feature Guide */}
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

      {/* Match Detail Modal if clicked */}
      {selectedMatch && (() => {
        const selectedTiming = computeMatchTimingState(selectedMatch, nowMs, liveFeed);
        const besoccerHref =
          selectedMatch.besoccerUrl ||
          selectedTiming.matchedFeed?.besoccerUrl ||
          getBeSoccerLiveUrl(selectedMatch.team1, selectedMatch.team2);

        return (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-[60] flex items-center justify-center p-4">
          <div className="bg-[#161616] border border-zinc-800 w-full max-w-sm rounded-3xl p-5 space-y-4 shadow-2xl relative">
            <div className="flex justify-between items-center border-b border-zinc-800 pb-3 gap-2">
              <div className="flex items-center space-x-1.5 min-w-0">
                <LeagueLogo
                  leagueName={selectedMatch.league}
                  sport={selectedMatch.sport}
                  size="w-6 h-6"
                />
                <span className="text-xs bg-zinc-900 text-[#FF7A00] font-bold px-2.5 py-1 rounded-lg truncate">
                  {selectedMatch.league}
                </span>
                <span className="text-[10px] bg-zinc-900 border border-zinc-700 text-zinc-300 font-bold px-2 py-1 rounded-lg tabular-nums flex-shrink-0">
                  Nº{getMatchBetNumber(selectedMatch)}
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <FavoriteHeartButton
                  isFavorite={favoriteMatchIds.includes(selectedMatch.id)}
                  onToggle={() => toggleFavorite(selectedMatch.id)}
                  size={16}
                  className="p-1.5 rounded-full bg-zinc-800 hover:bg-zinc-700 transition-colors"
                />
                <button
                  onClick={() => setSelectedMatch(null)}
                  className="text-zinc-400 hover:text-white p-1 rounded-full bg-zinc-800"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="text-center space-y-2 py-2">
              <div className="flex items-center justify-center flex-wrap gap-2">
                <p className="text-xs text-[#A0A0A0] tabular-nums">
                  <MatchCountdown match={selectedMatch} liveFeed={liveFeed} />
                </p>
                {(selectedMatch.status === 'won' || selectedMatch.status === 'lost') && (
                  <span className="text-[10px] bg-zinc-800 border border-zinc-600 text-white font-bold px-2 py-0.5 rounded-full uppercase">
                    Fin
                  </span>
                )}
                {selectedTiming.isHalfTime && selectedMatch.status === 'pending' && (
                  <span className="text-[10px] bg-amber-500/20 border border-amber-500/50 text-amber-300 font-black px-2 py-0.5 rounded-md inline-flex items-center space-x-1">
                    <PauseCircle size={11} />
                    <span>Half-time</span>
                  </span>
                )}
                {selectedTiming.isLiveNow && !selectedTiming.isHalfTime && selectedMatch.status === 'pending' && (
                  <span className="text-[10px] bg-[#FF2D00]/20 text-[#FF2D00] font-bold px-2 py-0.5 rounded-full inline-flex items-center space-x-1">
                    <Radio size={10} className="animate-pulse" />
                    <span>EN DIRECT</span>
                  </span>
                )}
                {!selectedTiming.isLiveNow && selectedMatch.status === 'pending' && (
                  <span className="text-[10px] bg-zinc-800 text-zinc-300 font-semibold px-2 py-0.5 rounded-full">
                    Avant-match
                  </span>
                )}
              </div>
              <div className="flex items-center justify-center space-x-3 pt-1">
                <div className="flex items-center space-x-1.5 min-w-0">
                  <TeamLogo teamName={selectedMatch.team1} size="w-7 h-7" />
                  <span className="text-sm font-bold text-white truncate">{selectedMatch.team1}</span>
                </div>
                <span className="text-xs font-black text-zinc-500">VS</span>
                <div className="flex items-center space-x-1.5 min-w-0">
                  <span className="text-sm font-bold text-white truncate">{selectedMatch.team2}</span>
                  <TeamLogo teamName={selectedMatch.team2} size="w-7 h-7" />
                </div>
              </div>
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-center space-y-1.5">
              <p className="text-xs text-[#A0A0A0] uppercase tracking-wider">
                {selectedMatch.prediction
                  ? 'Pronostic Recommandé'
                  : isExactScoreMatch(selectedMatch)
                  ? 'Score Exact'
                  : 'Score / Pronostic'}
              </p>
              <div className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-[#FF2D00] to-[#FF7A00]">
                {selectedMatch.prediction || selectedMatch.score}
              </div>
              {selectedTiming.liveScore && selectedTiming.isLiveNow && selectedMatch.status === 'pending' && (
                <p className="text-xs text-[#00C853] font-black tabular-nums">
                  Score en direct : {selectedTiming.liveScore}
                </p>
              )}
              {selectedMatch.prediction && selectedMatch.score && selectedMatch.score !== selectedMatch.prediction && selectedMatch.score !== 'À venir' && (
                <p className="text-xs text-zinc-400">
                  {selectedMatch.isPreMatch && selectedMatch.status === 'pending' ? 'Score exact' : 'Score'} :{' '}
                  <span className="text-white font-bold">{selectedMatch.score}</span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="bg-zinc-900 p-3 rounded-xl border border-zinc-800 text-center">
                <span className="text-[#A0A0A0] block">Cote</span>
                <span className="text-white font-bold text-sm tabular-nums">{selectedMatch.odds}</span>
              </div>
              <div className="bg-zinc-900 p-3 rounded-xl border border-zinc-800 text-center">
                <span className="text-[#A0A0A0] block">Points</span>
                <span className="text-[#FF7A00] font-bold text-sm tabular-nums">
                  {selectedMatch.points ?? 0} pts
                </span>
              </div>
              <div className="bg-zinc-900 p-3 rounded-xl border border-zinc-800 text-center">
                <span className="text-[#A0A0A0] block">Confiance</span>
                <span className="text-[#00C853] font-bold text-sm tabular-nums">{selectedMatch.confidence}%</span>
              </div>
            </div>

            {selectedMatch.analysisNote && (
              <div className="bg-zinc-900/90 border border-[#FF7A00]/30 rounded-2xl p-3 text-left space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#FF7A00]">
                  Analyse d’avant-match · BeSoccer
                </p>
                <p className="text-[11px] text-zinc-200 leading-relaxed">
                  {selectedMatch.analysisNote}
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <a
                href={besoccerHref}
                target="_blank"
                rel="noopener noreferrer"
                className="py-3 bg-zinc-900 border border-[#FF7A00]/50 hover:border-[#FF7A00] text-[#FF7A00] text-xs font-bold rounded-xl flex items-center justify-center space-x-1.5 transition-colors"
              >
                <span>BeSoccer</span>
                <ExternalLink size={13} />
              </a>
              <button
                onClick={() => setSelectedMatch(null)}
                className="py-3 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold rounded-xl shadow-lg"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
        );
      })()}
      <WonCelebrationBanner visible={showWonBanner} />
    </div>
  );
}
