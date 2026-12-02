import { useEffect, useState } from 'react';
import { Match, SportType } from '../types';

export interface LiveFeedMatch {
  id: string;
  sport: SportType;
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: string;
  awayScore: string;
  score: string;
  clock: string;
  state: 'pre' | 'in' | 'post';
  isHalfTime: boolean;
  statusDetail: string;
  startDateIso?: string;
  besoccerUrl: string;
}

export type MatchTimingPhase = 'prematch' | 'live' | 'halftime' | 'finished';

export interface MatchTimingState {
  phase: MatchTimingPhase;
  isLiveNow: boolean;
  isHalfTime: boolean;
  isFinished: boolean;
  displayClock: string;
  liveScore: string | null;
  matchedFeed: LiveFeedMatch | null;
}

const ESPN_LIVE_FEEDS: Array<{ url: string; sport: SportType }> = [
  { url: 'https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard', sport: 'Football' },
  { url: 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard', sport: 'Basketball' },
  { url: 'https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard', sport: 'Hockey sur glace' },
  { url: 'https://site.api.espn.com/apis/site/v2/sports/rugby/all/scoreboard', sport: 'Rugby' },
];

export function parseMatchTargetMs(dateStr?: string, timeStr?: string): number | null {
  if (!dateStr || !timeStr) return null;

  let y = 0;
  let m = 0;
  let d = 0;

  const isoMatch = dateStr.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const frMatch = dateStr.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);

  if (isoMatch) {
    y = Number(isoMatch[1]);
    m = Number(isoMatch[2]);
    d = Number(isoMatch[3]);
  } else if (frMatch) {
    d = Number(frMatch[1]);
    m = Number(frMatch[2]);
    y = Number(frMatch[3]);
  } else {
    return null;
  }

  const timeMatch = timeStr.trim().match(/^(\d{1,2})\s*[:hH]\s*(\d{2})(?:\s*[:]\s*(\d{2}))?$/);
  if (!timeMatch) return null;

  const hh = Number(timeMatch[1]);
  const mm = Number(timeMatch[2]);
  const ss = timeMatch[3] ? Number(timeMatch[3]) : 0;

  if (
    !Number.isFinite(y) ||
    !Number.isFinite(m) ||
    !Number.isFinite(d) ||
    !Number.isFinite(hh) ||
    !Number.isFinite(mm) ||
    hh > 23 ||
    mm > 59
  ) {
    return null;
  }

  const target = new Date(y, m - 1, d, hh, mm, ss, 0).getTime();
  return Number.isNaN(target) ? null : target;
}

export function getBeSoccerLiveUrl(team1?: string, team2?: string): string {
  if (team1 && team2) {
    return `https://fr.besoccer.com/recherche?q=${encodeURIComponent(`${team1} ${team2}`)}`;
  }
  return 'https://fr.besoccer.com/en-direct';
}

function normalizeTeamName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(fc|cf|sc|ac|as|us|ss|rc|cd|ud|sd|afc|bfc|kv|sv|vfl|vfb|rb|bk|if|ik|fk|sk|ok)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function teamsRoughlyMatch(a: string, b: string): boolean {
  const na = normalizeTeamName(a);
  const nb = normalizeTeamName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 4 && nb.includes(na)) return true;
  if (nb.length >= 4 && na.includes(nb)) return true;

  const tokensA = na.split(' ').filter((t) => t.length >= 3);
  const tokensB = nb.split(' ').filter((t) => t.length >= 3);
  if (tokensA.length === 0 || tokensB.length === 0) return false;

  return tokensA.some((ta) => tokensB.some((tb) => ta === tb));
}

export function findMatchingLiveFeed(
  match: Pick<Match, 'team1' | 'team2'>,
  liveFeed: LiveFeedMatch[]
): LiveFeedMatch | null {
  if (!liveFeed || liveFeed.length === 0) return null;

  for (const item of liveFeed) {
    const directOrder =
      teamsRoughlyMatch(match.team1, item.homeTeam) &&
      teamsRoughlyMatch(match.team2, item.awayTeam);
    const reverseOrder =
      teamsRoughlyMatch(match.team1, item.awayTeam) &&
      teamsRoughlyMatch(match.team2, item.homeTeam);

    if (directOrder || reverseOrder) {
      return item;
    }
  }
  return null;
}

export function computeMatchTimingState(
  match: Pick<Match, 'date' | 'time' | 'status' | 'isLive' | 'isPreMatch' | 'sport' | 'team1' | 'team2' | 'resolvedDate' | 'resolvedTime'>,
  nowMs: number,
  liveFeed?: LiveFeedMatch[]
): MatchTimingState {
  const matchedFeed = liveFeed ? findMatchingLiveFeed(match, liveFeed) : null;
  const isDbFinished = match.status === 'won' || match.status === 'lost';

  if (isDbFinished) {
    const finishedClock =
      match.resolvedDate && match.resolvedTime
        ? `${match.resolvedDate} • ${match.resolvedTime}`
        : match.time;
    return {
      phase: 'finished',
      isLiveNow: false,
      isHalfTime: false,
      isFinished: true,
      displayClock: finishedClock,
      liveScore: matchedFeed ? matchedFeed.score : null,
      matchedFeed,
    };
  }

  // If external BeSoccer/Live feed has real-time match status, prioritize it cleanly
  if (matchedFeed) {
    if (matchedFeed.isHalfTime) {
      return {
        phase: 'halftime',
        isLiveNow: true,
        isHalfTime: true,
        isFinished: false,
        displayClock: 'Half-time',
        liveScore: matchedFeed.score,
        matchedFeed,
      };
    }

    if (matchedFeed.state === 'in') {
      return {
        phase: 'live',
        isLiveNow: true,
        isHalfTime: false,
        isFinished: false,
        displayClock: matchedFeed.clock || 'En direct',
        liveScore: matchedFeed.score,
        matchedFeed,
      };
    }

    if (matchedFeed.state === 'post') {
      return {
        phase: 'finished',
        isLiveNow: false,
        isHalfTime: false,
        isFinished: true,
        displayClock: 'Terminé',
        liveScore: matchedFeed.score,
        matchedFeed,
      };
    }
  }

  // Deterministic live clock calculation from kickoff date/time
  const targetMs = parseMatchTargetMs(match.date, match.time);
  if (targetMs === null) {
    return {
      phase: match.isLive ? 'live' : 'prematch',
      isLiveNow: Boolean(match.isLive),
      isHalfTime: false,
      isFinished: false,
      displayClock: match.isLive ? 'En cours' : match.time,
      liveScore: null,
      matchedFeed,
    };
  }

  const diffMs = targetMs - nowMs;

  // Before kickoff & not manually forced live -> ticking countdown
  if (diffMs > 0 && !match.isLive) {
    const totalSec = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const minutes = Math.floor((totalSec % 3600) / 60);
    const seconds = totalSec % 60;
    const pad = (n: number) => String(n).padStart(2, '0');

    let countdownLabel = `${pad(minutes)}:${pad(seconds)}`;
    if (days > 0) {
      countdownLabel = `${days}j ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
    } else if (hours > 0) {
      countdownLabel = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
    }

    return {
      phase: 'prematch',
      isLiveNow: false,
      isHalfTime: false,
      isFinished: false,
      displayClock: countdownLabel,
      liveScore: null,
      matchedFeed,
    };
  }

  // Countdown reached 0 OR manually live -> Match is EN DIRECT, calculate elapsed live time!
  if (diffMs > 0 && match.isLive) {
    // Admin forced live before scheduled time -> show running from 1'
    return {
      phase: 'live',
      isLiveNow: true,
      isHalfTime: false,
      isFinished: false,
      displayClock: "1'",
      liveScore: null,
      matchedFeed,
    };
  }

  const elapsedSec = Math.max(0, Math.floor((nowMs - targetMs) / 1000));
  const elapsedMin = Math.floor(elapsedSec / 60);
  const isSoccerLike =
    match.sport === 'Football' || match.sport === 'Futsal';

  if (isSoccerLike) {
    // 1st Half: 0..44 min -> live timer 1' .. 45'
    if (elapsedMin < 45) {
      const displayMin = elapsedMin + 1;
      return {
        phase: 'live',
        isLiveNow: true,
        isHalfTime: false,
        isFinished: false,
        displayClock: `${displayMin}'`,
        liveScore: null,
        matchedFeed,
      };
    }

    // Halftime break: 45..59 min -> Timer STOPS at Half-time!
    if (elapsedMin < 60) {
      return {
        phase: 'halftime',
        isLiveNow: true,
        isHalfTime: true,
        isFinished: false,
        displayClock: 'Half-time',
        liveScore: null,
        matchedFeed,
      };
    }

    // 2nd Half: 60..104 min -> 46' .. 90'
    if (elapsedMin < 105) {
      const secondHalfMin = elapsedMin - 15;
      return {
        phase: 'live',
        isLiveNow: true,
        isHalfTime: false,
        isFinished: false,
        displayClock: `${secondHalfMin}'`,
        liveScore: null,
        matchedFeed,
      };
    }

    // Stoppage time 90+'
    return {
      phase: 'live',
      isLiveNow: true,
      isHalfTime: false,
      isFinished: false,
      displayClock: "90+'",
      liveScore: null,
      matchedFeed,
    };
  }

  // Other team sports (Basketball, Rugby, Handball, Hockey, etc.)
  if (elapsedMin < 40) {
    return {
      phase: 'live',
      isLiveNow: true,
      isHalfTime: false,
      isFinished: false,
      displayClock: `${elapsedMin + 1}'`,
      liveScore: null,
      matchedFeed,
    };
  }
  if (elapsedMin < 55) {
    return {
      phase: 'halftime',
      isLiveNow: true,
      isHalfTime: true,
      isFinished: false,
      displayClock: 'Half-time',
      liveScore: null,
      matchedFeed,
    };
  }
  return {
    phase: 'live',
    isLiveNow: true,
    isHalfTime: false,
    isFinished: false,
    displayClock: `${Math.min(90, elapsedMin - 15)}'`,
    liveScore: null,
    matchedFeed,
  };
}

// Singleton live scoreboard store
let cachedLiveFeed: LiveFeedMatch[] = [];
let lastFetchAt = 0;
let inflightPromise: Promise<LiveFeedMatch[]> | null = null;
const feedListeners = new Set<(items: LiveFeedMatch[]) => void>();

function parseEspnEvents(data: unknown, sport: SportType): LiveFeedMatch[] {
  const payload = data as {
    events?: Array<{
      id?: string;
      date?: string;
      status?: {
        displayClock?: string;
        type?: {
          name?: string;
          state?: string;
          description?: string;
          detail?: string;
          shortDetail?: string;
        };
      };
      competitions?: Array<{
        league?: { name?: string; abbreviation?: string };
        competitors?: Array<{
          homeAway?: string;
          score?: string;
          team?: { displayName?: string; shortDisplayName?: string; name?: string };
        }>;
      }>;
    }>;
  };

  if (!payload?.events || !Array.isArray(payload.events)) return [];

  const results: LiveFeedMatch[] = [];

  for (const ev of payload.events) {
    const comp = ev.competitions?.[0];
    const competitors = comp?.competitors || [];
    const home = competitors.find((c) => c.homeAway === 'home') || competitors[0];
    const away = competitors.find((c) => c.homeAway === 'away') || competitors[1];
    if (!home || !away) continue;

    const homeTeam = home.team?.shortDisplayName || home.team?.displayName || home.team?.name || '';
    const awayTeam = away.team?.shortDisplayName || away.team?.displayName || away.team?.name || '';
    if (!homeTeam || !awayTeam) continue;

    const statusType = ev.status?.type;
    const rawState = statusType?.state;
    const state: 'pre' | 'in' | 'post' =
      rawState === 'in' ? 'in' : rawState === 'post' ? 'post' : 'pre';

    const statusName = (statusType?.name || '').toUpperCase();
    const shortDetail = (statusType?.shortDetail || '').trim();
    const detail = (statusType?.detail || '').trim();

    const isHalfTime =
      statusName.includes('HALFTIME') ||
      shortDetail.toUpperCase() === 'HT' ||
      detail.toLowerCase().includes('halftime') ||
      detail.toLowerCase().includes('mi-temps');

    const clock = isHalfTime
      ? 'Half-time'
      : shortDetail || ev.status?.displayClock || detail || '';

    const homeScore = home.score ?? '0';
    const awayScore = away.score ?? '0';

    results.push({
      id: ev.id || `${homeTeam}-${awayTeam}`,
      sport,
      league: comp?.league?.name || comp?.league?.abbreviation || sport,
      homeTeam,
      awayTeam,
      homeScore,
      awayScore,
      score: `${homeScore}-${awayScore}`,
      clock,
      state,
      isHalfTime,
      statusDetail: detail || shortDetail || statusType?.description || '',
      startDateIso: ev.date,
      besoccerUrl: getBeSoccerLiveUrl(homeTeam, awayTeam),
    });
  }

  return results;
}

export async function refreshLiveFeed(force = false): Promise<LiveFeedMatch[]> {
  const now = Date.now();
  if (!force && cachedLiveFeed.length > 0 && now - lastFetchAt < 18000) {
    return cachedLiveFeed;
  }
  if (inflightPromise) return inflightPromise;

  inflightPromise = (async () => {
    try {
      const responses = await Promise.allSettled(
        ESPN_LIVE_FEEDS.map(async (feed) => {
          const controller = new AbortController();
          const tid = setTimeout(() => controller.abort(), 7000);
          try {
            const res = await fetch(feed.url, { signal: controller.signal });
            if (!res.ok) return [];
            const json = await res.json();
            return parseEspnEvents(json, feed.sport);
          } finally {
            clearTimeout(tid);
          }
        })
      );

      const combined: LiveFeedMatch[] = [];
      responses.forEach((r) => {
        if (r.status === 'fulfilled') {
          combined.push(...r.value);
        }
      });

      if (combined.length > 0 || cachedLiveFeed.length === 0) {
        cachedLiveFeed = combined;
        lastFetchAt = Date.now();
        feedListeners.forEach((cb) => cb(cachedLiveFeed));
      }
      return cachedLiveFeed;
    } catch {
      return cachedLiveFeed;
    } finally {
      inflightPromise = null;
    }
  })();

  return inflightPromise;
}

export function useLiveMatchFeed(enabled = true): {
  liveFeed: LiveFeedMatch[];
  isRefreshing: boolean;
  refresh: () => Promise<void>;
} {
  const [liveFeed, setLiveFeed] = useState<LiveFeedMatch[]>(cachedLiveFeed);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    feedListeners.add(setLiveFeed);
    void refreshLiveFeed(false);

    const interval = setInterval(() => {
      void refreshLiveFeed(true);
    }, 30000);

    return () => {
      feedListeners.delete(setLiveFeed);
      clearInterval(interval);
    };
  }, [enabled]);

  const refresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshLiveFeed(true);
    } finally {
      setIsRefreshing(false);
    }
  };

  return { liveFeed, isRefreshing, refresh };
}
