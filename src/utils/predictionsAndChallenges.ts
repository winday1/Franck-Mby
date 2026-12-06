import {
  FaceOffChallenge,
  LockedPrediction,
  Match,
  RegisteredUserRecord,
  TribuneReaction,
  UserPenalty,
  UserProfile,
} from '../types';
import { LiveFeedMatch, computeMatchTimingState, findMatchingLiveFeed } from './liveMatchSync';

export function parseScorePair(raw?: string | null): { home: number; away: number } | null {
  if (!raw) return null;
  const match = raw.match(/(\d{1,2})\s*[-:]\s*(\d{1,2})/);
  if (!match) return null;
  const home = Number(match[1]);
  const away = Number(match[2]);
  if (!Number.isFinite(home) || !Number.isFinite(away) || home < 0 || away < 0 || home > 99 || away > 99) {
    return null;
  }
  return { home, away };
}

function normalizeWords(value: string): string[] {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['fc', 'cf', 'sc', 'ac', 'as', 'real', 'club', 'city'].includes(w) ? true : w.length >= 3);
}

export interface DetectedPredictionDraft {
  homeScore: number;
  awayScore: number;
  matchedMatch: Match | null;
}

export function detectScorePredictionDraft(
  text: string,
  matches: Match[]
): DetectedPredictionDraft | null {
  const clean = text.trim();
  if (!clean) return null;
  const score = parseScorePair(clean);
  if (!score) return null;

  const lowerText = clean
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  let bestMatch: Match | null = null;
  let bestScore = 0;

  for (const m of matches) {
    const t1Words = normalizeWords(m.team1);
    const t2Words = normalizeWords(m.team2);
    let hitCount = 0;

    for (const w of t1Words) {
      if (lowerText.includes(w)) {
        hitCount += 2;
        break;
      }
    }
    for (const w of t2Words) {
      if (lowerText.includes(w)) {
        hitCount += 2;
        break;
      }
    }

    if (hitCount > bestScore) {
      bestScore = hitCount;
      bestMatch = m;
    }
  }

  return {
    homeScore: score.home,
    awayScore: score.away,
    matchedMatch: bestScore >= 2 ? bestMatch : null,
  };
}

export function formatExactLockTimestamp(ms: number): string {
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${dd}/${mm} à ${hh}:${min}:${ss}`;
}

export function canLockPredictionForMatch(
  match: Match,
  nowMs: number,
  liveFeed?: LiveFeedMatch[]
): { allowed: boolean; reason?: string } {
  if (match.status === 'won' || match.status === 'lost') {
    return {
      allowed: false,
      reason: 'Ce match est déjà terminé. Impossible de verrouiller ou modifier.',
    };
  }
  const timing = computeMatchTimingState(match, nowMs, liveFeed);
  if (timing.isFinished) {
    return {
      allowed: false,
      reason: 'Ce match est déjà terminé.',
    };
  }
  if (timing.isLiveNow) {
    return {
      allowed: false,
      reason: 'Le coup d’envoi a déjà été donné — verrouillage fermé.',
    };
  }
  return { allowed: true };
}

export function extractMatchFinalScore(
  match: Match,
  nowMs: number,
  liveFeed?: LiveFeedMatch[]
): { home: number; away: number; formatted: string } | null {
  const timing = computeMatchTimingState(match, nowMs, liveFeed);
  const isFinished =
    match.status === 'won' || match.status === 'lost' || timing.isFinished;
  if (!isFinished) return null;

  const feedMatch = liveFeed ? findMatchingLiveFeed(match, liveFeed) : null;
  if (feedMatch && feedMatch.state === 'post') {
    const parsedFeed = parseScorePair(timing.liveScore || feedMatch.score);
    if (parsedFeed) {
      return {
        ...parsedFeed,
        formatted: `${parsedFeed.home}-${parsedFeed.away}`,
      };
    }
  }

  const parsedMatch = parseScorePair(timing.liveScore || match.score);
  if (parsedMatch) {
    return {
      ...parsedMatch,
      formatted: `${parsedMatch.home}-${parsedMatch.away}`,
    };
  }

  return null;
}

export function evaluateChallengeOutcome(
  cHome: number,
  cAway: number,
  oHome: number,
  oAway: number,
  fHome: number,
  fAway: number
): 'challenger' | 'opponent' | 'draw' {
  const cExact = cHome === fHome && cAway === fAway;
  const oExact = oHome === fHome && oAway === fAway;
  if (cExact && !oExact) return 'challenger';
  if (oExact && !cExact) return 'opponent';
  if (cExact && oExact) return 'draw';

  const fSign = Math.sign(fHome - fAway);
  const cSign = Math.sign(cHome - cAway);
  const oSign = Math.sign(oHome - oAway);
  const cRightOutcome = cSign === fSign;
  const oRightOutcome = oSign === fSign;
  if (cRightOutcome && !oRightOutcome) return 'challenger';
  if (oRightOutcome && !cRightOutcome) return 'opponent';

  const cDiffErr = Math.abs(cHome - fHome) + Math.abs(cAway - fAway);
  const oDiffErr = Math.abs(oHome - fHome) + Math.abs(oAway - fAway);
  if (cDiffErr < oDiffErr) return 'challenger';
  if (oDiffErr < cDiffErr) return 'opponent';

  return 'draw';
}

const JERSEY_PALETTES: Array<{ primary: string; secondary: string; accent: string }> = [
  { primary: '#0284C7', secondary: '#FFFFFF', accent: '#38BDF8' },
  { primary: '#DC2626', secondary: '#FFFFFF', accent: '#FBBF24' },
  { primary: '#1D4ED8', secondary: '#FACC15', accent: '#FFFFFF' },
  { primary: '#059669', secondary: '#FFFFFF', accent: '#A7F3D0' },
  { primary: '#7C3AED', secondary: '#FFFFFF', accent: '#FDE047' },
  { primary: '#EA580C', secondary: '#18181B', accent: '#FFFFFF' },
];

export function generateTeamJerseyDataUrl(teamName: string): string {
  const cleanName = (teamName || 'WS').trim();
  let hash = 0;
  for (let i = 0; i < cleanName.length; i++) {
    hash = (hash * 31 + cleanName.charCodeAt(i)) >>> 0;
  }
  const palette = JERSEY_PALETTES[hash % JERSEY_PALETTES.length];
  const shortTag = cleanName
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase()
    .slice(0, 3) || 'WS';

  const safeShort = shortTag.replace(/[^A-Z0-9]/g, '') || 'WS';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0f172a"/>
        <stop offset="100%" stop-color="#1e293b"/>
      </linearGradient>
    </defs>
    <rect width="120" height="120" rx="60" fill="url(#bg)"/>
    <path d="M35 28 L48 22 C53 28 67 28 72 22 L85 28 L102 44 L91 58 L83 51 L83 96 L37 96 L37 51 L29 58 L18 44 Z" fill="${palette.primary}" stroke="${palette.secondary}" stroke-width="2.5" stroke-linejoin="round"/>
    <rect x="54" y="25" width="12" height="71" fill="${palette.secondary}" opacity="0.24"/>
    <path d="M48 22 C53 31 67 31 72 22" fill="none" stroke="${palette.accent}" stroke-width="3"/>
    <text x="60" y="64" text-anchor="middle" fill="${palette.secondary}" font-family="Arial, sans-serif" font-weight="900" font-size="18">${safeShort}</text>
    <rect x="34" y="88" width="52" height="16" rx="8" fill="#f59e0b"/>
    <text x="60" y="99.5" text-anchor="middle" fill="#111827" font-family="Arial, sans-serif" font-weight="900" font-size="9">GAGE 24H</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function formatRemainingDuration(expiresAtMs: number, nowMs: number): string {
  const diff = Math.max(0, expiresAtMs - nowMs);
  const totalMinutes = Math.floor(diff / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  return `${minutes}m`;
}

export function buildUserIdentityKeys(
  name?: string,
  whatsapp?: string,
  recordId?: string
): Set<string> {
  const keys = new Set<string>();
  const cleanName = (name || '').trim().toLowerCase();
  const cleanPhone = (whatsapp || '').replace(/\s+/g, '');
  if (cleanName) keys.add(cleanName);
  if (cleanPhone) keys.add(cleanPhone);
  if (recordId) keys.add(recordId.trim().toLowerCase());
  return keys;
}

export function findActivePenaltyForUser(
  target: {
    id?: string;
    name?: string;
    whatsapp?: string;
    activePenalty?: UserPenalty | null;
  },
  challenges: FaceOffChallenge[],
  nowMs: number
): UserPenalty | null {
  if (target.activePenalty && target.activePenalty.expiresAtMs > nowMs) {
    return target.activePenalty;
  }

  const keys = buildUserIdentityKeys(target.name, target.whatsapp, target.id);
  const activeChallenge = challenges.find((c) => {
    if (
      (c.status !== 'won_challenger' && c.status !== 'won_opponent') ||
      !c.penaltyExpiresAtMs ||
      c.penaltyExpiresAtMs <= nowMs ||
      !c.loserId
    ) {
      return false;
    }
    const loserKey = c.loserId.trim().toLowerCase();
    const loserNameKey = (c.loserName || '').trim().toLowerCase();
    return keys.has(loserKey) || (!!loserNameKey && keys.has(loserNameKey));
  });

  if (!activeChallenge || !activeChallenge.penaltyExpiresAtMs) return null;

  return {
    challengeId: activeChallenge.id,
    winnerId: activeChallenge.winnerId || '',
    winnerName: activeChallenge.winnerName || 'Adversaire',
    loserId: activeChallenge.loserId || '',
    winningTeam: activeChallenge.winningTeam || activeChallenge.team1,
    penaltyType: activeChallenge.penaltyType,
    startedAtMs: activeChallenge.resolvedAtMs || activeChallenge.createdAtMs,
    expiresAtMs: activeChallenge.penaltyExpiresAtMs,
  };
}

export interface EffectiveUserIdentity {
  displayName: string;
  displayAvatar: string | undefined;
  isCertifiedSeer: boolean;
  certifiedSeerCount: number;
  points: number;
  activePenalty: UserPenalty | null;
  penaltyRemainingText: string | null;
}

export function getEffectiveUserIdentity(
  subject:
    | Pick<
        UserProfile,
        'name' | 'whatsapp' | 'avatar' | 'points' | 'isCertifiedSeer' | 'certifiedSeerCount' | 'activePenalty'
      >
    | Pick<
        RegisteredUserRecord,
        'id' | 'name' | 'whatsapp' | 'avatar' | 'points' | 'isCertifiedSeer' | 'certifiedSeerCount' | 'activePenalty'
      >,
  lockedPredictions: LockedPrediction[],
  challenges: FaceOffChallenge[],
  nowMs: number
): EffectiveUserIdentity {
  const subjectId = 'id' in subject ? subject.id : undefined;
  const keys = buildUserIdentityKeys(subject.name, subject.whatsapp, subjectId);

  const wonPredictionsCount = lockedPredictions.filter((lp) => {
    if (lp.status !== 'won') return false;
    const uid = (lp.userId || '').trim().toLowerCase();
    const uname = (lp.userName || '').trim().toLowerCase();
    return keys.has(uid) || keys.has(uname);
  }).length;

  const totalCertified = Math.max(subject.certifiedSeerCount || 0, wonPredictionsCount);
  const isCertifiedSeer = Boolean(subject.isCertifiedSeer || totalCertified > 0);

  const penalty = findActivePenaltyForUser(
    {
      id: subjectId,
      name: subject.name,
      whatsapp: subject.whatsapp,
      activePenalty: subject.activePenalty,
    },
    challenges,
    nowMs
  );

  let displayName = subject.name;
  let displayAvatar = subject.avatar;

  if (penalty) {
    if (penalty.penaltyType === 'pseudo') {
      displayName = `Perdant de ${penalty.winnerName}`;
    } else if (penalty.penaltyType === 'jersey') {
      displayAvatar = generateTeamJerseyDataUrl(penalty.winningTeam);
    }
  }

  return {
    displayName,
    displayAvatar,
    isCertifiedSeer,
    certifiedSeerCount: totalCertified,
    points: subject.points || 0,
    activePenalty: penalty,
    penaltyRemainingText: penalty ? formatRemainingDuration(penalty.expiresAtMs, nowMs) : null,
  };
}

export interface TribuneHeatMetrics {
  heatPercent: number;
  moodLabel: string;
  moodTone: 'dead' | 'warm' | 'hot' | 'fire';
  goalCount: number;
  refereeCount: number;
  playerCount: number;
  totalRecentCount: number;
  activeSupporters: number;
  recentReactions: TribuneReaction[];
}

export function computeTribuneHeat(
  allReactions: TribuneReaction[],
  matchId: string,
  nowMs: number
): TribuneHeatMetrics {
  const windowMs = 120_000; // 2-minute live stadium energy window
  const recent = allReactions
    .filter((r) => r.matchId === matchId && nowMs - r.createdAtMs <= windowMs)
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  let goalCount = 0;
  let refereeCount = 0;
  let playerCount = 0;
  let weightedEnergy = 0;
  const fanSet = new Set<string>();

  for (const r of recent) {
    fanSet.add((r.userId || r.userName).toLowerCase());
    const ageMs = Math.max(0, nowMs - r.createdAtMs);
    const decay = Math.max(0.2, 1 - ageMs / windowMs);
    const baseWeight = r.type === 'goal' ? 14 : r.type === 'player' ? 10 : 9;
    weightedEnergy += baseWeight * decay;

    if (r.type === 'goal') goalCount++;
    else if (r.type === 'referee') refereeCount++;
    else playerCount++;
  }

  const heatPercent = Math.min(100, Math.round(weightedEnergy));

  let moodLabel = 'Stade calme';
  let moodTone: TribuneHeatMetrics['moodTone'] = 'dead';
  if (heatPercent >= 75) {
    moodLabel = 'Stade en ébullition';
    moodTone = 'fire';
  } else if (heatPercent >= 45) {
    moodLabel = 'Ambiance chaude';
    moodTone = 'hot';
  } else if (heatPercent >= 18) {
    moodLabel = 'Ça s’échauffe';
    moodTone = 'warm';
  } else if (recent.length === 0) {
    moodLabel = 'Stade mort';
    moodTone = 'dead';
  }

  return {
    heatPercent,
    moodLabel,
    moodTone,
    goalCount,
    refereeCount,
    playerCount,
    totalRecentCount: recent.length,
    activeSupporters: fanSet.size,
    recentReactions: recent.slice(0, 28),
  };
}
