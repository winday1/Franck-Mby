import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  Clock,
  FolderOpen,
  Link2,
  Lock,
  PauseCircle,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Trash2,
  Tv,
  Upload,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { LiveFeedMatch } from '../utils/liveMatchSync';
import { TeamLogo } from './TeamLogo';
import { LeagueLogo } from './LeagueLogo';
import { LiveStreamPlayer } from './LiveStreamPlayer';
import { formatSportWithEmoji, SportType } from '../types';
import { LiveCenterSkeleton, usePageSkeleton } from './Skeletons';

export type LiveCenterTab = 'scores' | 'streaming' | 'gameday';

interface LiveMatchCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  liveFeed: LiveFeedMatch[];
  isRefreshing: boolean;
  onRefresh: () => Promise<void>;
  initialTab?: LiveCenterTab;
  initialSearchHint?: string;
}

interface StreamChannelItem {
  id: string;
  name: string;
  baseName: string;
  groupTitle: string;
  sportTag: 'Football' | 'Basketball' | 'Sports' | 'Autre';
  quality?: '4K' | 'FHD' | 'HD' | 'SD';
  logoUrl?: string;
  streamUrl: string;
  tvgId?: string;
  sourceType: 'm3u' | 'xtream' | 'direct';
  streamId?: string;
}

interface SavedStreamSources {
  directStreams: StreamChannelItem[];
  m3uUrl?: string;
  m3uChannels?: StreamChannelItem[];
  xtream?: {
    serverUrl: string;
    username: string;
    password: string;
  };
  sportsOnly: boolean;
}

interface GameDayEventItem {
  id: string;
  title: string;
  teamLabel?: string;
  location?: string;
  description?: string;
  startIso: string;
  endIso?: string;
  startMs: number;
  endMs: number;
  status: 'live' | 'upcoming' | 'finished';
  countdownLabel: string;
}

interface SavedGameDayCalendar {
  id: string;
  teamLabel: string;
  url?: string;
  rawIcs?: string;
  events: GameDayEventItem[];
  updatedAt: number;
}

const STREAM_STORAGE_KEY = 'wescore_stream_sources_v1';
const GAMEDAY_STORAGE_KEY = 'wescore_gameday_ics_v1';

const SPORT_FILTERS: Array<'Tous' | SportType> = [
  'Tous',
  'Football',
  'Basketball',
  'Hockey sur glace',
  'Rugby',
];

function loadSavedStreamSources(): SavedStreamSources {
  try {
    const raw = localStorage.getItem(STREAM_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SavedStreamSources;
      return {
        directStreams: Array.isArray(parsed.directStreams) ? parsed.directStreams : [],
        m3uUrl: parsed.m3uUrl,
        m3uChannels: Array.isArray(parsed.m3uChannels) ? parsed.m3uChannels : [],
        xtream: parsed.xtream,
        sportsOnly: parsed.sportsOnly !== false,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return { directStreams: [], m3uChannels: [], sportsOnly: true };
}

function saveStreamSources(data: SavedStreamSources): void {
  try {
    localStorage.setItem(STREAM_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}

function loadSavedCalendars(): SavedGameDayCalendar[] {
  try {
    const raw = localStorage.getItem(GAMEDAY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    // Ignore
  }
  return [];
}

function saveCalendars(items: SavedGameDayCalendar[]): void {
  try {
    localStorage.setItem(GAMEDAY_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore
  }
}

export function LiveMatchCenterModal({
  isOpen,
  onClose,
  liveFeed,
  isRefreshing,
  onRefresh,
  initialTab = 'scores',
  initialSearchHint = '',
}: LiveMatchCenterModalProps) {
  const [activeTab, setActiveTab] = useState<LiveCenterTab>(initialTab);
  const [search, setSearch] = useState('');
  const [sportFilter, setSportFilter] = useState<'Tous' | SportType>('Tous');
  const [showAllStates, setShowAllStates] = useState(false);

  // Streaming state (Easy Xtream Football engine)
  const [sources, setSources] = useState<SavedStreamSources>(() => loadSavedStreamSources());
  const [sourceMode, setSourceMode] = useState<'direct' | 'm3u' | 'xtream'>('direct');
  const [streamChannels, setStreamChannels] = useState<StreamChannelItem[]>(() => {
    const initial = loadSavedStreamSources();
    return [...initial.directStreams, ...(initial.m3uChannels || [])];
  });
  const [selectedCategory, setSelectedCategory] = useState<string>('Toutes');
  const [channelSearch, setChannelSearch] = useState('');
  const [activeChannel, setActiveChannel] = useState<StreamChannelItem | null>(null);
  const [activeEpgTitle, setActiveEpgTitle] = useState<string | undefined>(undefined);

  // Source forms
  const [directName, setDirectName] = useState('');
  const [directUrl, setDirectUrl] = useState('');
  const [m3uUrlInput, setM3uUrlInput] = useState(() => loadSavedStreamSources().m3uUrl || '');
  const [xtreamServer, setXtreamServer] = useState(
    () => loadSavedStreamSources().xtream?.serverUrl || ''
  );
  const [xtreamUser, setXtreamUser] = useState(
    () => loadSavedStreamSources().xtream?.username || ''
  );
  const [xtreamPass, setXtreamPass] = useState(
    () => loadSavedStreamSources().xtream?.password || ''
  );
  const [rememberXtreamLocally, setRememberXtreamLocally] = useState(() =>
    Boolean(loadSavedStreamSources().xtream?.serverUrl)
  );
  const [isConnectingStream, setIsConnectingStream] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);

  // GameDay state (.ics engine)
  const [calendars, setCalendars] = useState<SavedGameDayCalendar[]>(() => loadSavedCalendars());
  const [icsInputMode, setIcsInputMode] = useState<'url' | 'paste'>('url');
  const [icsUrlInput, setIcsUrlInput] = useState('');
  const [icsRawInput, setIcsRawInput] = useState('');
  const [icsTeamLabel, setIcsTeamLabel] = useState('');
  const [isLoadingIcs, setIsLoadingIcs] = useState(false);
  const [icsError, setIcsError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      if (initialSearchHint) {
        setSearch(initialSearchHint);
      }
    }
  }, [isOpen, initialTab, initialSearchHint]);

  // Fetch Short EPG for active Xtream channel
  useEffect(() => {
    setActiveEpgTitle(undefined);
    if (
      !activeChannel ||
      activeChannel.sourceType !== 'xtream' ||
      !activeChannel.streamId ||
      !xtreamServer ||
      !xtreamUser ||
      !xtreamPass
    ) {
      return;
    }

    let cancelled = false;
    fetch('/api/streams/xtream-epg', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        serverUrl: xtreamServer.trim(),
        username: xtreamUser.trim(),
        password: xtreamPass.trim(),
        streamId: activeChannel.streamId,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; listings?: Array<{ title?: string }> } | null) => {
        if (!cancelled && data?.ok && Array.isArray(data.listings) && data.listings[0]?.title) {
          setActiveEpgTitle(data.listings[0].title);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeChannel, xtreamServer, xtreamUser, xtreamPass]);

  const filteredMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return liveFeed
      .filter((item) => {
        if (!showAllStates && item.state !== 'in') return false;
        if (sportFilter !== 'Tous' && item.sport !== sportFilter) return false;
        if (!q) return true;
        return (
          item.homeTeam.toLowerCase().includes(q) ||
          item.awayTeam.toLowerCase().includes(q) ||
          item.league.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const rank = (s: LiveFeedMatch['state']) => (s === 'in' ? 0 : s === 'pre' ? 1 : 2);
        return rank(a.state) - rank(b.state);
      });
  }, [liveFeed, search, sportFilter, showAllStates]);

  const liveCount = useMemo(
    () => liveFeed.filter((m) => m.state === 'in').length,
    [liveFeed]
  );

  const channelGroups = useMemo(() => {
    const unique = Array.from(new Set(streamChannels.map((c) => c.groupTitle).filter(Boolean)));
    return ['Toutes', ...unique.slice(0, 20)];
  }, [streamChannels]);

  const filteredChannels = useMemo(() => {
    const q = channelSearch.trim().toLowerCase();
    return streamChannels.filter((ch) => {
      if (selectedCategory !== 'Toutes' && ch.groupTitle !== selectedCategory) return false;
      if (!q) return true;
      return (
        ch.name.toLowerCase().includes(q) ||
        ch.groupTitle.toLowerCase().includes(q) ||
        ch.sportTag.toLowerCase().includes(q)
      );
    });
  }, [streamChannels, selectedCategory, channelSearch]);

  const allGameDayEvents = useMemo(() => {
    const merged: GameDayEventItem[] = [];
    for (const cal of calendars) {
      for (const ev of cal.events) {
        merged.push({
          ...ev,
          teamLabel: ev.teamLabel || cal.teamLabel,
        });
      }
    }
    return merged.sort((a, b) => {
      const rank = (s: GameDayEventItem['status']) => (s === 'live' ? 0 : s === 'upcoming' ? 1 : 2);
      const d = rank(a.status) - rank(b.status);
      return d !== 0 ? d : a.startMs - b.startMs;
    });
  }, [calendars]);

  const persistSourcesUpdate = (next: SavedStreamSources, nextChannels?: StreamChannelItem[]) => {
    setSources(next);
    saveStreamSources(next);
    if (nextChannels) {
      setStreamChannels(nextChannels);
    }
  };

  const handleAddDirectStream = (e: React.FormEvent) => {
    e.preventDefault();
    setStreamError(null);
    const cleanUrl = directUrl.trim();
    if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
      setStreamError('Veuillez entrer un lien HTTP ou HTTPS valide (.m3u8 ou .mp4).');
      return;
    }

    const item: StreamChannelItem = {
      id: `direct_${Date.now()}`,
      name: directName.trim() || 'Flux TV Direct',
      baseName: directName.trim() || 'Flux TV Direct',
      groupTitle: 'Flux Directs',
      sportTag: 'Football',
      quality: cleanUrl.toLowerCase().includes('1080') ? 'FHD' : 'HD',
      streamUrl: cleanUrl,
      sourceType: 'direct',
    };

    const nextDirects = [item, ...sources.directStreams.filter((d) => d.streamUrl !== cleanUrl)].slice(
      0,
      30
    );
    const nextSources = { ...sources, directStreams: nextDirects };
    const others = streamChannels.filter((c) => c.sourceType !== 'direct');
    persistSourcesUpdate(nextSources, [...nextDirects, ...others]);
    setActiveChannel(item);
    setDirectName('');
    setDirectUrl('');
  };

  const handleLoadM3uUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setStreamError(null);
    const cleanUrl = m3uUrlInput.trim();
    if (!cleanUrl) {
      setStreamError('Entrez l’adresse URL de votre playlist M3U / M3U+.');
      return;
    }

    setIsConnectingStream(true);
    try {
      const res = await fetch('/api/streams/parse-m3u', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: cleanUrl, sportsOnly: sources.sportsOnly }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        channels?: StreamChannelItem[];
        error?: string;
      };
      if (!data.ok || !Array.isArray(data.channels)) {
        setStreamError(data.error || 'Impossible de charger cette playlist M3U.');
        return;
      }
      if (data.channels.length === 0) {
        setStreamError('Aucune chaîne sportive trouvée dans cette playlist (désactivez le filtre Sport pour tout voir).');
        return;
      }
      const nextSources: SavedStreamSources = {
        ...sources,
        m3uUrl: cleanUrl,
        m3uChannels: data.channels.slice(0, 180),
      };
      persistSourcesUpdate(nextSources, [...sources.directStreams, ...data.channels]);
      setSelectedCategory('Toutes');
    } catch {
      setStreamError('Erreur réseau lors du chargement de la playlist M3U.');
    } finally {
      setIsConnectingStream(false);
    }
  };

  const handleM3uFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStreamError(null);
    setIsConnectingStream(true);
    try {
      const text = await file.text();
      const res = await fetch('/api/streams/parse-m3u', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawContent: text.slice(0, 1_800_000), sportsOnly: sources.sportsOnly }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        channels?: StreamChannelItem[];
        error?: string;
      };
      if (!data.ok || !Array.isArray(data.channels)) {
        setStreamError(data.error || 'Fichier M3U invalide.');
        return;
      }
      const nextSources: SavedStreamSources = {
        ...sources,
        m3uChannels: data.channels.slice(0, 180),
      };
      persistSourcesUpdate(nextSources, [...sources.directStreams, ...data.channels]);
      setSelectedCategory('Toutes');
    } catch {
      setStreamError('Impossible de lire ce fichier M3U.');
    } finally {
      setIsConnectingStream(false);
    }
  };

  const handleConnectXtream = async (e: React.FormEvent) => {
    e.preventDefault();
    setStreamError(null);
    if (!xtreamServer.trim() || !xtreamUser.trim() || !xtreamPass.trim()) {
      setStreamError('Renseignez le serveur, votre identifiant et votre mot de passe Xtream.');
      return;
    }

    setIsConnectingStream(true);
    try {
      const res = await fetch('/api/streams/xtream-connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serverUrl: xtreamServer.trim(),
          username: xtreamUser.trim(),
          password: xtreamPass.trim(),
          sportsOnly: sources.sportsOnly,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        channels?: StreamChannelItem[];
        error?: string;
      };
      if (!data.ok || !Array.isArray(data.channels)) {
        setStreamError(data.error || 'Connexion Xtream impossible.');
        return;
      }
      if (data.channels.length === 0) {
        setStreamError('Connecté, mais aucune chaîne sportive trouvée. Décochez le filtre Sports pour tout afficher.');
        return;
      }
      const nextSources: SavedStreamSources = {
        ...sources,
        xtream: rememberXtreamLocally
          ? {
              serverUrl: xtreamServer.trim(),
              username: xtreamUser.trim(),
              password: xtreamPass.trim(),
            }
          : undefined,
      };
      persistSourcesUpdate(nextSources, [...sources.directStreams, ...data.channels]);
      setSelectedCategory('Toutes');
    } catch {
      setStreamError('Impossible de joindre le serveur Xtream.');
    } finally {
      setIsConnectingStream(false);
    }
  };

  const handleClearSavedStreams = () => {
    const empty: SavedStreamSources = {
      directStreams: [],
      m3uChannels: [],
      sportsOnly: sources.sportsOnly,
    };
    persistSourcesUpdate(empty, []);
    setXtreamServer('');
    setXtreamUser('');
    setXtreamPass('');
    setM3uUrlInput('');
    setActiveChannel(null);
  };

  const handleAddGameDayCalendar = async (e: React.FormEvent) => {
    e.preventDefault();
    setIcsError(null);
    const cleanUrl = icsInputMode === 'url' ? icsUrlInput.trim() : '';
    const cleanRaw = icsInputMode === 'paste' ? icsRawInput.trim() : '';
    if (!cleanUrl && !cleanRaw) {
      setIcsError('Ajoutez un lien .ics ou collez le contenu d’un calendrier.');
      return;
    }

    setIsLoadingIcs(true);
    try {
      const res = await fetch('/api/gameday/parse-ics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: cleanUrl || undefined,
          rawIcs: cleanRaw || undefined,
          teamLabel: icsTeamLabel.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        calendarName?: string;
        events?: GameDayEventItem[];
        error?: string;
      };
      if (!data.ok || !Array.isArray(data.events)) {
        setIcsError(data.error || 'Calendrier .ics invalide.');
        return;
      }

      const newCal: SavedGameDayCalendar = {
        id: `cal_${Date.now()}`,
        teamLabel: icsTeamLabel.trim() || data.calendarName || 'Calendrier Équipe',
        url: cleanUrl || undefined,
        rawIcs: cleanRaw || undefined,
        events: data.events,
        updatedAt: Date.now(),
      };
      const updated = [newCal, ...calendars].slice(0, 10);
      setCalendars(updated);
      saveCalendars(updated);
      setIcsUrlInput('');
      setIcsRawInput('');
      setIcsTeamLabel('');
    } catch {
      setIcsError('Impossible de charger le calendrier.');
    } finally {
      setIsLoadingIcs(false);
    }
  };

  const handleRefreshCalendars = async () => {
    if (calendars.length === 0) return;
    setIsLoadingIcs(true);
    try {
      const nextList = await Promise.all(
        calendars.map(async (cal) => {
          try {
            const res = await fetch('/api/gameday/parse-ics', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                url: cal.url,
                rawIcs: cal.rawIcs,
                teamLabel: cal.teamLabel,
              }),
            });
            const data = (await res.json()) as {
              ok?: boolean;
              events?: GameDayEventItem[];
            };
            if (data.ok && Array.isArray(data.events)) {
              return { ...cal, events: data.events, updatedAt: Date.now() };
            }
          } catch {
            // Keep cached calendar if offline
          }
          return cal;
        })
      );
      setCalendars(nextList);
      saveCalendars(nextList);
    } finally {
      setIsLoadingIcs(false);
    }
  };

  const handleDeleteCalendar = (id: string) => {
    const next = calendars.filter((c) => c.id !== id);
    setCalendars(next);
    saveCalendars(next);
  };

  const showCenterSkeleton = usePageSkeleton(
    isRefreshing || isConnectingStream || isLoadingIcs,
    isOpen,
    220,
    activeTab
  );

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 bg-black/88 backdrop-blur-md z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 36, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 36, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-[#121214] border border-zinc-800 w-full max-w-2xl rounded-t-3xl sm:rounded-3xl max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="h-1 bg-gradient-to-r from-[#0284C7] to-[#38BDF8] flex-shrink-0" />

        {/* Header */}
        <div className="p-4 border-b border-zinc-800 bg-[#18181B] flex items-center justify-between gap-2 flex-shrink-0">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-[#0EA5E9]/20 border border-[#38BDF8]/40 text-[#38BDF8] flex-shrink-0">
              {activeTab === 'streaming' ? (
                <Tv size={18} />
              ) : activeTab === 'gameday' ? (
                <Calendar size={18} />
              ) : (
                <Radio size={18} />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-white truncate">
                WeScore Live · TV &amp; Scores
              </h3>
              <p className="text-[11px] text-zinc-400 tabular-nums truncate">
                {liveCount} direct{liveCount > 1 ? 's' : ''} · {streamChannels.length} chaîne
                {streamChannels.length > 1 ? 's' : ''} TV
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-1.5 flex-shrink-0">
            {activeTab === 'scores' && (
              <button
                type="button"
                onClick={() => void onRefresh()}
                disabled={isRefreshing}
                aria-label="Actualiser les matchs en direct"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-200 hover:border-[#38BDF8] flex items-center justify-center transition-colors disabled:opacity-50"
              >
                <RefreshCw size={15} className={isRefreshing ? 'animate-spin text-[#38BDF8]' : ''} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-400 hover:text-white flex items-center justify-center"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* 3 Segmented Tabs */}
        <div className="px-3.5 pt-2.5 pb-2 border-b border-zinc-800/80 bg-[#141416] flex-shrink-0">
          <div className="grid grid-cols-3 gap-1.5 bg-zinc-900/90 p-1 rounded-2xl border border-zinc-800">
            <button
              type="button"
              onClick={() => setActiveTab('scores')}
              className={`min-h-[40px] px-2 rounded-xl text-xs font-bold inline-flex items-center justify-center space-x-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'scores'
                  ? 'bg-[#0284C7] text-white shadow'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Radio size={14} />
              <span>Scores Live</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('streaming')}
              className={`min-h-[40px] px-2 rounded-xl text-xs font-bold inline-flex items-center justify-center space-x-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'streaming'
                  ? 'bg-[#0284C7] text-white shadow'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Tv size={14} />
              <span>TV &amp; Streaming</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('gameday')}
              className={`min-h-[40px] px-2 rounded-xl text-xs font-bold inline-flex items-center justify-center space-x-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'gameday'
                  ? 'bg-[#0284C7] text-white shadow'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Calendar size={14} />
              <span>GameDay</span>
            </button>
          </div>
        </div>

        {/* TAB 1: SCORES LIVE */}
        {activeTab === 'scores' && (
          <>
            <div className="p-3.5 border-b border-zinc-800/80 space-y-2.5 bg-[#141416] flex-shrink-0">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search size={14} className="absolute left-3 top-3 text-zinc-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Rechercher équipe ou ligue..."
                    className="w-full min-h-[40px] bg-zinc-900 border border-zinc-700/80 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-zinc-400 focus:border-[#38BDF8] outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllStates((prev) => !prev)}
                  className={`min-h-[40px] px-2.5 py-2 rounded-xl text-[11px] font-bold border whitespace-nowrap transition-colors ${
                    showAllStates
                      ? 'bg-[#38BDF8]/20 border-[#38BDF8] text-[#38BDF8]'
                      : 'bg-zinc-900 border-zinc-700 text-zinc-300'
                  }`}
                >
                  {showAllStates ? 'Tout voir' : 'Direct uniquement'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center space-x-1.5 overflow-x-auto scrollbar-none pb-0.5">
                  {SPORT_FILTERS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSportFilter(sp)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap border transition-colors ${
                        sportFilter === sp
                          ? 'bg-[#0284C7] border-[#38BDF8]/70 text-white'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      {sp === 'Tous' ? 'Tous' : formatSportWithEmoji(sp)}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('streaming')}
                  className="min-h-[34px] px-2.5 rounded-lg bg-sky-500/15 border border-sky-400/40 text-[#7DD3FC] text-[11px] font-bold inline-flex items-center space-x-1 whitespace-nowrap shrink-0"
                >
                  <Tv size={12} />
                  <span>Lecteur TV</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-y-contain p-3.5 space-y-2.5">
              {showCenterSkeleton ? (
                <LiveCenterSkeleton tab="scores" />
              ) : filteredMatches.length === 0 ? (
                <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-6 text-center space-y-2">
                  <Radio size={28} className="mx-auto text-zinc-500" />
                  <p className="text-xs font-bold text-white">
                    Aucun match en direct trouvé pour le moment
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    Consultez les matchs à venir ou basculez vers l’onglet TV &amp; Streaming.
                  </p>
                  {!showAllStates && liveFeed.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAllStates(true)}
                      className="mt-1 min-h-[40px] px-3 py-1.5 rounded-xl bg-zinc-800 border border-zinc-700 text-[#38BDF8] text-[11px] font-bold"
                    >
                      Afficher aussi à venir &amp; terminés ({liveFeed.length})
                    </button>
                  )}
                </div>
              ) : (
                filteredMatches.map((item) => (
                  <div
                    key={`${item.sport}-${item.id}`}
                    className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <div className="flex items-center space-x-1.5 min-w-0">
                        <LeagueLogo leagueName={item.league} sport={item.sport} size="w-5 h-5" />
                        <span className="text-zinc-300 font-semibold truncate">{item.league}</span>
                      </div>

                      {item.isHalfTime ? (
                        <span className="bg-amber-500/20 border border-amber-500/50 text-amber-300 font-black px-2 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0">
                          <PauseCircle size={10} />
                          <span>Half-time</span>
                        </span>
                      ) : item.state === 'in' ? (
                        <span className="bg-[#0EA5E9]/20 border border-[#38BDF8]/50 text-[#38BDF8] font-black px-2 py-0.5 rounded-md inline-flex items-center space-x-1 flex-shrink-0 tabular-nums">
                          <span>{item.clock || 'EN DIRECT'}</span>
                        </span>
                      ) : item.state === 'post' ? (
                        <span className="bg-zinc-800 border border-zinc-700 text-zinc-300 font-bold px-2 py-0.5 rounded-md flex-shrink-0">
                          Terminé
                        </span>
                      ) : (
                        <span className="bg-zinc-800 border border-zinc-700 text-[#7DD3FC] font-bold px-2 py-0.5 rounded-md flex-shrink-0 tabular-nums">
                          {item.clock || 'À venir'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center space-x-2 w-[38%] min-w-0">
                        <TeamLogo teamName={item.homeTeam} size="w-7 h-7" />
                        <span className="text-xs font-bold text-white truncate">{item.homeTeam}</span>
                      </div>

                      <div className="px-2.5 py-1 rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-black text-white tabular-nums flex-shrink-0">
                        {item.state === 'pre' ? 'vs' : item.score}
                      </div>

                      <div className="flex items-center justify-end space-x-2 w-[38%] min-w-0">
                        <span className="text-xs font-bold text-white truncate text-right">
                          {item.awayTeam}
                        </span>
                        <TeamLogo teamName={item.awayTeam} size="w-7 h-7" />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {/* TAB 2: TV & STREAMING (Easy Xtream Football engine) */}
        {activeTab === 'streaming' && (
          <div className="flex-1 overflow-y-auto overscroll-y-contain p-3.5 space-y-4">
            {activeChannel && (
              <LiveStreamPlayer
                streamUrl={activeChannel.streamUrl}
                title={activeChannel.name}
                subtitle={`${activeChannel.groupTitle} · ${activeChannel.sportTag}`}
                qualityBadge={activeChannel.quality}
                epgTitle={activeEpgTitle}
                onClose={() => setActiveChannel(null)}
              />
            )}

            {/* Source Connector Panel */}
            <section className="bg-zinc-900/75 border border-zinc-800 rounded-2xl p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="text-xs font-black text-white">
                    Ajouter votre source TV / Flux Sport
                  </h4>
                  <p className="text-[11px] text-zinc-400">
                    Connectez vos liens légaux (.m3u8, M3U, Xtream) · Stockage local uniquement
                  </p>
                </div>

                {streamChannels.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSavedStreams}
                    className="min-h-[36px] px-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-red-400 text-[11px] font-bold inline-flex items-center space-x-1 shrink-0"
                  >
                    <Trash2 size={12} />
                    <span>Vider</span>
                  </button>
                )}
              </div>

              {/* Source Mode Pills */}
              <div className="grid grid-cols-3 gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setSourceMode('direct');
                    setStreamError(null);
                  }}
                  className={`min-h-[38px] px-2 rounded-lg text-[11px] font-bold whitespace-nowrap ${
                    sourceMode === 'direct'
                      ? 'bg-[#0284C7] text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Flux .m3u8 / .mp4
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSourceMode('m3u');
                    setStreamError(null);
                  }}
                  className={`min-h-[38px] px-2 rounded-lg text-[11px] font-bold whitespace-nowrap ${
                    sourceMode === 'm3u'
                      ? 'bg-[#0284C7] text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Playlist M3U
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSourceMode('xtream');
                    setStreamError(null);
                  }}
                  className={`min-h-[38px] px-2 rounded-lg text-[11px] font-bold whitespace-nowrap ${
                    sourceMode === 'xtream'
                      ? 'bg-[#0284C7] text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Xtream Codes
                </button>
              </div>

              {/* Sports-only toggle */}
              <label className="flex items-center justify-between gap-2 text-[11px] text-zinc-300 cursor-pointer">
                <span>Filtrer automatiquement les chaînes Football &amp; Sports</span>
                <input
                  type="checkbox"
                  checked={sources.sportsOnly}
                  onChange={(e) => {
                    const next = { ...sources, sportsOnly: e.target.checked };
                    persistSourcesUpdate(next);
                  }}
                  className="w-4 h-4 accent-[#0284C7]"
                />
              </label>

              {sourceMode === 'direct' && (
                <form onSubmit={handleAddDirectStream} className="space-y-2">
                  <input
                    type="text"
                    value={directName}
                    onChange={(e) => setDirectName(e.target.value)}
                    placeholder="Nom de la chaîne (ex: Chaîne Officielle Club)"
                    className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white placeholder-zinc-500 focus:border-[#38BDF8] outline-none"
                  />
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      value={directUrl}
                      onChange={(e) => setDirectUrl(e.target.value)}
                      placeholder="https://.../stream.m3u8"
                      className="flex-1 min-h-[44px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white placeholder-zinc-500 focus:border-[#38BDF8] outline-none"
                    />
                    <button
                      type="submit"
                      className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white text-xs font-black inline-flex items-center justify-center space-x-1.5 whitespace-nowrap shrink-0"
                    >
                      <Play size={14} />
                      <span>Lire le flux</span>
                    </button>
                  </div>
                </form>
              )}

              {sourceMode === 'm3u' && (
                <form onSubmit={handleLoadM3uUrl} className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      value={m3uUrlInput}
                      onChange={(e) => setM3uUrlInput(e.target.value)}
                      placeholder="https://.../playlist.m3u"
                      className="flex-1 min-h-[44px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white placeholder-zinc-500 focus:border-[#38BDF8] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isConnectingStream}
                      className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#38BDF8] disabled:opacity-50 text-white text-xs font-black inline-flex items-center justify-center space-x-1.5 whitespace-nowrap shrink-0"
                    >
                      <Link2 size={14} />
                      <span>{isConnectingStream ? 'Chargement...' : 'Importer URL'}</span>
                    </button>
                  </div>

                  <label className="min-h-[44px] px-3 rounded-xl bg-zinc-950 border border-dashed border-zinc-700 hover:border-[#38BDF8] text-xs font-semibold text-zinc-300 flex items-center justify-center space-x-2 cursor-pointer transition-colors">
                    <Upload size={14} className="text-[#38BDF8]" />
                    <span>Ou importer un fichier .m3u / .m3u8 depuis l’appareil</span>
                    <input
                      type="file"
                      accept=".m3u,.m3u8,text/plain"
                      onChange={handleM3uFileUpload}
                      className="hidden"
                    />
                  </label>
                </form>
              )}

              {sourceMode === 'xtream' && (
                <form onSubmit={handleConnectXtream} className="space-y-2.5">
                  <input
                    type="url"
                    value={xtreamServer}
                    onChange={(e) => setXtreamServer(e.target.value)}
                    placeholder="URL Serveur (ex: http://serveur.exemple:8080)"
                    className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white placeholder-zinc-500 focus:border-[#38BDF8] outline-none"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={xtreamUser}
                      onChange={(e) => setXtreamUser(e.target.value)}
                      placeholder="Identifiant Xtream"
                      className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white placeholder-zinc-500 focus:border-[#38BDF8] outline-none"
                    />
                    <input
                      type="password"
                      value={xtreamPass}
                      onChange={(e) => setXtreamPass(e.target.value)}
                      placeholder="Mot de passe Xtream"
                      className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white placeholder-zinc-500 focus:border-[#38BDF8] outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <label className="flex items-center space-x-2 text-[11px] text-zinc-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rememberXtreamLocally}
                        onChange={(e) => setRememberXtreamLocally(e.target.checked)}
                        className="w-3.5 h-3.5 accent-[#0284C7]"
                      />
                      <span className="inline-flex items-center space-x-1">
                        <Lock size={11} />
                        <span>Mémoriser sur cet appareil</span>
                      </span>
                    </label>
                    <button
                      type="submit"
                      disabled={isConnectingStream}
                      className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#38BDF8] disabled:opacity-50 text-white text-xs font-black inline-flex items-center justify-center space-x-1.5 whitespace-nowrap"
                    >
                      <Tv size={14} />
                      <span>{isConnectingStream ? 'Connexion...' : 'Connecter Xtream'}</span>
                    </button>
                  </div>
                </form>
              )}

              {streamError && (
                <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2">
                  {streamError}
                </p>
              )}
            </section>

            {/* Channel Browser */}
            {showCenterSkeleton ? (
              <LiveCenterSkeleton tab="streaming" />
            ) : (
              <>
            {streamChannels.length > 0 && (
              <section className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search size={14} className="absolute left-3 top-3 text-zinc-400" />
                    <input
                      type="text"
                      value={channelSearch}
                      onChange={(e) => setChannelSearch(e.target.value)}
                      placeholder="Rechercher une chaîne sport..."
                      className="w-full min-h-[40px] bg-zinc-900 border border-zinc-800 rounded-xl pl-8 pr-3 text-xs text-white placeholder-zinc-500 focus:border-[#38BDF8] outline-none"
                    />
                  </div>
                  <span className="text-[11px] text-zinc-400 font-bold tabular-nums shrink-0">
                    {filteredChannels.length} chaîne{filteredChannels.length > 1 ? 's' : ''}
                  </span>
                </div>

                {channelGroups.length > 2 && (
                  <div className="flex items-center space-x-1.5 overflow-x-auto scrollbar-none pb-0.5">
                    {channelGroups.map((grp) => (
                      <button
                        key={grp}
                        type="button"
                        onClick={() => setSelectedCategory(grp)}
                        className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold whitespace-nowrap border transition-colors ${
                          selectedCategory === grp
                            ? 'bg-[#0284C7] border-[#38BDF8]/60 text-white'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        {grp}
                      </button>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  {filteredChannels.slice(0, 120).map((ch) => {
                    const isActive = activeChannel?.id === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setActiveChannel(ch)}
                        className={`w-full min-h-[54px] text-left rounded-2xl p-3 border flex items-center justify-between gap-3 transition-colors ${
                          isActive
                            ? 'bg-[#0284C7]/15 border-[#38BDF8]'
                            : 'bg-zinc-900/90 border-zinc-800 hover:border-zinc-700'
                        }`}
                      >
                        <div className="flex items-center space-x-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center overflow-hidden shrink-0">
                            {ch.logoUrl ? (
                              <img
                                src={ch.logoUrl}
                                alt={ch.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-contain p-1"
                              />
                            ) : (
                              <Tv size={16} className="text-[#38BDF8]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center space-x-1.5">
                              <p className="text-xs font-bold text-white truncate">{ch.name}</p>
                              {ch.quality && (
                                <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-[#7DD3FC] text-[9px] font-black shrink-0">
                                  {ch.quality}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-zinc-400 truncate">
                              {ch.sportTag} · {ch.groupTitle}
                            </p>
                          </div>
                        </div>

                        <span className="min-h-[34px] px-3 rounded-xl bg-[#0284C7] text-white text-[11px] font-black inline-flex items-center space-x-1 whitespace-nowrap shrink-0">
                          <Play size={12} />
                          <span>{isActive ? 'En cours' : 'Lire'}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {streamChannels.length === 0 && !activeChannel && (
              <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-5 text-center space-y-2">
                <FolderOpen size={26} className="mx-auto text-zinc-500" />
                <p className="text-xs font-bold text-white">Aucune source vidéo connectée</p>
                <p className="text-[11px] text-zinc-400 max-w-md mx-auto leading-relaxed">
                  Collez un lien direct <span className="text-zinc-200 font-semibold">.m3u8</span>,
                  importez votre playlist <span className="text-zinc-200 font-semibold">M3U</span>{' '}
                  ou connectez votre serveur{' '}
                  <span className="text-zinc-200 font-semibold">Xtream Codes</span> ci-dessus pour
                  regarder vos matchs en direct dans WeScore.
                </p>
              </div>
            )}
              </>
            )}
          </div>
        )}

        {/* TAB 3: GAMEDAY (.ics countdowns) */}
        {activeTab === 'gameday' && (
          <div className="flex-1 overflow-y-auto overscroll-y-contain p-3.5 space-y-4">
            <section className="bg-zinc-900/75 border border-zinc-800 rounded-2xl p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-black text-white">
                    Calendrier Équipes &amp; Coup d&apos;envoi (.ics)
                  </h4>
                  <p className="text-[11px] text-zinc-400">
                    Suivi GameDay avec compte à rebours en direct des prochains matchs
                  </p>
                </div>
                {calendars.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleRefreshCalendars()}
                    disabled={isLoadingIcs}
                    className="min-h-[36px] px-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-200 text-[11px] font-bold inline-flex items-center space-x-1 shrink-0"
                  >
                    <RefreshCw size={12} className={isLoadingIcs ? 'animate-spin text-[#38BDF8]' : ''} />
                    <span>Actualiser</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIcsInputMode('url')}
                  className={`min-h-[36px] rounded-lg text-[11px] font-bold ${
                    icsInputMode === 'url' ? 'bg-[#0284C7] text-white' : 'text-zinc-400'
                  }`}
                >
                  Lien calendrier (.ics)
                </button>
                <button
                  type="button"
                  onClick={() => setIcsInputMode('paste')}
                  className={`min-h-[36px] rounded-lg text-[11px] font-bold ${
                    icsInputMode === 'paste' ? 'bg-[#0284C7] text-white' : 'text-zinc-400'
                  }`}
                >
                  Coller contenu .ics
                </button>
              </div>

              <form onSubmit={handleAddGameDayCalendar} className="space-y-2">
                <input
                  type="text"
                  value={icsTeamLabel}
                  onChange={(e) => setIcsTeamLabel(e.target.value)}
                  placeholder="Nom de l'équipe ou ligue (ex: Real Madrid, LDC)"
                  className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white placeholder-zinc-500 focus:border-[#38BDF8] outline-none"
                />

                {icsInputMode === 'url' ? (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      value={icsUrlInput}
                      onChange={(e) => setIcsUrlInput(e.target.value)}
                      placeholder="https://.../calendrier-matchs.ics"
                      className="flex-1 min-h-[44px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white placeholder-zinc-500 focus:border-[#38BDF8] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isLoadingIcs}
                      className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#38BDF8] disabled:opacity-50 text-white text-xs font-black inline-flex items-center justify-center space-x-1.5 whitespace-nowrap"
                    >
                      <Plus size={14} />
                      <span>{isLoadingIcs ? 'Ajout...' : 'Ajouter'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <textarea
                      rows={3}
                      value={icsRawInput}
                      onChange={(e) => setIcsRawInput(e.target.value)}
                      placeholder="BEGIN:VCALENDAR..."
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white placeholder-zinc-500 focus:border-[#38BDF8] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isLoadingIcs}
                      className="w-full min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#38BDF8] disabled:opacity-50 text-white text-xs font-black inline-flex items-center justify-center space-x-1.5"
                    >
                      <Plus size={14} />
                      <span>{isLoadingIcs ? 'Analyse...' : 'Analyser le calendrier'}</span>
                    </button>
                  </div>
                )}
              </form>

              {icsError && (
                <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2">
                  {icsError}
                </p>
              )}

              {calendars.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {calendars.map((cal) => (
                    <span
                      key={cal.id}
                      className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-xl bg-zinc-950 border border-zinc-800 text-[11px] font-semibold text-zinc-200"
                    >
                      <span>{cal.teamLabel}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteCalendar(cal.id)}
                        aria-label={`Supprimer ${cal.teamLabel}`}
                        className="text-zinc-500 hover:text-red-400"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* GameDay Events List */}
            {showCenterSkeleton ? (
              <LiveCenterSkeleton tab="gameday" />
            ) : allGameDayEvents.length === 0 ? (
              <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 text-center space-y-2">
                <Calendar size={26} className="mx-auto text-zinc-500" />
                <p className="text-xs font-bold text-white">Aucun calendrier suivi</p>
                <p className="text-[11px] text-zinc-400">
                  Ajoutez un fichier ou lien <span className="text-zinc-200 font-semibold">.ics</span>{' '}
                  pour afficher les prochains coups d&apos;envoi et matchs en cours.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {allGameDayEvents.map((ev) => {
                  const dateLabel = new Date(ev.startMs).toLocaleString('fr-FR', {
                    weekday: 'short',
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <div
                      key={ev.id}
                      className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#7DD3FC] truncate">
                          {ev.teamLabel || 'Calendrier Sport'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black tabular-nums shrink-0 ${
                            ev.status === 'live'
                              ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300'
                              : ev.status === 'upcoming'
                              ? 'bg-[#0EA5E9]/20 border border-[#38BDF8]/50 text-[#38BDF8]'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {ev.countdownLabel}
                        </span>
                      </div>

                      <p className="text-xs font-bold text-white">{ev.title}</p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-400 tabular-nums">
                        <span className="inline-flex items-center space-x-1">
                          <Clock size={11} />
                          <span>{dateLabel}</span>
                        </span>
                        {ev.location && <span className="truncate">· {ev.location}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Footer CTA */}
        <div className="p-3.5 border-t border-zinc-800 bg-[#18181B] flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white text-xs font-black flex items-center justify-center space-x-1.5 shadow-lg shadow-[#0EA5E9]/25 hover:opacity-95 transition-opacity"
          >
            <span>Fermer</span>
          </button>
        </div>
      </motion.div>
    </div>,
    document.body
  );
}
