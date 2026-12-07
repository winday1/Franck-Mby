import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Users,
  Check,
  Plus,
  X,
  Star,
  Shield,
  Shirt,
  Loader2,
  ChevronRight,
} from 'lucide-react';
import {
  ClubRatingVote,
  ClubSubscription,
  Match,
  PlayerRatingVote,
  UserProfile,
} from '../types';
import {
  computeClubAggregatedStats,
  computePlayerAggregatedStats,
  normalizeEntityKey,
} from '../utils/ratingsAndCards';
import { PlayerTargetDescriptor } from '../components/PlayerProfileModal';
import { ClubTargetDescriptor } from '../components/ClubProfileModal';
import { InstagramRingAvatar, TikTokVerifiedBadge } from '../components/VerifiedBadge';
import { isDemoAccount } from '../utils/demo';
import { VestiaireSkeleton, usePageSkeleton } from '../components/Skeletons';

interface WorldPlayerApiItem {
  id: string;
  handle: string;
  name: string;
  clubName: string;
  league?: string;
  sport: 'Football' | 'Basketball';
  position?: string;
  jersey?: string;
  nationality?: string;
  age?: number;
  photoUrl?: string;
  verified: true;
}

interface WorldClubApiItem {
  id: string;
  handle: string;
  name: string;
  league: string;
  sport: 'Football' | 'Basketball';
  logoUrl?: string;
  verified: true;
}

interface VestiaireTabProps {
  user: UserProfile;
  currentUserId: string;
  matches: Match[];
  allPlayerVotes: PlayerRatingVote[];
  allClubVotes: ClubRatingVote[];
  allClubSubscriptions: ClubSubscription[];
  isLoadingData?: boolean;
  isActiveTab?: boolean;
  onSelectPlayer: (player: PlayerTargetDescriptor) => void;
  onSelectClub: (club: ClubTargetDescriptor) => void;
  onToggleClubSubscription: (sub: ClubSubscription, subscribe: boolean) => Promise<boolean>;
  onTogglePlayerSubscription: (playerName: string) => void;
  onDemoLockedClick?: () => void;
}

let cachedClientDirectory: {
  players: WorldPlayerApiItem[];
  clubs: WorldClubApiItem[];
  fetchedAt: number;
} | null = null;

export function VestiaireTab({
  user,
  currentUserId,
  matches,
  allPlayerVotes,
  allClubVotes,
  allClubSubscriptions,
  isLoadingData = false,
  isActiveTab = false,
  onSelectPlayer,
  onSelectClub,
  onToggleClubSubscription,
  onTogglePlayerSubscription,
  onDemoLockedClick,
}: VestiaireTabProps) {
  const [subTab, setSubTab] = useState<'joueurs' | 'clubs' | 'abonnements'>('joueurs');
  const [sportFilter, setSportFilter] = useState<'Tous' | 'Football' | 'Basketball'>('Tous');
  const [query, setQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(36);

  const [worldPlayers, setWorldPlayers] = useState<WorldPlayerApiItem[]>(
    () => cachedClientDirectory?.players || []
  );
  const [worldClubs, setWorldClubs] = useState<WorldClubApiItem[]>(
    () => cachedClientDirectory?.clubs || []
  );
  const [isLoadingDirectory, setIsLoadingDirectory] = useState(
    () => !cachedClientDirectory
  );

  const [searchedPlayers, setSearchedPlayers] = useState<WorldPlayerApiItem[] | null>(null);
  const [searchedClubs, setSearchedClubs] = useState<WorldClubApiItem[] | null>(null);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);
  const showVestiaireSkeleton = usePageSkeleton(
    Boolean((isLoadingDirectory && worldPlayers.length === 0) || isSearchingRemote || isLoadingData),
    isActiveTab,
    260,
    subTab
  );

  const isDemo = isDemoAccount(user);
  const followedPlayerKeys = useMemo(
    () => new Set((user.favoritePlayers || []).map((n) => normalizeEntityKey(n))),
    [user.favoritePlayers]
  );

  // Load cached world players & clubs directory once
  useEffect(() => {
    if (
      cachedClientDirectory &&
      Date.now() - cachedClientDirectory.fetchedAt < 30 * 60_000
    ) {
      return;
    }
    let cancelled = false;
    setIsLoadingDirectory(true);
    fetch('/api/vestiaire/directory')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (json: {
          ok?: boolean;
          players?: WorldPlayerApiItem[];
          clubs?: WorldClubApiItem[];
        } | null) => {
          if (cancelled || !json?.ok) return;
          const players = Array.isArray(json.players) ? json.players : [];
          const clubs = Array.isArray(json.clubs) ? json.clubs : [];
          cachedClientDirectory = { players, clubs, fetchedAt: Date.now() };
          setWorldPlayers(players);
          setWorldClubs(clubs);
        }
      )
      .catch(() => {
        // Non-fatal
      })
      .finally(() => {
        if (!cancelled) setIsLoadingDirectory(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Debounced live global search across ALL players & clubs in the world
  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 2) {
      setSearchedPlayers(null);
      setSearchedClubs(null);
      setIsSearchingRemote(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearchingRemote(true);
      try {
        const [pRes, cRes] = await Promise.all([
          fetch(`/api/vestiaire/search-players?q=${encodeURIComponent(clean)}`, {
            signal: controller.signal,
          }).then((r) => (r.ok ? r.json() : null)),
          fetch(`/api/vestiaire/search-clubs?q=${encodeURIComponent(clean)}`, {
            signal: controller.signal,
          }).then((r) => (r.ok ? r.json() : null)),
        ]);
        if (!controller.signal.aborted) {
          setSearchedPlayers(Array.isArray(pRes?.players) ? pRes.players : []);
          setSearchedClubs(Array.isArray(cRes?.clubs) ? cRes.clubs : []);
        }
      } catch {
        // Ignore aborted searches
      } finally {
        if (!controller.signal.aborted) setIsSearchingRemote(false);
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Merge rated players from app with global world players directory
  const mergedPlayers = useMemo(() => {
    const map = new Map<string, WorldPlayerApiItem>();
    for (const p of worldPlayers) {
      map.set(normalizeEntityKey(p.name), p);
    }
    for (const v of allPlayerVotes) {
      const k = normalizeEntityKey(v.playerName);
      const existing = map.get(k);
      if (!existing) {
        map.set(k, {
          id: `vote_p_${k}`,
          handle: `@${k.replace(/_/g, '')}`,
          name: v.playerName,
          clubName: v.clubName,
          sport: 'Football',
          position: v.position,
          jersey: v.jersey,
          photoUrl: v.photoUrl,
          verified: true,
        });
      } else if (!existing.photoUrl && v.photoUrl) {
        map.set(k, { ...existing, photoUrl: v.photoUrl });
      }
    }
    return Array.from(map.values());
  }, [worldPlayers, allPlayerVotes]);

  // Merge match clubs + rated/subscribed clubs + global clubs
  const mergedClubs = useMemo(() => {
    const map = new Map<string, WorldClubApiItem>();
    for (const m of matches) {
      for (const teamName of [m.team1, m.team2]) {
        const k = normalizeEntityKey(teamName);
        if (!k || map.has(k)) continue;
        map.set(k, {
          id: `match_c_${k}`,
          handle: `@${k.replace(/_/g, '')}`,
          name: teamName,
          league: m.league || m.sport,
          sport: m.sport === 'Basketball' ? 'Basketball' : 'Football',
          verified: true,
        });
      }
    }
    for (const c of worldClubs) {
      const k = normalizeEntityKey(c.name);
      const existing = map.get(k);
      if (!existing) {
        map.set(k, c);
      } else if (!existing.logoUrl && c.logoUrl) {
        map.set(k, { ...existing, logoUrl: c.logoUrl, league: c.league || existing.league });
      }
    }
    for (const s of allClubSubscriptions) {
      const k = normalizeEntityKey(s.clubName);
      if (!map.has(k)) {
        map.set(k, {
          id: `sub_c_${k}`,
          handle: `@${k.replace(/_/g, '')}`,
          name: s.clubName,
          league: 'Club suivi',
          sport: 'Football',
          verified: true,
        });
      }
    }
    return Array.from(map.values());
  }, [matches, worldClubs, allClubSubscriptions]);

  const displayedPlayers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const source = q.length >= 2 && searchedPlayers ? searchedPlayers : mergedPlayers;
    return source.filter((p) => {
      if (sportFilter !== 'Tous' && p.sport !== sportFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.clubName.toLowerCase().includes(q) ||
        (p.nationality || '').toLowerCase().includes(q)
      );
    });
  }, [query, searchedPlayers, mergedPlayers, sportFilter]);

  const displayedClubs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const source = q.length >= 2 && searchedClubs ? searchedClubs : mergedClubs;
    return source.filter((c) => {
      if (sportFilter !== 'Tous' && c.sport !== sportFilter) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.league.toLowerCase().includes(q);
    });
  }, [query, searchedClubs, mergedClubs, sportFilter]);

  // My subscriptions (Clubs + Followed Players)
  const myClubSubs = useMemo(() => {
    const myKeys = new Set(
      allClubSubscriptions
        .filter((s) => s.userId === currentUserId)
        .map((s) => normalizeEntityKey(s.clubName))
    );
    if (user.favoriteClub) {
      myKeys.add(normalizeEntityKey(user.favoriteClub));
    }
    return mergedClubs.filter((c) => myKeys.has(normalizeEntityKey(c.name)));
  }, [allClubSubscriptions, currentUserId, user.favoriteClub, mergedClubs]);

  const myPlayerSubs = useMemo(
    () =>
      mergedPlayers.filter((p) => followedPlayerKeys.has(normalizeEntityKey(p.name))),
    [mergedPlayers, followedPlayerKeys]
  );

  // Horizontal Stories Strip: curated players with photos & top clubs
  const storyProfiles = useMemo(() => {
    const playersWithPhotos = mergedPlayers.filter((p) => Boolean(p.photoUrl)).slice(0, 14);
    const clubsSlice = mergedClubs.slice(0, 6);
    const items: Array<
      | { kind: 'player'; data: WorldPlayerApiItem }
      | { kind: 'club'; data: WorldClubApiItem }
    > = [];
    const maxLen = Math.max(playersWithPhotos.length, clubsSlice.length);
    for (let i = 0; i < maxLen; i++) {
      if (playersWithPhotos[i]) items.push({ kind: 'player', data: playersWithPhotos[i] });
      if (i % 2 === 0 && clubsSlice[Math.floor(i / 2)]) {
        items.push({ kind: 'club', data: clubsSlice[Math.floor(i / 2)] });
      }
    }
    return items.slice(0, 18);
  }, [mergedPlayers, mergedClubs]);

  const isClubSubscribed = (clubName: string) => {
    const k = normalizeEntityKey(clubName);
    return (
      (user.favoriteClub && normalizeEntityKey(user.favoriteClub) === k) ||
      allClubSubscriptions.some((s) => s.clubKey === k && s.userId === currentUserId)
    );
  };

  const handleClubFollowTap = async (club: WorldClubApiItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDemo) {
      onDemoLockedClick?.();
      return;
    }
    const currentlySub = isClubSubscribed(club.name);
    const k = normalizeEntityKey(club.name);
    const sub: ClubSubscription = {
      id: `csub_${k}_${normalizeEntityKey(currentUserId || 'anon')}`,
      clubKey: k,
      clubName: club.name,
      userId: currentUserId,
      userName: user.name || 'Supporter',
      createdAtMs: Date.now(),
    };
    await onToggleClubSubscription(sub, !currentlySub);
  };

  const handlePlayerFollowTap = (playerName: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDemo) {
      onDemoLockedClick?.();
      return;
    }
    onTogglePlayerSubscription(playerName);
  };

  const totalSubscriptionsCount = myClubSubs.length + myPlayerSubs.length;

  return (
    <div className="h-full w-full overflow-y-auto overscroll-y-contain scrollbar-none bg-white text-slate-900">
      <div className="max-w-5xl mx-auto pb-28">
        {/* Clean Sticky Social Header */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-100 px-4 sm:px-6 pt-3 pb-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#6D28D9] via-[#9333EA] to-[#D946EF] p-[2px] shrink-0">
                <div className="w-full h-full rounded-full bg-white flex items-center justify-center text-purple-700">
                  <Shirt size={17} />
                </div>
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-black tracking-tight text-slate-950 leading-none">
                  Vestiaire
                </h1>
                <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                  Joueurs vérifiés, clubs &amp; abonnements
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-1.5 text-xs font-semibold text-slate-500 tabular-nums shrink-0">
              <span>{mergedPlayers.length} joueurs</span>
              <span aria-hidden="true">·</span>
              <span>{mergedClubs.length} clubs</span>
            </div>
          </div>

          {/* World Search Input */}
          <div className="relative">
            <Search size={15} className="absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleLimit(36);
              }}
              placeholder="Rechercher n'importe quel joueur ou club du monde..."
              className="w-full bg-slate-50 border border-slate-200 focus:border-purple-500 focus:bg-white rounded-2xl pl-10 pr-9 py-2.5 text-xs text-slate-900 placeholder-slate-400 outline-none transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Effacer"
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-900"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* 3 Social Segmented Tabs */}
          <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setSubTab('joueurs')}
              className={`min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition-all whitespace-nowrap ${
                subTab === 'joueurs'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Star size={13} className={subTab === 'joueurs' ? 'text-purple-600' : ''} />
              <span>Joueurs</span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('clubs')}
              className={`min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition-all whitespace-nowrap ${
                subTab === 'clubs'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Shield size={13} className={subTab === 'clubs' ? 'text-purple-600' : ''} />
              <span>Clubs</span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('abonnements')}
              className={`min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition-all whitespace-nowrap ${
                subTab === 'abonnements'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users size={13} className={subTab === 'abonnements' ? 'text-purple-600' : ''} />
              <span>Abonnements ({totalSubscriptionsCount})</span>
            </button>
          </div>
        </header>

        <div className="px-4 sm:px-6 pt-4 space-y-5">
          {/* Instagram-Style Horizontal Purple-Ring Stories Strip */}
          {!showVestiaireSkeleton && storyProfiles.length > 0 && !query.trim() && (
            <section aria-label="Profils populaires" className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-slate-900">Vestiaire en vue</h2>
                <span className="text-[11px] text-slate-500">Comptes officiels vérifiés</span>
              </div>

              <div
                data-no-tab-swipe="true"
                className="flex items-start space-x-3.5 overflow-x-auto pb-2 scrollbar-none"
              >
                {storyProfiles.map((item) => {
                  const key =
                    item.kind === 'player'
                      ? `story_p_${item.data.id}`
                      : `story_c_${item.data.id}`;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        if (item.kind === 'player') {
                          onSelectPlayer({
                            name: item.data.name,
                            clubName: item.data.clubName,
                            league: item.data.league,
                            sport: item.data.sport,
                            position: item.data.position,
                            jersey: item.data.jersey,
                            photoUrl: item.data.photoUrl,
                          });
                        } else {
                          onSelectClub({
                            name: item.data.name,
                            league: item.data.league,
                            sport: item.data.sport,
                          });
                        }
                      }}
                      className="flex flex-col items-center w-[72px] shrink-0 group text-center"
                    >
                      <InstagramRingAvatar
                        src={
                          item.kind === 'player'
                            ? item.data.photoUrl
                            : item.data.logoUrl
                        }
                        alt={item.data.name}
                        sizeClass="w-16 h-16"
                        badgeSize={15}
                        verified
                        isClub={item.kind === 'club'}
                        teamLogoFallback={
                          item.kind === 'club' ? item.data.name : undefined
                        }
                      />
                      <span className="text-[11px] font-semibold text-slate-900 truncate w-full mt-1.5 group-hover:text-purple-700">
                        {item.data.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Sport Filter Switcher (only for Joueurs & Clubs) */}
          {subTab !== 'abonnements' && (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-1.5 bg-slate-100 p-1 rounded-xl">
                {(['Tous', 'Football', 'Basketball'] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSportFilter(sp)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      sportFilter === sp
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
              {isSearchingRemote && (
                <span className="inline-flex items-center space-x-1 text-[11px] text-purple-600 font-semibold">
                  <Loader2 size={13} className="animate-spin" />
                  <span>Recherche mondiale...</span>
                </span>
              )}
            </div>
          )}

          {/* TAB 1: JOUEURS DU MONDE */}
          {subTab === 'joueurs' && (
            <section className="space-y-3">
              {showVestiaireSkeleton ? (
                <VestiaireSkeleton includeStories={!query.trim()} />
              ) : displayedPlayers.length === 0 ? (
                <div className="py-12 text-center space-y-2 border border-slate-100 rounded-2xl bg-slate-50/70 px-4">
                  <p className="text-sm font-bold text-slate-800">
                    Aucun joueur trouvé pour &ldquo;{query}&rdquo;
                  </p>
                  <p className="text-xs text-slate-500">
                    Vérifiez l&apos;orthographe du nom (ex: Mbappé, Vinicius, Haaland, Mayele).
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {displayedPlayers.slice(0, visibleLimit).map((p) => {
                      const stats = computePlayerAggregatedStats(p.name, allPlayerVotes, 7.6);
                      const isFollowing = followedPlayerKeys.has(normalizeEntityKey(p.name));

                      return (
                        <div
                          key={p.id}
                          onClick={() =>
                            onSelectPlayer({
                              name: p.name,
                              clubName: p.clubName,
                              league: p.league,
                              sport: p.sport,
                              position: p.position,
                              jersey: p.jersey,
                              photoUrl: p.photoUrl,
                            })
                          }
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              onSelectPlayer({
                                name: p.name,
                                clubName: p.clubName,
                                league: p.league,
                                sport: p.sport,
                                position: p.position,
                                jersey: p.jersey,
                                photoUrl: p.photoUrl,
                              });
                            }
                          }}
                          className="p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-purple-400 transition-colors cursor-pointer flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center space-x-3 min-w-0">
                            <InstagramRingAvatar
                              src={p.photoUrl}
                              alt={p.name}
                              sizeClass="w-14 h-14"
                              badgeSize={14}
                              verified
                            />
                            <div className="min-w-0">
                              <div className="flex items-center space-x-1 min-w-0">
                                <span className="text-sm font-black text-slate-950 truncate">
                                  {p.name}
                                </span>
                                <TikTokVerifiedBadge size={15} />
                              </div>
                              <p className="text-xs text-slate-600 truncate">
                                {p.clubName}
                                {p.position ? ` · ${p.position}` : ''}
                                {p.jersey ? ` · #${p.jersey}` : ''}
                              </p>
                              <p className="text-[11px] text-slate-400 truncate mt-0.5 tabular-nums">
                                {p.handle} · Note {stats.displayNote.toFixed(1)}/10 · {stats.totalFans} vote
                                {stats.totalFans > 1 ? 's' : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center space-x-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => handlePlayerFollowTap(p.name, e)}
                              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center space-x-1 transition-colors whitespace-nowrap ${
                                isFollowing
                                  ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                  : 'bg-slate-900 text-white hover:bg-purple-700'
                              }`}
                            >
                              {isFollowing ? <Check size={13} /> : <Plus size={13} />}
                              <span>{isFollowing ? 'Suivi' : 'Suivre'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {displayedPlayers.length > visibleLimit && (
                    <div className="pt-2 text-center">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((prev) => prev + 36)}
                        className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
                      >
                        Charger plus de joueurs ({displayedPlayers.length - visibleLimit} restants)
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* TAB 2: CLUBS */}
          {subTab === 'clubs' && (
            <section className="space-y-3">
              {showVestiaireSkeleton ? (
                <VestiaireSkeleton includeStories={false} />
              ) : displayedClubs.length === 0 ? (
                <div className="py-12 text-center space-y-2 border border-slate-100 rounded-2xl bg-slate-50/70 px-4">
                  <p className="text-sm font-bold text-slate-800">
                    Aucun club trouvé pour &ldquo;{query}&rdquo;
                  </p>
                  <p className="text-xs text-slate-500">
                    Essayez par exemple Real Madrid, PSG, TP Mazembe, Arsenal.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {displayedClubs.slice(0, visibleLimit).map((c) => {
                    const stats = computeClubAggregatedStats(c.name, allClubVotes, allClubSubscriptions);
                    const subscribed = isClubSubscribed(c.name);

                    return (
                      <div
                        key={c.id}
                        onClick={() =>
                          onSelectClub({
                            name: c.name,
                            league: c.league,
                            sport: c.sport,
                          })
                        }
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            onSelectClub({
                              name: c.name,
                              league: c.league,
                              sport: c.sport,
                            });
                          }
                        }}
                        className="p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-purple-400 transition-colors cursor-pointer flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center space-x-3 min-w-0">
                          <InstagramRingAvatar
                            src={c.logoUrl}
                            alt={c.name}
                            sizeClass="w-14 h-14"
                            badgeSize={14}
                            verified
                            isClub
                            teamLogoFallback={c.name}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center space-x-1 min-w-0">
                              <span className="text-sm font-black text-slate-950 truncate">
                                {c.name}
                              </span>
                              <TikTokVerifiedBadge size={15} />
                            </div>
                            <p className="text-xs text-slate-600 truncate">
                              {c.league} · {c.sport}
                            </p>
                            <p className="text-[11px] text-slate-400 truncate mt-0.5 tabular-nums">
                              {c.handle} · {stats.subscriberCount} abonné
                              {stats.subscriberCount > 1 ? 's' : ''}
                              {stats.overallAvg !== null ? ` · ${stats.overallAvg.toFixed(1)}/10` : ''}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => void handleClubFollowTap(c, e)}
                          className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center space-x-1 transition-colors whitespace-nowrap shrink-0 ${
                            subscribed
                              ? 'bg-purple-50 text-purple-700 border border-purple-200'
                              : 'bg-slate-900 text-white hover:bg-purple-700'
                          }`}
                        >
                          {subscribed ? <Check size={13} /> : <Plus size={13} />}
                          <span>{subscribed ? 'Abonné' : "S'abonner"}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* TAB 3: MES ABONNEMENTS (Clubs + Joueurs suivis) */}
          {subTab === 'abonnements' && (
            <section className="space-y-5">
              {showVestiaireSkeleton ? (
                <VestiaireSkeleton includeStories={false} />
              ) : totalSubscriptionsCount === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 text-center space-y-3">
                  <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-[#6D28D9] via-[#9333EA] to-[#D946EF] p-[2.5px] mx-auto">
                    <div className="w-full h-full rounded-full bg-white flex items-center justify-center text-purple-700">
                      <Users size={22} />
                    </div>
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900">
                      Aucun abonnement pour le moment
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                      Suivez vos clubs et joueurs préférés dans le Vestiaire pour retrouver leurs notes et actus ici.
                    </p>
                  </div>
                  <div className="flex justify-center space-x-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSubTab('joueurs')}
                      className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
                    >
                      Découvrir les joueurs
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubTab('clubs')}
                      className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-800 text-xs font-bold"
                    >
                      Voir les clubs
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {myClubSubs.length > 0 && (
                    <div className="space-y-2.5">
                      <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                        Mes clubs ({myClubSubs.length})
                      </h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {myClubSubs.map((c) => {
                          const stats = computeClubAggregatedStats(c.name, allClubVotes, allClubSubscriptions);
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() =>
                                onSelectClub({
                                  name: c.name,
                                  league: c.league,
                                  sport: c.sport,
                                })
                              }
                              className="p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-purple-400 flex items-center justify-between gap-3 text-left transition-colors"
                            >
                              <div className="flex items-center space-x-3 min-w-0">
                                <InstagramRingAvatar
                                  src={c.logoUrl}
                                  alt={c.name}
                                  sizeClass="w-12 h-12"
                                  badgeSize={13}
                                  verified
                                  isClub
                                  teamLogoFallback={c.name}
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center space-x-1">
                                    <span className="text-sm font-black text-slate-950 truncate">
                                      {c.name}
                                    </span>
                                    <TikTokVerifiedBadge size={14} />
                                  </div>
                                  <p className="text-xs text-slate-500 truncate tabular-nums">
                                    {c.league} · {stats.subscriberCount} abonnés
                                    {stats.overallAvg !== null ? ` · ${stats.overallAvg.toFixed(1)}/10` : ''}
                                  </p>
                                </div>
                              </div>
                              <ChevronRight size={16} className="text-slate-400 shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {myPlayerSubs.length > 0 && (
                    <div className="space-y-2.5">
                      <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                        Mes joueurs suivis ({myPlayerSubs.length})
                      </h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {myPlayerSubs.map((p) => {
                          const stats = computePlayerAggregatedStats(p.name, allPlayerVotes, 7.6);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() =>
                                onSelectPlayer({
                                  name: p.name,
                                  clubName: p.clubName,
                                  league: p.league,
                                  sport: p.sport,
                                  position: p.position,
                                  jersey: p.jersey,
                                  photoUrl: p.photoUrl,
                                })
                              }
                              className="p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-purple-400 flex items-center justify-between gap-3 text-left transition-colors"
                            >
                              <div className="flex items-center space-x-3 min-w-0">
                                <InstagramRingAvatar
                                  src={p.photoUrl}
                                  alt={p.name}
                                  sizeClass="w-12 h-12"
                                  badgeSize={13}
                                  verified
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center space-x-1">
                                    <span className="text-sm font-black text-slate-950 truncate">
                                      {p.name}
                                    </span>
                                    <TikTokVerifiedBadge size={14} />
                                  </div>
                                  <p className="text-xs text-slate-500 truncate tabular-nums">
                                    {p.clubName} · Note {stats.displayNote.toFixed(1)}/10
                                  </p>
                                </div>
                              </div>
                              <ChevronRight size={16} className="text-slate-400 shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
