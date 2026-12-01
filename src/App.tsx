import React, { useState, useEffect } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  Match,
  Coupon,
  AppNotification,
  UserProfile,
  VipPaymentRequest,
  RegisteredUserRecord,
} from './types';
import { localDb } from './db/localDb';
import { remoteDb } from './db/remoteDb';
import { parseSharedCouponFromUrl, clearCouponUrlParams } from './utils/couponLink';
import { isDemoAccount } from './utils/demo';
import { isRestrictedAccountName } from './utils/restrictedNames';
import { SplashScreen } from './components/SplashScreen';
import { AuthScreen } from './components/AuthScreen';
import { Header } from './components/Header';
import { Navbar } from './components/Navbar';
import { NotificationsModal } from './components/NotificationsModal';
import { AdminModal, DraftCouponMatch } from './components/AdminModal';
import { AdminLoginModal } from './components/AdminLoginModal';
import { VIPUnlockModal } from './components/VIPUnlockModal';
import { SharedCouponModal } from './components/SharedCouponModal';
import { GlobalLoader } from './components/GlobalLoader';
import { FavoriteHeartButton } from './components/FavoriteHeartButton';
import { DemoAuthPromptModal } from './components/DemoAuthPromptModal';
import { WelcomeModal } from './components/WelcomeModal';
import { RobotGuideModal } from './components/RobotGuideModal';
import { triggerConfetti } from './components/Confetti';
import { HomeTab } from './pages/HomeTab';
import { ScoresTab } from './pages/ScoresTab';
import { CouponsTab } from './pages/CouponsTab';
import { VIPTab } from './pages/VIPTab';
import { ProfileTab } from './pages/ProfileTab';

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
  const [welcomeAuthType, setWelcomeAuthType] = useState<'signup' | 'login' | 'demo' | null>(null);
  const [hasSeenRobotGuide, setHasSeenRobotGuide] = useState(true);
  const [isRobotGuideOpen, setIsRobotGuideOpen] = useState(false);
  const [unlockedPlanName, setUnlockedPlanName] = useState('Semaine');
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);

  // Hydrate full state from Supabase remoteDb and local fallback, and poll for real-time cross-device sync
  useEffect(() => {
    let mounted = true;

    const loadData = async () => {
      // First load local snapshot for instant boot
      const snapshot = await localDb.loadSnapshot();
      if (!mounted) return;
      if (snapshot.matches.length > 0) setMatches(snapshot.matches);
      if (snapshot.coupons.length > 0) setCoupons(snapshot.coupons);
      if (snapshot.notifications.length > 0) setNotifications(snapshot.notifications);
      if (snapshot.vipRequests.length > 0) setVipRequests(snapshot.vipRequests);
      if (snapshot.users.length > 0) setRegisteredUsers(snapshot.users);
      setFavoriteMatchIds(snapshot.favoriteMatchIds);
      setHasSeenRobotGuide(snapshot.hasSeenRobotGuide);

      if (snapshot.isAuthenticated && snapshot.user) {
        setUser(snapshot.user);
        setIsAuthenticated(true);
      }

      // Then fetch from Supabase remoteDb for universal real-time sync across all phones
      const remote = await remoteDb.fetchAll();
      if (!mounted) return;
      if (remote.matches.length > 0 || remote.coupons.length > 0) {
        setMatches(remote.matches.reverse());
        setCoupons(remote.coupons.reverse());
        if (remote.notifications.length > 0) setNotifications(remote.notifications.reverse());
        if (remote.vipRequests.length > 0) setVipRequests(remote.vipRequests.reverse());
        if (remote.users.length > 0) setRegisteredUsers(remote.users.reverse());

        // Cache locally as well
        remote.matches.forEach(m => void localDb.saveMatch(m));
        remote.coupons.forEach(c => void localDb.saveCoupon(c));
      }

      const urlCoupon = parseSharedCouponFromUrl(remote.coupons.length > 0 ? remote.coupons : snapshot.coupons);
      if (urlCoupon) {
        setSharedCoupon(urlCoupon);
      }
    };

    void loadData();

    // Poll Supabase every 5 seconds so any match/score/coupon posted from any admin phone immediately appears everywhere
    const pollInterval = setInterval(async () => {
      if (!mounted) return;
      const remote = await remoteDb.fetchAll();
      if (!mounted) return;
      if (remote.matches.length > 0) {
        setMatches(remote.matches.slice().reverse());
      }
      if (remote.coupons.length > 0) {
        setCoupons(remote.coupons.slice().reverse());
      }
      if (remote.notifications.length > 0) {
        setNotifications(remote.notifications.slice().reverse());
      }
      if (remote.vipRequests.length > 0) {
        setVipRequests(remote.vipRequests.slice().reverse());
      }
      if (remote.users.length > 0) {
        setRegisteredUsers(remote.users.slice().reverse());
      }
    }, 5000);

    return () => {
      mounted = false;
      clearInterval(pollInterval);
    };
  }, []);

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

  const toggleFavorite = (matchId: string) => {
    setFavoriteMatchIds(prev => {
      const next = prev.includes(matchId)
        ? prev.filter(id => id !== matchId)
        : [matchId, ...prev];
      void localDb.saveFavorites(next);
      return next;
    });
  };

  const handleSaveSharedCoupon = (coupon: Coupon) => {
    setCoupons(prev => {
      if (prev.some(c => c.id === coupon.id)) return prev;
      return [coupon, ...prev];
    });
    void localDb.saveCoupon(coupon);
    setSharedCoupon(null);
    clearCouponUrlParams();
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
              runWithLoader(() => {
                setUser(profile);
                setIsAuthenticated(true);
                setCurrentTab('accueil');
                setWelcomeAuthType(authType);
                void localDb.saveUser(profile);
                void localDb.saveAuth(true);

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
                  void localDb.saveRegisteredUser(updatedRecord);
                  return [updatedRecord, ...prev.filter((u) => u.id !== recordId)];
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
      </>
    );
  }

  const handleAddMatch = (matchData: Omit<Match, 'id' | 'status'>) => {
    runWithLoader(() => {
      const newMatchId = 'm_' + Date.now();
      const newMatch: Match = {
        ...matchData,
        id: newMatchId,
        status: 'pending',
      };

      setMatches(prev => [newMatch, ...prev]);
      void localDb.saveMatch(newMatch);
      void remoteDb.saveMatch(newMatch);

      const statusLabel = newMatch.isLive ? ' [EN DIRECT]' : newMatch.isPreMatch ? ' [Avant-match]' : '';
      const newNotif: AppNotification = {
        id: 'notif_' + Date.now(),
        title: `Nouveau Pronostic Publié !${statusLabel}`,
        message: `${newMatch.team1} vs ${newMatch.team2} (${newMatch.league}) - Cote: ${newMatch.odds}${
          newMatch.points ? ` · ${newMatch.points} pts` : ''
        }`,
        time: "À l'instant",
        read: false,
        matchId: newMatchId,
      };
      setNotifications(prev => [newNotif, ...prev]);
      void localDb.saveNotification(newNotif);
      void remoteDb.saveNotification(newNotif);
    }, 'Publication du pronostic...');
  };

  const handleAddCoupon = (title: string, draftMatches: DraftCouponMatch[]) => {
    runWithLoader(() => {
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
          status: 'pending',
          isCarousel: false,
        };
        resolvedMatches.push(created);
        brandNewMatches.push(created);
      });

      const totalPoints = resolvedMatches.reduce((sum, m) => sum + (Number(m.points) || 0), 0);
      const totalOdds = resolvedMatches
        .reduce((prod, m) => prod * (parseFloat(m.odds.replace(',', '.')) || 1), 1)
        .toFixed(2);

      const newCoupon: Coupon = {
        id: 'c_' + now,
        title,
        matches: resolvedMatches,
        totalOdds,
        totalPoints,
        createdAt: new Date().toLocaleTimeString(),
      };

      if (brandNewMatches.length > 0) {
        setMatches(prev => [...brandNewMatches, ...prev]);
        brandNewMatches.forEach(m => {
          void localDb.saveMatch(m);
          void remoteDb.saveMatch(m);
        });
      }

      setCoupons(prev => [newCoupon, ...prev]);
      void localDb.saveCoupon(newCoupon);
      void remoteDb.saveCoupon(newCoupon);

      const newNotif: AppNotification = {
        id: 'notif_' + now,
        title: 'Nouveau Pari Combiné Publié !',
        message: `${newCoupon.title} (${resolvedMatches.length} matchs · ${totalPoints} pts · Cote ${totalOdds})`,
        time: "À l'instant",
        read: false,
      };
      setNotifications(prev => [newNotif, ...prev]);
      void localDb.saveNotification(newNotif);
      void remoteDb.saveNotification(newNotif);
    }, 'Publication du combiné...');
  };

  const syncMatchUpdateInCoupons = (updatedMatch: Match) => {
    setCoupons(prev =>
      prev.map(coupon => {
        if (!coupon.matches.some(m => m.id === updatedMatch.id)) return coupon;
        const nextCoupon: Coupon = {
          ...coupon,
          matches: coupon.matches.map(m => (m.id === updatedMatch.id ? { ...m, ...updatedMatch } : m)),
        };
        void localDb.saveCoupon(nextCoupon);
        void remoteDb.saveCoupon(nextCoupon);
        return nextCoupon;
      })
    );
  };

  const handleUpdateMatchStatus = (matchId: string, status: 'pending' | 'won' | 'lost') => {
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
              triggerConfetti();
            }
            const updated: Match = {
              ...m,
              status,
              isLive: status === 'pending' ? m.isLive : false,
              resolvedDate,
              resolvedTime,
            };
            void localDb.saveMatch(updated);
            void remoteDb.saveMatch(updated);
            syncMatchUpdateInCoupons(updated);
            return updated;
          }
          return m;
        })
      );
    }, 'Mise à jour du score...');
  };

  const handleToggleMatchLive = (matchId: string) => {
    setMatches(prev =>
      prev.map(m => {
        if (m.id === matchId) {
          const nextLive = !m.isLive;
          const updated: Match = {
            ...m,
            isLive: nextLive,
            isPreMatch: nextLive ? false : m.isPreMatch,
          };
          void localDb.saveMatch(updated);
          void remoteDb.saveMatch(updated);
          syncMatchUpdateInCoupons(updated);
          return updated;
        }
        return m;
      })
    );
  };

  const handleUpdateMatchScore = (matchId: string, newScore: string) => {
    setMatches(prev =>
      prev.map(m => {
        if (m.id === matchId) {
          const updated: Match = {
            ...m,
            score: newScore,
          };
          void localDb.saveMatch(updated);
          void remoteDb.saveMatch(updated);
          syncMatchUpdateInCoupons(updated);
          return updated;
        }
        return m;
      })
    );
  };

  const handleDeleteMatch = (matchId: string) => {
    runWithLoader(() => {
      setMatches(prev => prev.filter(m => m.id !== matchId));
      setFavoriteMatchIds(prev => {
        const next = prev.filter(id => id !== matchId);
        void localDb.saveFavorites(next);
        return next;
      });
      void localDb.deleteMatch(matchId);
      void remoteDb.deleteMatch(matchId);
    }, 'Suppression...');
  };

  const handleDeleteCoupon = (couponId: string) => {
    runWithLoader(() => {
      setCoupons(prev => prev.filter(c => c.id !== couponId));
      void localDb.deleteCoupon(couponId);
      void remoteDb.deleteCoupon(couponId);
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
    runWithLoader(() => {
      const newRequest: VipPaymentRequest = {
        id: 'vip_' + Date.now(),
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
      void localDb.saveVipRequest(newRequest);

      setUser(prev => {
        const updated: UserProfile = {
          ...prev,
          isVip: false,
          vipStatus: 'pending',
          plan: payload.plan,
        };
        void localDb.saveUser(updated);
        return updated;
      });

      const newNotif: AppNotification = {
        id: 'notif_' + Date.now(),
        title: 'Preuve VIP en vérification',
        message: `Pass ${payload.plan} (${payload.amount}) via ${payload.provider}. En attente de validation Admin.`,
        time: "À l'instant",
        read: false,
      };
      setNotifications(prev => [newNotif, ...prev]);
      void localDb.saveNotification(newNotif);
    }, 'Envoi de la preuve...');
  };

  const handleApproveVipRequest = (reqId: string) => {
    const target = vipRequests.find(r => r.id === reqId);
    if (!target) return;

    runWithLoader(() => {
      const updatedReq: VipPaymentRequest = {
        ...target,
        status: 'approved',
        reviewedAt: new Date().toLocaleString('fr-FR'),
      };
      setVipRequests(prev => prev.map(r => (r.id === reqId ? updatedReq : r)));
      void localDb.saveVipRequest(updatedReq);

      setUser(prev => {
        const updatedUser: UserProfile = {
          ...prev,
          isVip: true,
          vipStatus: 'approved',
          plan: target.plan,
        };
        void localDb.saveUser(updatedUser);
        return updatedUser;
      });

      setRegisteredUsers(prev =>
        prev.map(u => {
          const matchesPhone =
            u.whatsapp.replace(/\s+/g, '') === target.userWhatsapp.replace(/\s+/g, '');
          const matchesName = u.name.trim().toLowerCase() === target.userName.trim().toLowerCase();
          if (matchesPhone || matchesName) {
            const nextRec: RegisteredUserRecord = { ...u, isVip: true, plan: target.plan };
            void localDb.saveRegisteredUser(nextRec);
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
      setNotifications(prev => [newNotif, ...prev]);
      void localDb.saveNotification(newNotif);

      setUnlockedPlanName(target.plan);
      setIsAdminOpen(false);
      setIsVipModalOpen(true);
    }, 'Approbation VIP...');
  };

  const handleRejectVipRequest = (reqId: string) => {
    const target = vipRequests.find(r => r.id === reqId);
    if (!target) return;

    runWithLoader(() => {
      const updatedReq: VipPaymentRequest = {
        ...target,
        status: 'rejected',
        reviewedAt: new Date().toLocaleString('fr-FR'),
      };
      setVipRequests(prev => prev.map(r => (r.id === reqId ? updatedReq : r)));
      void localDb.saveVipRequest(updatedReq);

      setUser(prev => {
        const updatedUser: UserProfile = {
          ...prev,
          isVip: false,
          vipStatus: 'rejected',
        };
        void localDb.saveUser(updatedUser);
        return updatedUser;
      });

      const newNotif: AppNotification = {
        id: 'notif_' + Date.now(),
        title: 'Paiement VIP non validé',
        message: 'Votre preuve de paiement a été refusée. Veuillez soumettre une capture claire.',
        time: "À l'instant",
        read: false,
      };
      setNotifications(prev => [newNotif, ...prev]);
      void localDb.saveNotification(newNotif);
    }, 'Mise à jour...');
  };

  const handleDeleteVipRequest = (reqId: string) => {
    setVipRequests(prev => prev.filter(r => r.id !== reqId));
    void localDb.deleteVipRequest(reqId);
  };

  const handleDeleteRegisteredUser = (userId: string) => {
    setRegisteredUsers(prev => prev.filter(u => u.id !== userId));
    void localDb.deleteRegisteredUser(userId);
  };

  const handleMarkAllRead = () => {
    runWithLoader(() => {
      setNotifications(prev => {
        const next = prev.map(n => ({ ...n, read: true }));
        void localDb.saveAllNotifications(next);
        return next;
      });
    }, 'Actualisation...');
  };

  const handleClearNotifications = () => {
    runWithLoader(() => {
      setNotifications([]);
      void localDb.clearNotifications();
    }, 'Nettoyage...');
  };

  const handleLogout = () => {
    runWithLoader(() => {
      setAuthInitialMode('signup');
      setCurrentTab('accueil');
      setIsAuthenticated(false);
      void localDb.saveAuth(false);
    }, 'Déconnexion...');
  };

  const handleRequestAuthFromDemo = (mode: 'login' | 'signup') => {
    runWithLoader(() => {
      setAuthInitialMode(mode);
      setCurrentTab('accueil');
      setIsAuthenticated(false);
      void localDb.saveAuth(false);
    }, mode === 'signup' ? 'Ouverture inscription...' : 'Ouverture connexion...');
  };

  const isDemo = isDemoAccount(user);
  const effectiveUser: UserProfile = isDemo
    ? { ...user, isDemo: true, isVip: false, vipStatus: 'none', plan: null }
    : user;
  const visibleMatches = matches;
  const visibleCoupons = coupons;

  return (
    <div className="min-h-[100dvh] w-full bg-[#0A0A0A] text-white font-sans relative selection:bg-[#FF2D00] selection:text-white overflow-x-hidden">
      {/* Top Header */}
      <Header
        unreadCount={unreadCount}
        onOpenNotifications={() => runWithLoader(() => setIsNotificationsOpen(true), 'Chargement des notifications...')}
        onTriggerAdminAccess={() => runWithLoader(() => setIsAdminLoginOpen(true), 'Vérification sécurité...')}
        user={effectiveUser}
        onLogout={handleLogout}
      />

      {/* Main Tab Content */}
      <main
        className="min-h-[calc(100vh-130px)]"
        style={{ paddingTop: 'calc(max(env(safe-area-inset-top, 0px), 3px) + 58px)' }}
      >
        {currentTab === 'accueil' && (
          <HomeTab
            matches={visibleMatches}
            user={effectiveUser}
            favoriteMatchIds={favoriteMatchIds}
            onToggleFavorite={toggleFavorite}
            onSelectMatch={(match) => runWithLoader(() => setSelectedMatch(match), 'Chargement du match...')}
            onGoToVip={() => runWithLoader(() => setCurrentTab('vip'), 'Ouverture VIP...')}
            onDemoLockedClick={() => setIsDemoAuthModalOpen(true)}
          />
        )}
        {currentTab === 'scores' && (
          <ScoresTab
            matches={visibleMatches}
            user={effectiveUser}
            favoriteMatchIds={favoriteMatchIds}
            onToggleFavorite={toggleFavorite}
            onGoToVip={() => runWithLoader(() => setCurrentTab('vip'), 'Ouverture VIP...')}
            onSelectMatch={(match) => runWithLoader(() => setSelectedMatch(match), 'Chargement du match...')}
            onDemoLockedClick={() => setIsDemoAuthModalOpen(true)}
          />
        )}
        {currentTab === 'coupons' && (
          <CouponsTab
            coupons={visibleCoupons}
            allMatches={visibleMatches}
            user={effectiveUser}
            onGoToVip={() => runWithLoader(() => setCurrentTab('vip'), 'Ouverture VIP...')}
            onDemoLockedClick={() => setIsDemoAuthModalOpen(true)}
          />
        )}
        {currentTab === 'vip' && (
          <VIPTab
            user={effectiveUser}
            vipRequests={isDemo ? [] : vipRequests}
            isDemo={isDemo}
            onRequestAuth={handleRequestAuthFromDemo}
            onSubmitPaymentProof={handleSubmitVipPaymentProof}
          />
        )}
        {currentTab === 'profil' && (
          <ProfileTab
            user={effectiveUser}
            matches={visibleMatches}
            onUpdateUser={(updated) => {
              if (updated.name && isRestrictedAccountName(updated.name)) return;
              runWithLoader(() => {
                setUser(prev => {
                  const next = { ...prev, ...updated, isDemo: prev.isDemo };
                  void localDb.saveUser(next);
                  return next;
                });
              }, 'Mise à jour du profil...');
            }}
            onLogout={handleLogout}
            onOpenRobotGuide={() => setIsRobotGuideOpen(true)}
          />
        )}
      </main>

      {/* Bottom Navigation */}
      <Navbar
        currentTab={currentTab}
        onTabChange={(tab) => runWithLoader(() => setCurrentTab(tab), 'Chargement...')}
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
          void localDb.saveRobotGuideSeen(true);
        }}
      />

      {/* Global Center Loader */}
      <GlobalLoader isLoading={isLoading} message={loadingMessage} />

      {/* Match Detail Modal if clicked */}
      {selectedMatch && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-[#161616] border border-zinc-800 w-full max-w-sm rounded-3xl p-5 space-y-4 shadow-2xl relative">
            <div className="flex justify-between items-center border-b border-zinc-800 pb-3">
              <span className="text-xs bg-zinc-900 text-[#FF7A00] font-bold px-2.5 py-1 rounded-lg">
                {selectedMatch.league}
              </span>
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
                  {(selectedMatch.status === 'won' || selectedMatch.status === 'lost') &&
                  selectedMatch.resolvedDate &&
                  selectedMatch.resolvedTime
                    ? `${selectedMatch.resolvedDate} • ${selectedMatch.resolvedTime}`
                    : `${selectedMatch.date} • ${selectedMatch.time}`}
                </p>
                {(selectedMatch.status === 'won' || selectedMatch.status === 'lost') && (
                  <span className="text-[10px] bg-zinc-800 border border-zinc-600 text-white font-bold px-2 py-0.5 rounded-full uppercase">
                    Fin
                  </span>
                )}
                {selectedMatch.isLive && selectedMatch.status === 'pending' && (
                  <span className="text-[10px] bg-[#FF2D00]/20 text-[#FF2D00] font-bold px-2 py-0.5 rounded-full inline-flex items-center space-x-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#FF2D00] animate-ping" />
                    <span>EN DIRECT</span>
                  </span>
                )}
                {!selectedMatch.isLive && selectedMatch.status === 'pending' && (
                  <span className="text-[10px] bg-zinc-800 text-zinc-300 font-semibold px-2 py-0.5 rounded-full">
                    Avant-match
                  </span>
                )}
              </div>
              <h3 className="text-base font-bold text-white">{selectedMatch.team1} vs {selectedMatch.team2}</h3>
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-center space-y-1.5">
              <p className="text-xs text-[#A0A0A0] uppercase tracking-wider">
                {selectedMatch.prediction
                  ? 'Pronostic Recommandé'
                  : selectedMatch.isPreMatch && selectedMatch.score !== 'À venir'
                  ? 'Score Exact (Avant-match)'
                  : 'Score / Pronostic'}
              </p>
              <div className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-[#FF2D00] to-[#FF7A00]">
                {selectedMatch.prediction || selectedMatch.score}
              </div>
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

            <button
              onClick={() => setSelectedMatch(null)}
              className="w-full py-3 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold rounded-xl shadow-lg"
            >
              Fermer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
