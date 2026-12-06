import { useEffect, useState } from 'react';
import { LiveMatchEventsSummary, Match, SportType } from '../types';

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
  yellowHome?: number;
  yellowAway?: number;
  redHome?: number;
  redAway?: number;
  subCountHome?: number;
  subCountAway?: number;
  latestSub?: string;
  hasVar?: boolean;
  varLabel?: string;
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
  homeYellow: number;
  awayYellow: number;
  homeRed: number;
  awayRed: number;
  subCountHome: number;
  subCountAway: number;
  latestSub?: string;
  hasVar: boolean;
  varLabel?: string;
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

const normalizedTeamCache = new Map<string, string>();

function normalizeTeamName(name: string): string {
  const cached = normalizedTeamCache.get(name);
  if (cached !== undefined) return cached;
  const normalized = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(fc|cf|sc|ac|as|us|ss|rc|cd|ud|sd|afc|bfc|kv|sv|vfl|vfb|rb|bk|if|ik|fk|sk|ok)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (normalizedTeamCache.size > 2500) {
    normalizedTeamCache.clear();
  }
  normalizedTeamCache.set(name, normalized);
  return normalized;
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

const feedMatchLookupCache = new WeakMap<
  LiveFeedMatch[],
  Map<string, { item: LiveFeedMatch; reversed: boolean } | null>
>();

function findMatchingLiveFeedWithOrder(
  match: Pick<Match, 'team1' | 'team2'>,
  liveFeed: LiveFeedMatch[]
): { item: LiveFeedMatch; reversed: boolean } | null {
  if (!liveFeed || liveFeed.length === 0) return null;

  let perFeedMap = feedMatchLookupCache.get(liveFeed);
  if (!perFeedMap) {
    perFeedMap = new Map();
    feedMatchLookupCache.set(liveFeed, perFeedMap);
  }

  const lookupKey = `${match.team1}::${match.team2}`;
  if (perFeedMap.has(lookupKey)) {
    return perFeedMap.get(lookupKey) || null;
  }

  let matched: { item: LiveFeedMatch; reversed: boolean } | null = null;
  for (const item of liveFeed) {
    const directOrder =
      teamsRoughlyMatch(match.team1, item.homeTeam) &&
      teamsRoughlyMatch(match.team2, item.awayTeam);
    if (directOrder) {
      matched = { item, reversed: false };
      break;
    }

    const reverseOrder =
      teamsRoughlyMatch(match.team1, item.awayTeam) &&
      teamsRoughlyMatch(match.team2, item.homeTeam);
    if (reverseOrder) {
      matched = { item, reversed: true };
      break;
    }
  }

  perFeedMap.set(lookupKey, matched);
  return matched;
}

export function findMatchingLiveFeed(
  match: Pick<Match, 'team1' | 'team2'>,
  liveFeed: LiveFeedMatch[]
): LiveFeedMatch | null {
  return findMatchingLiveFeedWithOrder(match, liveFeed)?.item || null;
}

function extractFeedEventStats(matched: { item: LiveFeedMatch; reversed: boolean } | null) {
  if (!matched) {
    return {
      homeYellow: 0,
      awayYellow: 0,
      homeRed: 0,
      awayRed: 0,
      subCountHome: 0,
      subCountAway: 0,
      latestSub: undefined as string | undefined,
      hasVar: false,
      varLabel: undefined as string | undefined,
    };
  }
  const { item, reversed } = matched;
  return {
    homeYellow: (reversed ? item.yellowAway : item.yellowHome) || 0,
    awayYellow: (reversed ? item.yellowHome : item.yellowAway) || 0,
    homeRed: (reversed ? item.redAway : item.redHome) || 0,
    awayRed: (reversed ? item.redHome : item.redAway) || 0,
    subCountHome: (reversed ? item.subCountAway : item.subCountHome) || 0,
    subCountAway: (reversed ? item.subCountHome : item.subCountAway) || 0,
    latestSub: item.latestSub,
    hasVar: Boolean(item.hasVar),
    varLabel: item.varLabel,
  };
}

export function computeMatchTimingState(
  match: Pick<Match, 'date' | 'time' | 'status' | 'isLive' | 'isPreMatch' | 'sport' | 'team1' | 'team2' | 'resolvedDate' | 'resolvedTime'>,
  nowMs: number,
  liveFeed?: LiveFeedMatch[]
): MatchTimingState {
  const matchedPair = liveFeed ? findMatchingLiveFeedWithOrder(match, liveFeed) : null;
  const matchedFeed = matchedPair?.item || null;
  const feedScore = matchedPair
    ? matchedPair.reversed
      ? `${matchedPair.item.awayScore}-${matchedPair.item.homeScore}`
      : matchedPair.item.score
    : null;
  const evStats = extractFeedEventStats(matchedPair);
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
      liveScore: feedScore,
      matchedFeed,
      ...evStats,
    };
  }

  // If external live feed has real-time match status, prioritize it cleanly
  if (matchedFeed) {
    if (matchedFeed.isHalfTime) {
      return {
        phase: 'halftime',
        isLiveNow: true,
        isHalfTime: true,
        isFinished: false,
        displayClock: 'Half-time',
        liveScore: feedScore,
        matchedFeed,
        ...evStats,
      };
    }

    if (matchedFeed.state === 'in') {
      return {
        phase: 'live',
        isLiveNow: true,
        isHalfTime: false,
        isFinished: false,
        displayClock: matchedFeed.clock || 'En direct',
        liveScore: feedScore,
        matchedFeed,
        ...evStats,
      };
    }

    if (matchedFeed.state === 'post') {
      return {
        phase: 'finished',
        isLiveNow: false,
        isHalfTime: false,
        isFinished: true,
        displayClock: 'Fin',
        liveScore: feedScore,
        matchedFeed,
        ...evStats,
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
      ...evStats,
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
      ...evStats,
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
      ...evStats,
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
        ...evStats,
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
        ...evStats,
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
        ...evStats,
      };
    }

    // Stoppage time 90+' (up to 114 min elapsed)
    if (elapsedMin < 115) {
      return {
        phase: 'live',
        isLiveNow: true,
        isHalfTime: false,
        isFinished: false,
        displayClock: "90+'",
        liveScore: null,
        matchedFeed,
        ...evStats,
      };
    }

    // Match finished (>= 115 min since kickoff) -> transition from EN DIRECT to Fin
    return {
      phase: 'finished',
      isLiveNow: false,
      isHalfTime: false,
      isFinished: true,
      displayClock: 'Fin',
      liveScore: null,
      matchedFeed,
      ...evStats,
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
      ...evStats,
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
      ...evStats,
    };
  }
  const fullDurationMin = match.sport === 'Basketball' ? 150 : 120;
  if (elapsedMin < fullDurationMin) {
    return {
      phase: 'live',
      isLiveNow: true,
      isHalfTime: false,
      isFinished: false,
      displayClock: `${Math.min(90, elapsedMin - 15)}'`,
      liveScore: null,
      matchedFeed,
      ...evStats,
    };
  }

  return {
    phase: 'finished',
    isLiveNow: false,
    isHalfTime: false,
    isFinished: true,
    displayClock: 'Fin',
    liveScore: null,
    matchedFeed,
    ...evStats,
  };
}

export function evaluateMatchScoreStatus(
  match: Pick<Match, 'prediction' | 'score'>,
  finalScore: string
): 'won' | 'lost' | null {
  const parts = finalScore.trim().match(/^(\d+)\s*[-:]\s*(\d+)$/);
  if (!parts) return null;
  const h = Number(parts[1]);
  const a = Number(parts[2]);
  if (!Number.isFinite(h) || !Number.isFinite(a)) return null;

  if (!match.prediction) {
    const cleanTarget = match.score.trim().replace(/\s+/g, '');
    return cleanTarget === `${h}-${a}` ? 'won' : 'lost';
  }

  const p = match.prediction.trim().toLowerCase();
  const total = h + a;
  if (p === 'v1') return h > a ? 'won' : 'lost';
  if (p === 'v2') return a > h ? 'won' : 'lost';
  if (p === '1x') return h >= a ? 'won' : 'lost';
  if (p === 'x2') return a >= h ? 'won' : 'lost';
  if (p === '12') return h !== a ? 'won' : 'lost';
  if (p === 'v1 & +1.5 buts') return h > a && total >= 2 ? 'won' : 'lost';
  if (p === 'v2 & +1.5 buts') return a > h && total >= 2 ? 'won' : 'lost';
  if (p === '+1.5 buts') return total >= 2 ? 'won' : 'lost';
  if (p === '+2.5 buts') return total >= 3 ? 'won' : 'lost';
  if (p === '-3.5 buts') return total <= 3 ? 'won' : 'lost';
  if (p.includes('deux marquent')) return h > 0 && a > 0 ? 'won' : 'lost';
  return null;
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
        details?: Array<{
          redCard?: boolean;
          yellowCard?: boolean;
          team?: { id?: string };
        }>;
        competitors?: Array<{
          id?: string;
          homeAway?: string;
          score?: string;
          team?: { id?: string; displayName?: string; shortDisplayName?: string; name?: string };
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

    const homeId = String(home.team?.id || home.id || '');
    const awayId = String(away.team?.id || away.id || '');

    let redHome = 0;
    let redAway = 0;
    let yellowHome = 0;
    let yellowAway = 0;
    for (const det of comp?.details || []) {
      const tid = String(det.team?.id || '');
      if (det.redCard) {
        if (tid && tid === homeId) redHome++;
        else if (tid && tid === awayId) redAway++;
      }
      if (det.yellowCard) {
        if (tid && tid === homeId) yellowHome++;
        else if (tid && tid === awayId) yellowAway++;
      }
    }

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
      redHome,
      redAway,
      yellowHome,
      yellowAway,
    });
  }

  return results;
}

function mergeEventSummariesIntoFeed(
  items: LiveFeedMatch[],
  summaries: Record<string, LiveMatchEventsSummary>
): LiveFeedMatch[] {
  return items.map((item) => {
    const s = summaries[item.id];
    if (!s) return item;
    return {
      ...item,
      yellowHome: Math.max(item.yellowHome || 0, s.yellowHome || 0),
      yellowAway: Math.max(item.yellowAway || 0, s.yellowAway || 0),
      redHome: Math.max(item.redHome || 0, s.redHome || 0),
      redAway: Math.max(item.redAway || 0, s.redAway || 0),
      subCountHome: s.subCountHome || 0,
      subCountAway: s.subCountAway || 0,
      latestSub: s.latestSub,
      hasVar: s.hasVar,
      varLabel: s.varLabel,
    };
  });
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

        // Enrich active & recent football matches with yellow/red cards, substitutions & VAR decisions
        const activeFootballIds = combined
          .filter(
            (item) =>
              item.sport === 'Football' &&
              (item.state === 'in' || item.state === 'post') &&
              /^\d+$/.test(item.id)
          )
          .slice(0, 20)
          .map((item) => item.id);

        if (activeFootballIds.length > 0) {
          void fetch(`/api/matches/live-events?ids=${encodeURIComponent(activeFootballIds.join(','))}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((json: { ok?: boolean; summaries?: Record<string, LiveMatchEventsSummary> } | null) => {
              if (json?.ok && json.summaries && Object.keys(json.summaries).length > 0) {
                cachedLiveFeed = mergeEventSummariesIntoFeed(cachedLiveFeed, json.summaries);
                feedListeners.forEach((cb) => cb(cachedLiveFeed));
              }
            })
            .catch(() => {
              // Silent fallback to scoreboard details
            });
        }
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
