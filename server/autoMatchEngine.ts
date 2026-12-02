import { GoogleGenAI, Type } from '@google/genai';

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
  besoccerUrl: string;
  startDateIso: string;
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

const syncCache = new Map<number, { fetchedAt: number; matches: AutoMatchPayload[] }>();
const CACHE_TTL_MS = 45_000;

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

function buildBeSoccerSearchUrl(team1: string, team2: string): string {
  return `https://fr.besoccer.com/recherche?q=${encodeURIComponent(`${team1} ${team2}`)}`;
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

function analyzeBasketballFixture(fixture: NormalizedFixture): {
  prediction: string;
  projectedScore: string;
  odds: string;
  confidence: number;
  points: number;
  analysisNote: string;
} {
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
  const spreadPts = Math.round((pHome - 0.5) * 22);
  const basePts = 112;
  const projectedScore = `${basePts + Math.max(-8, Math.round(spreadPts / 2))}-${basePts - Math.max(-8, Math.round(spreadPts / 2))}`;
  const odds = probToFairOdds(pickProb, 1.24, 2.85);
  const points = confidence >= 80 ? 25 : 20;

  const leader = pickHome ? fixture.homeTeam : fixture.awayTeam;
  const formText = pickHome
    ? (homeForm.frenchForm ? `forme récente ${homeForm.frenchForm}` : 'avantage parquet domicile')
    : (awayForm.frenchForm ? `forme récente ${awayForm.frenchForm}` : 'efficacité extérieure');

  return {
    prediction,
    projectedScore,
    odds,
    confidence,
    points,
    analysisNote: `Analyse WinDay NBA : ${leader} favori (${formText}${homeRec && awayRec ? ` · bilans ${fixture.homeRecord} vs ${fixture.awayRecord}` : ''}). Probabilité estimée ${confidence}%.`,
  };
}

function analyzeFootballFixture(fixture: NormalizedFixture): {
  prediction: string;
  projectedScore: string;
  odds: string;
  confidence: number;
  points: number;
  analysisNote: string;
} {
  const homeRec = parseRecordSummary(fixture.homeRecord);
  const awayRec = parseRecordSummary(fixture.awayRecord);
  const homeForm = parseFormScore(fixture.homeForm);
  const awayForm = parseFormScore(fixture.awayForm);

  // Market-implied probabilities if bookmaker odds exist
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

  // Statistical strength blend (record PPG + recent form + home advantage)
  const homePpg = homeRec ? homeRec.ppg : 1.48;
  const awayPpg = awayRec ? awayRec.ppg : 1.28;
  const statDiff = ((homePpg - awayPpg) / 3) * 0.55 + (homeForm.score - awayForm.score) * 0.35 + 0.08;

  const statHome = Math.min(0.78, Math.max(0.14, 0.40 + statDiff));
  const statAway = Math.min(0.75, Math.max(0.12, 0.33 - statDiff));
  const statDraw = Math.max(0.16, 1 - statHome - statAway);

  const pH = hasMarket ? marketHome * 0.65 + statHome * 0.35 : statHome;
  const pA = hasMarket ? marketAway * 0.65 + statAway * 0.35 : statAway;
  const pD = Math.max(0.14, 1 - pH - pA);

  // Expected total goals from Over/Under odds if available, else league + strength profile
  const over25Raw = americanOddsToProb(fixture.odds?.total?.over?.close?.odds ?? fixture.odds?.total?.over?.open?.odds);
  const under25Raw = americanOddsToProb(fixture.odds?.total?.under?.close?.odds ?? fixture.odds?.total?.under?.open?.odds);
  let pOver25Market = 0.52;
  if (over25Raw !== null && under25Raw !== null && over25Raw + under25Raw > 0) {
    pOver25Market = over25Raw / (over25Raw + under25Raw);
  }

  const baseTotalLambda = 2.15 + pOver25Market * 1.15 + Math.abs(pH - pA) * 0.35;
  const shareHome = pH + pD * 0.52;
  const lambdaHome = Math.min(2.75, Math.max(0.62, baseTotalLambda * shareHome));
  const lambdaAway = Math.min(2.45, Math.max(0.52, baseTotalLambda * (1 - shareHome)));

  // Build Poisson 0..5 x 0..5 matrix
  let poissonH = 0;
  let poissonD = 0;
  let poissonA = 0;
  let poissonOver15 = 0;
  let poissonOver25 = 0;
  let poissonUnder35 = 0;
  let poissonBTTS = 0;

  let bestScore = '1-1';
  let bestScoreProb = -1;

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

      // Slightly discourage boring 0-0 unless overwhelmingly defensive, and align with clear team edge
      let scoreWeight = h === 0 && a === 0 ? p * 0.68 : p;
      if (pH - pA > 0.14 && h > a) scoreWeight *= 1.25;
      if (pA - pH > 0.14 && a > h) scoreWeight *= 1.25;
      if (scoreWeight > bestScoreProb) {
        bestScoreProb = scoreWeight;
        bestScore = `${h}-${a}`;
      }
    }
  }

  const bH = pH * 0.6 + poissonH * 0.4;
  const bD = pD * 0.6 + poissonD * 0.4;
  const bA = pA * 0.6 + poissonA * 0.4;
  const b1X = bH + bD;
  const bX2 = bA + bD;
  const b12 = bH + bA;

  // Choose optimal prediction market balancing value (odds >= 1.30) and win reliability
  let prediction = '1X';
  let marketProb = b1X;
  let reason = '';

  if (bH >= 0.62) {
    if (poissonOver15 >= 0.72 && bH >= 0.66) {
      prediction = 'V1 & +1.5 Buts';
      marketProb = Math.min(0.76, bH * 0.9);
      reason = `${fixture.homeTeam} nettement supérieur à domicile avec fort potentiel offensif (${lambdaHome.toFixed(1)} buts attendus)`;
    } else {
      prediction = 'V1';
      marketProb = bH;
      reason = `Net avantage domicile pour ${fixture.homeTeam} (${Math.round(bH * 100)}% de prob. de victoire)`;
    }
  } else if (bA >= 0.56) {
    prediction = 'V2';
    marketProb = bA;
    reason = `${fixture.awayTeam} affiche un écart de niveau favorable à l'extérieur`;
  } else if (bH >= 0.49 && b1X >= 0.74) {
    if (bH >= 0.53) {
      prediction = 'V1';
      marketProb = bH;
      reason = `Avantage solide pour ${fixture.homeTeam} devant son public`;
    } else {
      prediction = '1X';
      marketProb = b1X;
      reason = `Sécurité double chance domicile 1X (${Math.round(b1X * 100)}% de fiabilité)`;
    }
  } else if (bA >= 0.44 && bX2 >= 0.71) {
    prediction = 'X2';
    marketProb = bX2;
    reason = `${fixture.awayTeam} très difficile à manœuvrer hors de ses bases (double chance X2)`;
  } else if (poissonBTTS >= 0.56 && poissonOver25 >= 0.55) {
    prediction = 'Les deux marquent';
    marketProb = poissonBTTS;
    reason = `Deux attaques efficaces (${lambdaHome.toFixed(1)} vs ${lambdaAway.toFixed(1)} xG estimés)`;
  } else if (poissonOver25 >= 0.56) {
    prediction = '+2.5 Buts';
    marketProb = poissonOver25;
    reason = `Rythme offensif attendu supérieur à 2.5 buts`;
  } else if (poissonOver15 >= 0.74) {
    prediction = '+1.5 Buts';
    marketProb = poissonOver15;
    reason = `Match ouvert avec au moins 2 buts très probables`;
  } else if (b12 >= 0.74) {
    prediction = '12';
    marketProb = b12;
    reason = `Rencontre engagée avec faible probabilité de match nul`;
  } else {
    prediction = poissonUnder35 >= 0.72 ? '-3.5 Buts' : '1X';
    marketProb = poissonUnder35 >= 0.72 ? poissonUnder35 : b1X;
    reason =
      poissonUnder35 >= 0.72
        ? `Duel tactique fermé attendu sous la barre des 3.5 buts`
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

  return {
    prediction,
    projectedScore: bestScore,
    odds,
    confidence,
    points,
    analysisNote: `Analyse WinDay : ${reason}.${statsSummary} Score projeté : ${bestScore}.`,
  };
}

async function fetchFeedForDate(
  feed: LeagueFeedConfig,
  compactDate: string
): Promise<NormalizedFixture[]> {
  const url = `https://site.api.espn.com/apis/site/v2/sports/${feed.path}/scoreboard?dates=${compactDate}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);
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

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Tu es analyste sportif senior pour WinDay (référence BeSoccer). Rédige pour chaque match une analyse concise en français (1 à 2 phrases max, claire, factuelle, sans jargon inutile et sans mentionner d'IA) expliquant le pronostic retenu :\n${JSON.stringify(summaryInput)}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            analyses: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  analysisNote: { type: Type.STRING },
                },
                required: ['id', 'analysisNote'],
              },
            },
          },
          required: ['analyses'],
        },
      },
    });

    const rawText = response.text;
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
    // Graceful fallback: keep deterministic statistical analysisNote if Gemini call fails
  }
}

export async function generateAutoMatches(tzOffsetMin = 0): Promise<{
  matches: AutoMatchPayload[];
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
      generatedAt: new Date(cached.fetchedAt).toISOString(),
      source: 'BeSoccer / Flux Sportifs Officiels',
    };
  }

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

  // Group by local date so every day (today + upcoming days + yesterday) gets well-curated fixtures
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
      // Keep top 12 quality fixtures per day (and top 8 for past day settlement)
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
        todayCarouselCount < 4;
      if (isTopCarousel) todayCarouselCount++;

      const resolvedStamp = isPost ? formatDateTimeInTz(f.startMs + 115 * 60_000, safeTz) : null;
      const isVip = analysis.confidence >= 84 || (idx === 0 && localDate >= todayLocal && f.priority >= 95);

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
        isVip,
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
        besoccerUrl: buildBeSoccerSearchUrl(f.homeTeam, f.awayTeam),
        startDateIso: f.startDateIso,
      });

      // Also publish up to 2 high-clarity Football fixtures per upcoming/today day into "Scores Exacts" carousel
      if (
        f.sport === 'Football' &&
        localDate >= todayLocal &&
        dayExactCount < 2 &&
        idx < 3
      ) {
        dayExactCount++;
        const exactId = `auto_exact_${f.espnId}_${f.startMs}`;
        const exactStatus: AutoMatchPayload['status'] = isPost
          ? evaluatePredictionOutcome(undefined, analysis.projectedScore, f.homeScore, f.awayScore)
          : 'pending';
        const exactOdds = (Math.max(4.5, Math.min(9.5, 6.2 + (100 - analysis.confidence) * 0.08))).toFixed(2);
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
          confidence: Math.max(65, Math.min(82, analysis.confidence - 6)),
          isVip: dayExactCount === 2,
          isLive: isIn,
          isPreMatch: isPre,
          isExactScore: true,
          sport: 'Football',
          status: exactStatus,
          resolvedDate: resolvedStamp ? resolvedStamp.frDate : undefined,
          resolvedTime: resolvedStamp ? resolvedStamp.time : undefined,
          isCarousel: false,
          isAuto: true,
          analysisNote: `Score exact projeté (${analysis.projectedScore}) basé sur le modèle Poisson WinDay · ${frDate} à ${time}.`,
          besoccerUrl: buildBeSoccerSearchUrl(f.homeTeam, f.awayTeam),
          startDateIso: f.startDateIso,
        });
      }
    }
  }

  // Optional Gemini enhancement when GEMINI_API_KEY is configured
  await enrichTopMatchesWithGemini(output);

  syncCache.set(safeTz, { fetchedAt: nowMs, matches: output });

  return {
    matches: output,
    generatedAt: new Date(nowMs).toISOString(),
    source: 'BeSoccer / Flux Sportifs Officiels',
  };
}
