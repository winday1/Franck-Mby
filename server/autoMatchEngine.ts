import { GoogleGenAI } from '@google/genai';

export interface AutoMatchPayload {
  id: string;
  betNumber: string;
  date: string;
  time: string;
  league: string;
  team1: string;
  team2: string;
  score: string;
  prediction?: string;
  odds: string;
  points: number;
  confidence: number;
  isVip: boolean;
  isLive: boolean;
  isPreMatch: boolean;
  isExactScore: boolean;
  sport: 'Football' | 'Basketball' | 'Rugby' | 'Hockey sur glace';
  status: 'pending' | 'won' | 'lost';
  resolvedDate?: string;
  resolvedTime?: string;
  isCarousel: boolean;
  isAuto: true;
  analysisNote: string;
  startDateIso: string;
}

export interface AutoCouponPayload {
  id: string;
  couponNumber: string;
  title: string;
  bookingCode?: string;
  bookmaker?: string;
  description?: string;
  isVip?: boolean;
  date?: string;
  matches: AutoMatchPayload[];
  totalOdds: string;
  totalPoints: number;
  createdAt: string;
  isAuto: true;
}

interface LeagueFeedConfig {
  path: string;
  sport: AutoMatchPayload['sport'];
  label?: string;
  priority: number;
}

const LEAGUE_FEEDS: LeagueFeedConfig[] = [
  { path: 'soccer/uefa.champions', sport: 'Football', label: 'UEFA Champions League', priority: 100 },
  { path: 'soccer/uefa.europa', sport: 'Football', label: 'UEFA Europa League', priority: 95 },
  { path: 'soccer/uefa.europa.conf', sport: 'Football', label: 'UEFA Conference League', priority: 88 },
  { path: 'soccer/eng.1', sport: 'Football', label: 'Premier League', priority: 94 },
  { path: 'soccer/esp.1', sport: 'Football', label: 'LaLiga', priority: 93 },
  { path: 'soccer/ita.1', sport: 'Football', label: 'Serie A', priority: 91 },
  { path: 'soccer/fra.1', sport: 'Football', label: 'Ligue 1', priority: 91 },
  { path: 'soccer/ger.1', sport: 'Football', label: 'Bundesliga', priority: 90 },
  { path: 'soccer/por.1', sport: 'Football', label: 'Liga Portugal', priority: 82 },
  { path: 'soccer/ned.1', sport: 'Football', label: 'Eredivisie', priority: 80 },
  { path: 'soccer/tur.1', sport: 'Football', label: 'Süper Lig', priority: 78 },
  { path: 'soccer/ksa.1', sport: 'Football', label: 'Saudi Pro League', priority: 79 },
  { path: 'soccer/all', sport: 'Football', priority: 60 },
  { path: 'basketball/nba', sport: 'Basketball', label: 'NBA', priority: 76 },
];

interface EspnCompetitor {
  homeAway?: string;
  score?: string;
  form?: string;
  records?: Array<{ name?: string; type?: string; summary?: string }>;
  team?: {
    displayName?: string;
    shortDisplayName?: string;
    name?: string;
  };
}

interface EspnOdds {
  overUnder?: number;
  moneyline?: {
    home?: { close?: { odds?: string }; open?: { odds?: string } };
    away?: { close?: { odds?: string }; open?: { odds?: string } };
    draw?: { close?: { odds?: string }; open?: { odds?: string } };
  };
  total?: {
    over?: { close?: { odds?: string; line?: string }; open?: { odds?: string; line?: string } };
    under?: { close?: { odds?: string; line?: string }; open?: { odds?: string; line?: string } };
  };
  drawOdds?: { moneyLine?: number };
}

interface EspnEvent {
  id?: string;
  date?: string;
  season?: { slug?: string };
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
    competitors?: EspnCompetitor[];
    odds?: EspnOdds[];
  }>;
}

interface NormalizedFixture {
  espnId: string;
  sport: AutoMatchPayload['sport'];
  league: string;
  priority: number;
  startMs: number;
  startDateIso: string;
  state: 'pre' | 'in' | 'post';
  isHalfTime: boolean;
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  homeForm: string;
  awayForm: string;
  homeRecord: string;
  awayRecord: string;
  odds?: EspnOdds;
}

const syncCache = new Map<
  number,
  { fetchedAt: number; matches: AutoMatchPayload[]; coupons: AutoCouponPayload[] }
>();
const inFlightByTz = new Map<
  number,
  Promise<{
    matches: AutoMatchPayload[];
    coupons: AutoCouponPayload[];
    generatedAt: string;
    source: string;
  }>
>();
const CACHE_TTL_MS = 120_000;
const GEMINI_ENRICH_TIMEOUT_MS = 10_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function deriveBookingCode(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  let n = hash >>> 0;
  for (let i = 0; i < 4; i++) {
    suffix += alphabet[n % alphabet.length];
    n = Math.floor(n / alphabet.length) || (hash >>> (i + 3));
  }
  return `WD${suffix}`;
}

function formatUtcCompactDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');
}

function formatDateTimeInTz(ms: number, tzOffsetMin: number): { date: string; time: string; frDate: string } {
  // JS getTimezoneOffset() = UTC - Local in minutes. So Local = UTC - tzOffsetMin * 60_000.
  const shifted = new Date(ms - tzOffsetMin * 60_000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  return {
    date: `${y}-${m}-${d}`,
    time: `${hh}:${mm}`,
    frDate: `${d}/${m}/${y}`,
  };
}

function derive11DigitBetNumber(rawId: string): string {
  let h1 = 2166136261;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < rawId.length; i++) {
    const ch = rawId.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 16777619);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 2246822519);
  }
  const partA = String(h1 >>> 0).padStart(10, '0');
  const partB = String(h2 >>> 0).padStart(10, '0');
  const raw11 = `${partA.slice(0, 6)}${partB.slice(0, 5)}`;
  return raw11.startsWith('0') ? `3${raw11.slice(1)}` : raw11;
}

function cleanLeagueLabel(rawSlug: string | undefined, feedLabel?: string, compLeagueName?: string): string {
  if (feedLabel) return feedLabel;
  if (compLeagueName && compLeagueName.trim()) return compLeagueName.trim();
  if (!rawSlug) return 'Football International';

  const lower = rawSlug.toLowerCase();
  if (lower.includes('premier-league')) return 'Premier League';
  if (lower.includes('laliga') || lower.includes('la-liga')) return 'LaLiga';
  if (lower.includes('serie-a')) return 'Serie A';
  if (lower.includes('ligue-1')) return 'Ligue 1';
  if (lower.includes('bundesliga')) return 'Bundesliga';
  if (lower.includes('champions-league')) return 'UEFA Champions League';
  if (lower.includes('europa-league')) return 'UEFA Europa League';
  if (lower.includes('saudi-pro')) return 'Saudi Pro League';
  if (lower.includes('primeira-liga')) return 'Liga Portugal';
  if (lower.includes('eredivisie')) return 'Eredivisie';
  if (lower.includes('mls') || lower.includes('conference-playoffs')) return 'MLS';
  if (lower.includes('copa-del-rey')) return 'Copa del Rey';
  if (lower.includes('fa-cup')) return 'FA Cup';
  if (lower.includes('coupe-de-france')) return 'Coupe de France';

  const cleaned = rawSlug
    .replace(/^\d{4}(-\d{2})?-/, '')
    .replace(/---/g, ' · ')
    .replace(/-/g, ' ')
    .trim();
  return cleaned
    .split(' ')
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ')
    .slice(0, 36) || 'Football International';
}

function americanOddsToProb(raw?: string | number): number | null {
  if (raw === undefined || raw === null) return null;
  const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/[^\d+-]/g, ''));
  if (!Number.isFinite(n) || n === 0) return null;
  if (n < 0) {
    return (-n) / (-n + 100);
  }
  return 100 / (n + 100);
}

function parseRecordSummary(summary: string): { wins: number; draws: number; losses: number; total: number; ppg: number } | null {
  const parts = summary
    .trim()
    .split(/[-–:]/)
    .map((p) => Number(p.trim()))
    .filter((n) => Number.isFinite(n) && n >= 0);

  if (parts.length === 3) {
    const [wins, draws, losses] = parts;
    const total = wins + draws + losses;
    if (total === 0) return null;
    return { wins, draws, losses, total, ppg: (wins * 3 + draws) / total };
  }
  if (parts.length === 2) {
    const [wins, losses] = parts;
    const total = wins + losses;
    if (total === 0) return null;
    return { wins, draws: 0, losses, total, ppg: (wins * 3) / total };
  }
  return null;
}

function parseFormScore(form: string): { score: number; frenchForm: string } {
  const clean = form.toUpperCase().replace(/[^WDLN]/g, '');
  if (!clean) return { score: 0.5, frenchForm: '' };

  let weightedSum = 0;
  let weightTotal = 0;
  const frMap: Record<string, string> = { W: 'V', D: 'N', L: 'D', N: 'N' };
  const chars = clean.slice(-5).split('');

  chars.forEach((ch, idx) => {
    const weight = idx + 1; // more recent matches carry higher weight
    const val = ch === 'W' ? 1 : ch === 'D' || ch === 'N' ? 0.4 : 0;
    weightedSum += val * weight;
    weightTotal += weight;
  });

  return {
    score: weightTotal > 0 ? weightedSum / weightTotal : 0.5,
    frenchForm: chars.map((c) => frMap[c] || c).join('-'),
  };
}

function poissonPmf(k: number, lambda: number): number {
  let fact = 1;
  for (let i = 2; i <= k; i++) fact *= i;
  return (Math.exp(-lambda) * Math.pow(lambda, k)) / fact;
}

function probToFairOdds(prob: number, minOdds = 1.18, maxOdds = 4.6): string {
  const clampedProb = Math.min(0.88, Math.max(0.18, prob));
  const raw = (1 / clampedProb) * 0.94;
  const val = Math.min(maxOdds, Math.max(minOdds, raw));
  return val.toFixed(2);
}

function evaluatePredictionOutcome(
  prediction: string | undefined,
  exactTarget: string,
  homeGoals: number,
  awayGoals: number
): 'won' | 'lost' {
  const finalScore = `${homeGoals}-${awayGoals}`;
  if (!prediction) {
    return exactTarget === finalScore ? 'won' : 'lost';
  }
  const p = prediction.trim().toLowerCase();
  const total = homeGoals + awayGoals;

  if (p === 'v1') return homeGoals > awayGoals ? 'won' : 'lost';
  if (p === 'v2') return awayGoals > homeGoals ? 'won' : 'lost';
  if (p === '1x') return homeGoals >= awayGoals ? 'won' : 'lost';
  if (p === 'x2') return awayGoals >= homeGoals ? 'won' : 'lost';
  if (p === '12') return homeGoals !== awayGoals ? 'won' : 'lost';
  if (p === 'v1 & +1.5 buts') return homeGoals > awayGoals && total >= 2 ? 'won' : 'lost';
  if (p === 'v2 & +1.5 buts') return awayGoals > homeGoals && total >= 2 ? 'won' : 'lost';
  if (p === '+1.5 buts') return total >= 2 ? 'won' : 'lost';
  if (p === '+2.5 buts') return total >= 3 ? 'won' : 'lost';
  if (p === '-3.5 buts') return total <= 3 ? 'won' : 'lost';
  if (p.includes('deux marquent')) return homeGoals > 0 && awayGoals > 0 ? 'won' : 'lost';
  if (p.includes('1x & -3.5')) return homeGoals >= awayGoals && total <= 3 ? 'won' : 'lost';

  return homeGoals >= awayGoals ? 'won' : 'lost';
}

interface FootballAnalysisResult {
  prediction: string;
  projectedScore: string;
  isExactConfident: boolean;
  exactConfidence: number;
  exactAnalysisNote: string;
  odds: string;
  confidence: number;
  points: number;
  analysisNote: string;
}

function analyzeBasketballFixture(fixture: NormalizedFixture): FootballAnalysisResult {
  const homeRec = parseRecordSummary(fixture.homeRecord);
  const awayRec = parseRecordSummary(fixture.awayRecord);
  const homeForm = parseFormScore(fixture.homeForm);
  const awayForm = parseFormScore(fixture.awayForm);

  const rawPHome = americanOddsToProb(fixture.odds?.moneyline?.home?.close?.odds ?? fixture.odds?.moneyline?.home?.open?.odds);
  const rawPAway = americanOddsToProb(fixture.odds?.moneyline?.away?.close?.odds ?? fixture.odds?.moneyline?.away?.open?.odds);

  let pHome = 0.54;
  if (rawPHome !== null && rawPAway !== null && rawPHome + rawPAway > 0) {
    pHome = rawPHome / (rawPHome + rawPAway);
  } else if (homeRec && awayRec) {
    const recDiff = (homeRec.wins / homeRec.total) - (awayRec.wins / awayRec.total);
    const formDiff = homeForm.score - awayForm.score;
    pHome = Math.min(0.84, Math.max(0.18, 0.54 + recDiff * 0.45 + formDiff * 0.2));
  }

  const pAway = 1 - pHome;
  const pickHome = pHome >= pAway;
  const pickProb = Math.max(pHome, pAway);
  const confidence = Math.round(Math.min(90, Math.max(66, pickProb * 100)));
  const prediction = pickHome ? 'V1' : 'V2';
  const odds = probToFairOdds(pickProb, 1.24, 2.85);
  const points = confidence >= 80 ? 25 : 20;

  const leader = pickHome ? fixture.homeTeam : fixture.awayTeam;
  const formText = pickHome
    ? (homeForm.frenchForm ? `forme récente ${homeForm.frenchForm}` : 'avantage parquet domicile')
    : (awayForm.frenchForm ? `forme récente ${awayForm.frenchForm}` : 'efficacité extérieure');

  return {
    prediction,
    projectedScore: 'À venir',
    isExactConfident: false,
    exactConfidence: 0,
    exactAnalysisNote: '',
    odds,
    confidence,
    points,
    analysisNote: `Analyse WeScore : ${leader} favori (${formText}${homeRec && awayRec ? ` · bilans ${fixture.homeRecord} vs ${fixture.awayRecord}` : ''}). Probabilité estimée ${confidence}%.`,
  };
}

function analyzeFootballFixture(fixture: NormalizedFixture): FootballAnalysisResult {
  const homeRec = parseRecordSummary(fixture.homeRecord);
  const awayRec = parseRecordSummary(fixture.awayRecord);
  const homeForm = parseFormScore(fixture.homeForm);
  const awayForm = parseFormScore(fixture.awayForm);

  // Market-implied probabilities if odds exist
  const rawMH = americanOddsToProb(fixture.odds?.moneyline?.home?.close?.odds ?? fixture.odds?.moneyline?.home?.open?.odds);
  const rawMA = americanOddsToProb(fixture.odds?.moneyline?.away?.close?.odds ?? fixture.odds?.moneyline?.away?.open?.odds);
  const rawMD = americanOddsToProb(
    fixture.odds?.moneyline?.draw?.close?.odds ??
      fixture.odds?.moneyline?.draw?.open?.odds ??
      fixture.odds?.drawOdds?.moneyLine
  );

  let marketHome = 0.44;
  let marketDraw = 0.27;
  let marketAway = 0.29;
  let hasMarket = false;

  if (rawMH !== null && rawMA !== null) {
    const drawP = rawMD ?? 0.26;
    const sum = rawMH + drawP + rawMA;
    if (sum > 0) {
      marketHome = rawMH / sum;
      marketDraw = drawP / sum;
      marketAway = rawMA / sum;
      hasMarket = true;
    }
  }

  // Statistical strength blend (record PPG + recent form + home advantage + sample depth)
  const hasRealRecords = Boolean(homeRec && awayRec && homeRec.total >= 4 && awayRec.total >= 4);
  const hasRealForm = Boolean(homeForm.frenchForm && awayForm.frenchForm);
  const homePpg = homeRec ? homeRec.ppg : 1.45;
  const awayPpg = awayRec ? awayRec.ppg : 1.25;
  const ppgDiff = (homePpg - awayPpg) / 3;
  const formDiff = homeForm.score - awayForm.score;
  const statDiff = ppgDiff * 0.58 + formDiff * 0.34 + 0.08;

  const avgDrawRate =
    homeRec && awayRec
      ? (homeRec.draws / homeRec.total + awayRec.draws / awayRec.total) / 2
      : 0.26;

  const statHome = Math.min(0.80, Math.max(0.12, 0.39 + statDiff));
  const statAway = Math.min(0.76, Math.max(0.11, 0.34 - statDiff));
  const statDraw = Math.min(0.36, Math.max(0.15, avgDrawRate * 0.9 + (1 - Math.abs(statDiff)) * 0.06));
  const statSum = statHome + statAway + statDraw;

  const pH = hasMarket ? marketHome * 0.62 + (statHome / statSum) * 0.38 : statHome / statSum;
  const pA = hasMarket ? marketAway * 0.62 + (statAway / statSum) * 0.38 : statAway / statSum;
  const pD = Math.max(0.13, 1 - pH - pA);

  // Expected total goals calibrated by Over/Under line + offensive/form divergence
  const over25Raw = americanOddsToProb(fixture.odds?.total?.over?.close?.odds ?? fixture.odds?.total?.over?.open?.odds);
  const under25Raw = americanOddsToProb(fixture.odds?.total?.under?.close?.odds ?? fixture.odds?.total?.under?.open?.odds);
  let pOver25Market = 0.50;
  let hasTotalOdds = false;
  if (over25Raw !== null && under25Raw !== null && over25Raw + under25Raw > 0) {
    pOver25Market = over25Raw / (over25Raw + under25Raw);
    hasTotalOdds = true;
  }

  const dominance = Math.abs(pH - pA);
  const tempoBoost = (homeForm.score + awayForm.score - 1.0) * 0.28 + dominance * 0.45;
  const baseTotalLambda = Math.min(3.45, Math.max(1.85, 2.05 + pOver25Market * 1.15 + tempoBoost));

  // Allocate expected goals asymmetrically according to strength advantage
  const strengthShare = Math.min(0.82, Math.max(0.18, 0.5 + (pH - pA) * 0.72));
  const lambdaHome = Math.min(2.85, Math.max(0.48, baseTotalLambda * strengthShare));
  const lambdaAway = Math.min(2.65, Math.max(0.42, baseTotalLambda * (1 - strengthShare)));

  // Build Poisson 0..5 x 0..5 matrix and track top-2 scorelines
  let poissonH = 0;
  let poissonD = 0;
  let poissonA = 0;
  let poissonOver15 = 0;
  let poissonOver25 = 0;
  let poissonUnder35 = 0;
  let poissonBTTS = 0;

  const scoreCandidates: Array<{ score: string; prob: number; h: number; a: number }> = [];

  for (let h = 0; h <= 5; h++) {
    const ph = poissonPmf(h, lambdaHome);
    for (let a = 0; a <= 5; a++) {
      const pa = poissonPmf(a, lambdaAway);
      const p = ph * pa;
      if (h > a) poissonH += p;
      else if (h === a) poissonD += p;
      else poissonA += p;

      if (h + a >= 2) poissonOver15 += p;
      if (h + a >= 3) poissonOver25 += p;
      if (h + a <= 3) poissonUnder35 += p;
      if (h >= 1 && a >= 1) poissonBTTS += p;

      scoreCandidates.push({ score: `${h}-${a}`, prob: p, h, a });
    }
  }

  scoreCandidates.sort((x, y) => y.prob - x.prob);
  const topScore = scoreCandidates[0] || { score: '1-0', prob: 0.1, h: 1, a: 0 };
  const secondScore = scoreCandidates[1] || { score: '1-1', prob: 0.09, h: 1, a: 1 };

  // Strict directional alignment & certainty check for Exact Scores
  const bH = pH * 0.6 + poissonH * 0.4;
  const bD = pD * 0.6 + poissonD * 0.4;
  const bA = pA * 0.6 + poissonA * 0.4;
  const b1X = bH + bD;
  const bX2 = bA + bD;
  const b12 = bH + bA;

  const favorsHome = bH - bA > 0.16;
  const favorsAway = bA - bH > 0.16;
  const scoreMatchesDirection =
    (!favorsHome && !favorsAway) ||
    (favorsHome && topScore.h > topScore.a) ||
    (favorsAway && topScore.a > topScore.h);

  const signalCount =
    (hasMarket ? 1 : 0) +
    (hasTotalOdds ? 1 : 0) +
    (hasRealRecords ? 1 : 0) +
    (hasRealForm ? 1 : 0);

  const probMarginRatio = secondScore.prob > 0 ? topScore.prob / secondScore.prob : 1;
  // Require strong multi-signal evidence + crisp Poisson peak + directional alignment before outputting an Exact Score
  const isExactConfident =
    signalCount >= 3 &&
    scoreMatchesDirection &&
    topScore.prob >= 0.13 &&
    (probMarginRatio >= 1.12 || Math.abs(bH - bA) >= 0.24 || poissonUnder35 >= 0.80) &&
    topScore.score !== '0-0';

  const exactConfidence = isExactConfident
    ? Math.round(Math.min(84, Math.max(70, 58 + topScore.prob * 115 + (signalCount - 2) * 4)))
    : 0;

  // Choose optimal prediction market balancing value (odds >= 1.28) and statistical certainty
  let prediction = '1X';
  let marketProb = b1X;
  let reason = '';

  if (bH >= 0.62) {
    if (poissonOver15 >= 0.72 && bH >= 0.66) {
      prediction = 'V1 & +1.5 Buts';
      marketProb = Math.min(0.76, bH * 0.9);
      reason = `${fixture.homeTeam} nettement supérieur à domicile (${lambdaHome.toFixed(1)} xG attendus vs ${lambdaAway.toFixed(1)})`;
    } else {
      prediction = 'V1';
      marketProb = bH;
      reason = `Net avantage domicile pour ${fixture.homeTeam} (${Math.round(bH * 100)}% de prob. de victoire)`;
    }
  } else if (bA >= 0.56) {
    prediction = 'V2';
    marketProb = bA;
    reason = `${fixture.awayTeam} nettement au-dessus à l'extérieur (${Math.round(bA * 100)}% de prob.)`;
  } else if (bH >= 0.49 && b1X >= 0.74) {
    if (bH >= 0.53) {
      prediction = 'V1';
      marketProb = bH;
      reason = `Avantage solide pour ${fixture.homeTeam} devant son public`;
    } else {
      prediction = '1X';
      marketProb = b1X;
      reason = `Double chance domicile 1X (${Math.round(b1X * 100)}% de fiabilité statistique)`;
    }
  } else if (bA >= 0.44 && bX2 >= 0.71) {
    prediction = 'X2';
    marketProb = bX2;
    reason = `${fixture.awayTeam} très régulier hors de ses bases (double chance X2)`;
  } else if (poissonBTTS >= 0.57 && poissonOver25 >= 0.55) {
    prediction = 'Les deux marquent';
    marketProb = poissonBTTS;
    reason = `Deux attaques efficaces (${lambdaHome.toFixed(1)} vs ${lambdaAway.toFixed(1)} xG estimés)`;
  } else if (poissonOver25 >= 0.56) {
    prediction = '+2.5 Buts';
    marketProb = poissonOver25;
    reason = `Rythme offensif attendu supérieur à 2.5 buts (${baseTotalLambda.toFixed(1)} xG cumulés)`;
  } else if (poissonOver15 >= 0.74) {
    prediction = '+1.5 Buts';
    marketProb = poissonOver15;
    reason = `Rencontre ouverte avec au moins 2 buts très probables (${Math.round(poissonOver15 * 100)}%)`;
  } else if (b12 >= 0.74) {
    prediction = '12';
    marketProb = b12;
    reason = `Duel engagé avec faible probabilité de match nul`;
  } else {
    prediction = poissonUnder35 >= 0.72 ? '-3.5 Buts' : '1X';
    marketProb = poissonUnder35 >= 0.72 ? poissonUnder35 : b1X;
    reason =
      poissonUnder35 >= 0.72
        ? `Rencontre tactique maîtrisée sous la barre des 3.5 buts`
        : `Légère supériorité territoriale pour ${fixture.homeTeam}`;
  }

  const confidence = Math.round(Math.min(92, Math.max(68, marketProb * 100)));
  const odds = probToFairOdds(marketProb, 1.28, 2.95);
  const points = confidence >= 85 ? 30 : confidence >= 78 ? 25 : confidence >= 72 ? 20 : 15;

  const statsParts: string[] = [];
  if (homeForm.frenchForm) statsParts.push(`${fixture.homeTeam}: ${homeForm.frenchForm}`);
  if (awayForm.frenchForm) statsParts.push(`${fixture.awayTeam}: ${awayForm.frenchForm}`);
  if (fixture.homeRecord || fixture.awayRecord) {
    statsParts.push(`Bilans: ${fixture.homeRecord || '?'} vs ${fixture.awayRecord || '?'}`);
  }
  const statsSummary = statsParts.length > 0 ? ` (${statsParts.join(' · ')})` : '';

  const exactAnalysisNote = isExactConfident
    ? `Score exact haute convergence (${topScore.score}) : ${lambdaHome.toFixed(1)} xG vs ${lambdaAway.toFixed(1)} xG${statsSummary}, probabilité dominante de ${Math.round(topScore.prob * 100)}% sur ce scénario.`
    : '';

  return {
    prediction,
    projectedScore: isExactConfident ? topScore.score : 'À venir',
    isExactConfident,
    exactConfidence,
    exactAnalysisNote,
    odds,
    confidence,
    points,
    analysisNote: `Analyse WeScore : ${reason}.${statsSummary}${isExactConfident ? ` Score exact fiable : ${topScore.score}.` : ''}`,
  };
}

async function fetchFeedForDate(
  feed: LeagueFeedConfig,
  compactDate: string
): Promise<NormalizedFixture[]> {
  const url = `https://site.api.espn.com/apis/site/v2/sports/${feed.path}/scoreboard?dates=${compactDate}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      leagues?: Array<{ name?: string; abbreviation?: string }>;
      events?: EspnEvent[];
    };
    const topLeagueName = data.leagues?.[0]?.name;
    const events = Array.isArray(data.events) ? data.events : [];
    const parsed: NormalizedFixture[] = [];

    for (const ev of events) {
      if (!ev.id || !ev.date) continue;
      const startMs = Date.parse(ev.date);
      if (Number.isNaN(startMs)) continue;

      const comp = ev.competitions?.[0];
      const competitors = comp?.competitors || [];
      const home = competitors.find((c) => c.homeAway === 'home') || competitors[0];
      const away = competitors.find((c) => c.homeAway === 'away') || competitors[1];
      if (!home || !away) continue;

      const homeTeam = (home.team?.shortDisplayName || home.team?.displayName || home.team?.name || '').trim();
      const awayTeam = (away.team?.shortDisplayName || away.team?.displayName || away.team?.name || '').trim();
      if (!homeTeam || !awayTeam || homeTeam === 'TBD' || awayTeam === 'TBD') continue;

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

      const homeScore = Math.max(0, Number(home.score ?? 0) || 0);
      const awayScore = Math.max(0, Number(away.score ?? 0) || 0);
      const league = cleanLeagueLabel(ev.season?.slug, feed.label, comp?.league?.name || topLeagueName);

      // Boost priority slightly if fixture includes real odds or team records
      const hasOdds = Boolean(comp?.odds && comp.odds.length > 0);
      const hasForm = Boolean(home.form || away.form);
      const priority =
        feed.priority +
        (hasOdds ? 12 : 0) +
        (hasForm ? 6 : 0) -
        (league.toLowerCase().includes('women') ? 8 : 0);

      parsed.push({
        espnId: String(ev.id),
        sport: feed.sport,
        league,
        priority,
        startMs,
        startDateIso: ev.date,
        state,
        isHalfTime,
        homeTeam,
        awayTeam,
        homeScore,
        awayScore,
        homeForm: home.form || '',
        awayForm: away.form || '',
        homeRecord: home.records?.[0]?.summary || '',
        awayRecord: away.records?.[0]?.summary || '',
        odds: comp?.odds?.[0],
      });
    }

    return parsed;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function enrichTopMatchesWithGemini(matches: AutoMatchPayload[]): Promise<void> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || matches.length === 0) return;

  const candidates = matches
    .filter((m) => m.status === 'pending' && !m.isExactScore && m.sport === 'Football')
    .slice(0, 6);
  if (candidates.length === 0) return;

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const summaryInput = candidates.map((m) => ({
      id: m.id,
      league: m.league,
      match: `${m.team1} vs ${m.team2}`,
      date: `${m.date} ${m.time}`,
      prediction: m.prediction,
      projectedScore: m.score,
      confidence: m.confidence,
      statsNote: m.analysisNote,
    }));

    const interaction = await withTimeout(
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          "Tu es analyste sportif senior pour WeScore. Rédige des analyses ultra-concises en français (1 à 2 phrases max, factuelles, sans mentionner d'IA ni aucun autre site).",
        input: `Analyse ces matchs et explique le pronostic retenu :\n${JSON.stringify(summaryInput)}`,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              analyses: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    analysisNote: { type: 'string' },
                  },
                  required: ['id', 'analysisNote'],
                },
              },
            },
            required: ['analyses'],
          },
        },
      }),
      GEMINI_ENRICH_TIMEOUT_MS
    );

    const rawText = interaction.output_text?.trim();
    if (!rawText) return;
    const parsed = JSON.parse(rawText) as {
      analyses?: Array<{ id?: string; analysisNote?: string }>;
    };
    const noteMap = new Map(
      (parsed.analyses || [])
        .filter((a) => a.id && a.analysisNote)
        .map((a) => [a.id!, a.analysisNote!.trim()])
    );

    matches.forEach((m) => {
      const enriched = noteMap.get(m.id);
      if (enriched) {
        m.analysisNote = enriched;
      }
    });
  } catch {
    // Graceful fallback: keep deterministic statistical analysisNote if Gemini call fails or times out
  }
}

function buildAutoCoupons(
  matches: AutoMatchPayload[],
  todayLocal: string,
  tzOffsetMin: number
): AutoCouponPayload[] {
  const { time: nowTimeLabel } = formatDateTimeInTz(Date.now(), tzOffsetMin);
  const candidates = matches
    .filter(
      (m) =>
        !m.isExactScore &&
        m.status === 'pending' &&
        !m.isLive &&
        m.date >= todayLocal &&
        Boolean(m.prediction) &&
        (parseFloat(m.odds) || 1) >= 1.18
    )
    .sort((a, b) => {
      if (b.confidence !== a.confidence) return b.confidence - a.confidence;
      return `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
    });

  if (candidates.length < 2) return [];

  const coupons: AutoCouponPayload[] = [];

  const buildOne = (
    id: string,
    title: string,
    bookmaker: string,
    description: string,
    isVip: boolean,
    selected: AutoMatchPayload[],
    dateStr: string
  ): AutoCouponPayload => {
    const totalOdds = selected
      .reduce((prod, m) => prod * (parseFloat(m.odds.replace(',', '.')) || 1), 1)
      .toFixed(2);
    const totalPoints = selected.reduce((sum, m) => sum + (Number(m.points) || 0), 0);
    return {
      id,
      couponNumber: derive11DigitBetNumber(id),
      title,
      bookingCode: deriveBookingCode(id),
      bookmaker,
      description,
      isVip,
      date: dateStr,
      matches: selected,
      totalOdds,
      totalPoints,
      createdAt: nowTimeLabel,
      isAuto: true,
    };
  };

  // 1. Combiné Sûr du Jour (2-3 high-confidence selections for today or nearest day)
  const todayPool = candidates.filter((m) => m.date === todayLocal);
  const safePool = (todayPool.length >= 2 ? todayPool : candidates).slice(0, 3);
  if (safePool.length >= 2) {
    const safeDate = safePool[0].date;
    coupons.push(
      buildOne(
        `auto_coupon_safe_${safeDate}`,
        'Combiné Sûr WeScore',
        'Combiné Sûr',
        `Sélection haute fiabilité (${safePool.length} matchs analysés sur la forme et les cotes).`,
        false,
        safePool,
        safeDate
      )
    );
  }

  // 2. Combiné Multi-Ligues Boosté (3-4 picks with stronger combined odds)
  const usedSafeIds = new Set(safePool.map((m) => m.id));
  const remaining = candidates.filter((m) => !usedSafeIds.has(m.id));
  const comboSource = remaining.length >= 3 ? remaining : candidates;
  const comboPool = comboSource.slice(0, Math.min(4, comboSource.length));
  if (comboPool.length >= 2) {
    const comboDate = comboPool[0].date;
    coupons.push(
      buildOne(
        `auto_coupon_combo_${comboDate}`,
        'Combiné Multi-Ligues Boosté',
        'Combiné Pro',
        `Combiné sélectif à cote boostée (${comboPool.length} rencontres sélectionnées).`,
        false,
        comboPool,
        comboDate
      )
    );
  }

  // 3. Combiné Anticipé pour les jours à venir (si des matchs futurs sont disponibles)
  const futurePool = candidates.filter((m) => m.date > todayLocal);
  if (futurePool.length >= 2) {
    const nextDate = futurePool[0].date;
    const sameNextDay = futurePool.filter((m) => m.date === nextDate).slice(0, 3);
    const futurePick = sameNextDay.length >= 2 ? sameNextDay : futurePool.slice(0, 3);
    coupons.push(
      buildOne(
        `auto_coupon_upcoming_${nextDate}`,
        'Combiné Avant-Match à Venir',
        'Code WeScore',
        `Ticket préparé en avance sur les affiches du ${nextDate}.`,
        false,
        futurePick,
        nextDate
      )
    );
  }

  return coupons;
}

async function enrichAutoCouponsWithGemini(coupons: AutoCouponPayload[]): Promise<void> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || coupons.length === 0) return;

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const summary = coupons.map((c) => ({
      id: c.id,
      totalOdds: c.totalOdds,
      matches: c.matches.map((m) => `${m.team1} vs ${m.team2} (${m.prediction})`),
    }));

    const interaction = await withTimeout(
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          "Tu es analyste sportif senior pour WeScore. Propose un titre accrocheur et une courte description en français (1 phrase, sans mentionner d'IA ni aucun autre site) pour chaque coupon.",
        input: `Coupons combinés :\n${JSON.stringify(summary)}`,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              coupons: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    title: { type: 'string' },
                    description: { type: 'string' },
                  },
                  required: ['id', 'title', 'description'],
                },
              },
            },
            required: ['coupons'],
          },
        },
      }),
      GEMINI_ENRICH_TIMEOUT_MS
    );

    const rawText = interaction.output_text?.trim();
    if (!rawText) return;
    const parsed = JSON.parse(rawText) as {
      coupons?: Array<{ id?: string; title?: string; description?: string }>;
    };
    const byId = new Map(
      (parsed.coupons || []).filter((c) => c.id).map((c) => [c.id!, c])
    );

    coupons.forEach((c) => {
      const hit = byId.get(c.id);
      if (hit?.title?.trim()) c.title = hit.title.trim();
      if (hit?.description?.trim()) c.description = hit.description.trim();
    });
  } catch {
    // Keep deterministic French coupon labels/descriptions on fallback or timeout
  }
}

export async function generateAutoMatches(tzOffsetMin = 0): Promise<{
  matches: AutoMatchPayload[];
  coupons: AutoCouponPayload[];
  generatedAt: string;
  source: string;
}> {
  const safeTz = Number.isFinite(tzOffsetMin)
    ? Math.max(-720, Math.min(840, Math.round(tzOffsetMin)))
    : 0;

  const cached = syncCache.get(safeTz);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return {
      matches: cached.matches,
      coupons: cached.coupons,
      generatedAt: new Date(cached.fetchedAt).toISOString(),
      source: 'Flux Sportif WeScore',
    };
  }

  const existingInFlight = inFlightByTz.get(safeTz);
  if (existingInFlight) {
    return existingInFlight;
  }

  const runPromise = (async () => {
  try {
  const nowMs = Date.now();
  const dayOffsets = [-1, 0, 1, 2, 3, 4];
  const dateStrings = dayOffsets.map((d) => formatUtcCompactDate(nowMs + d * 86_400_000));

  const tasks: Array<Promise<NormalizedFixture[]>> = [];
  for (const dateStr of dateStrings) {
    for (const feed of LEAGUE_FEEDS) {
      // Query NBA only for -1..+2 to keep Football dominant
      if (feed.sport === 'Basketball' && dateStr > dateStrings[3]) continue;
      tasks.push(fetchFeedForDate(feed, dateStr));
    }
  }

  const settled = await Promise.allSettled(tasks);
  const byId = new Map<string, NormalizedFixture>();

  for (const res of settled) {
    if (res.status !== 'fulfilled') continue;
    for (const item of res.value) {
      const existing = byId.get(item.espnId);
      if (!existing || item.priority > existing.priority) {
        byId.set(item.espnId, item);
      }
    }
  }

  const { date: todayLocal } = formatDateTimeInTz(nowMs, safeTz);

  // Group by local date so every day (today + upcoming days + yesterday) gets curated fixtures
  const groupedByDate = new Map<string, NormalizedFixture[]>();
  for (const fixture of byId.values()) {
    const { date } = formatDateTimeInTz(fixture.startMs, safeTz);
    const list = groupedByDate.get(date) || [];
    list.push(fixture);
    groupedByDate.set(date, list);
  }

  const output: AutoMatchPayload[] = [];
  let todayCarouselCount = 0;

  const sortedDates = Array.from(groupedByDate.keys()).sort();
  for (const localDate of sortedDates) {
    const dayFixtures = (groupedByDate.get(localDate) || [])
      .sort((a, b) => {
        if (b.priority !== a.priority) return b.priority - a.priority;
        return a.startMs - b.startMs;
      })
      .slice(0, localDate < todayLocal ? 8 : 12);

    let dayExactCount = 0;

    for (let idx = 0; idx < dayFixtures.length; idx++) {
      const f = dayFixtures[idx];
      const { date, time, frDate } = formatDateTimeInTz(f.startMs, safeTz);
      const analysis =
        f.sport === 'Basketball' ? analyzeBasketballFixture(f) : analyzeFootballFixture(f);

      const isPost = f.state === 'post';
      const isIn = f.state === 'in';
      const isPre = f.state === 'pre';

      const status: AutoMatchPayload['status'] = isPost
        ? evaluatePredictionOutcome(analysis.prediction, analysis.projectedScore, f.homeScore, f.awayScore)
        : 'pending';

      const finalScoreStr = isPost || isIn ? `${f.homeScore}-${f.awayScore}` : analysis.projectedScore;
      const isTopCarousel =
        localDate === todayLocal &&
        status === 'pending' &&
        f.sport === 'Football' &&
        todayCarouselCount < 3;
      if (isTopCarousel) todayCarouselCount++;

      const resolvedStamp = isPost ? formatDateTimeInTz(f.startMs + 115 * 60_000, safeTz) : null;

      const mainId = `auto_${f.espnId}_${f.startMs}`;
      output.push({
        id: mainId,
        betNumber: derive11DigitBetNumber(mainId),
        date,
        time,
        league: f.league,
        team1: f.homeTeam,
        team2: f.awayTeam,
        score: finalScoreStr,
        prediction: analysis.prediction,
        odds: analysis.odds,
        points: analysis.points,
        confidence: analysis.confidence,
        isVip: false,
        isLive: isIn,
        isPreMatch: isPre,
        isExactScore: false,
        sport: f.sport,
        status,
        resolvedDate: resolvedStamp ? resolvedStamp.frDate : undefined,
        resolvedTime: resolvedStamp ? resolvedStamp.time : undefined,
        isCarousel: isTopCarousel,
        isAuto: true,
        analysisNote: analysis.analysisNote,
        startDateIso: f.startDateIso,
      });

      // Only publish an Exact Score card when high-certainty thresholds are genuinely satisfied
      if (
        f.sport === 'Football' &&
        localDate >= todayLocal &&
        analysis.isExactConfident &&
        dayExactCount < 2
      ) {
        dayExactCount++;
        const exactId = `auto_exact_${f.espnId}_${f.startMs}`;
        const exactStatus: AutoMatchPayload['status'] = isPost
          ? evaluatePredictionOutcome(undefined, analysis.projectedScore, f.homeScore, f.awayScore)
          : 'pending';
        const exactOdds = (Math.max(4.8, Math.min(8.8, 6.0 + (90 - analysis.exactConfidence) * 0.08))).toFixed(2);
        output.push({
          id: exactId,
          betNumber: derive11DigitBetNumber(exactId),
          date,
          time,
          league: f.league,
          team1: f.homeTeam,
          team2: f.awayTeam,
          score: isPost ? `${f.homeScore}-${f.awayScore}` : analysis.projectedScore,
          prediction: undefined,
          odds: exactOdds,
          points: 35,
          confidence: analysis.exactConfidence,
          isVip: false,
          isLive: isIn,
          isPreMatch: isPre,
          isExactScore: true,
          sport: 'Football',
          status: exactStatus,
          resolvedDate: resolvedStamp ? resolvedStamp.frDate : undefined,
          resolvedTime: resolvedStamp ? resolvedStamp.time : undefined,
          isCarousel: false,
          isAuto: true,
          analysisNote: `${analysis.exactAnalysisNote} · ${frDate} à ${time}.`,
          startDateIso: f.startDateIso,
        });
      }
    }
  }

  // Optional Gemini enhancement in parallel with strict timeout so auto-publishing never stalls
  const autoCoupons = buildAutoCoupons(output, todayLocal, safeTz);
  await Promise.allSettled([
    enrichTopMatchesWithGemini(output),
    enrichAutoCouponsWithGemini(autoCoupons),
  ]);

  syncCache.set(safeTz, { fetchedAt: nowMs, matches: output, coupons: autoCoupons });

  return {
    matches: output,
    coupons: autoCoupons,
    generatedAt: new Date(nowMs).toISOString(),
    source: 'Flux Sportif WeScore',
  };
  } finally {
    inFlightByTz.delete(safeTz);
  }
  })();

  inFlightByTz.set(safeTz, runPromise);
  return runPromise;
}
