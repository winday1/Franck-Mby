export interface LineupPlayerPayload {
  id: string;
  name: string;
  shortName: string;
  jersey: string;
  position: string;
  roleGroup: 'GK' | 'DEF' | 'MID' | 'FWD';
  photoUrl?: string;
  rating: number;
  points: number;
  appearances: number;
  goals: number;
  assists: number;
  saves?: number;
  yellowCards?: number;
  redCards?: number;
  subbedInMinute?: string;
  subbedOutMinute?: string;
  replacedByName?: string;
  replacesName?: string;
  varInvolved?: boolean;
  starter: boolean;
  slotRow: number;
  slotCol: number;
}

export interface TeamLineupPayload {
  teamName: string;
  formation: string;
  isOfficialMatchLineup: boolean;
  starters: LineupPlayerPayload[];
  substitutes: LineupPlayerPayload[];
}

export interface MatchEventPayload {
  id: string;
  type: 'goal' | 'yellow' | 'red' | 'sub' | 'var';
  minute: string;
  side: 'home' | 'away' | 'neutral';
  teamName?: string;
  primaryPlayer?: string;
  secondaryPlayer?: string;
  detailText: string;
  isPenalty?: boolean;
  isOwnGoal?: boolean;
  isOverturned?: boolean;
}

export interface MatchStatRowPayload {
  key: string;
  label: string;
  homeValue: string;
  awayValue: string;
}

export interface MatchLineupsResult {
  ok: boolean;
  sport: string;
  sourceLabel: string;
  matchClock?: string;
  score?: string;
  home: TeamLineupPayload;
  away: TeamLineupPayload;
  events: MatchEventPayload[];
  stats: MatchStatRowPayload[];
  hasVar: boolean;
  varSummary?: string;
}

export interface LiveMatchEventsSummaryPayload {
  eventId: string;
  yellowHome: number;
  yellowAway: number;
  redHome: number;
  redAway: number;
  subCountHome: number;
  subCountAway: number;
  latestSub?: string;
  hasVar: boolean;
  varLabel?: string;
}

interface RawAthleteEntry {
  id: string;
  name: string;
  shortName: string;
  jersey: string;
  rawPosition: string;
  rawPositionDesc: string;
  starter: boolean;
  apps: number;
  goals: number;
  assists: number;
  saves: number;
  yellowCards: number;
  redCards: number;
  subbedInMinute?: string;
  subbedOutMinute?: string;
  replacedByName?: string;
  replacesName?: string;
  varInvolved?: boolean;
  ratingHint?: number;
  headshotUrl?: string;
}

const lineupCache = new Map<string, { fetchedAt: number; result: MatchLineupsResult }>();
const liveEventsCache = new Map<string, { fetchedAt: number; summary: LiveMatchEventsSummaryPayload }>();
const teamSearchCache = new Map<string, { fetchedAt: number; teamId: string; league: string; name: string } | null>();
const clubRecentCache = new Map<
  string,
  { fetchedAt: number; formation: string; entries: RawAthleteEntry[]; officialRecent: boolean } | null
>();
const playerPhotoCache = new Map<string, string | null>();

const LINEUP_CACHE_TTL_MS = 90_000;
const LIVE_EVENTS_CACHE_TTL_MS = 20_000;
const TEAM_CACHE_TTL_MS = 60 * 60_000;
const CLUB_RECENT_CACHE_TTL_MS = 20 * 60_000;

const LEAGUE_SLUG_MAP: Array<[string, string]> = [
  ['champions league', 'uefa.champions'],
  ['ligue des champions', 'uefa.champions'],
  ['europa league', 'uefa.europa'],
  ['conference league', 'uefa.europa.conf'],
  ['premier league', 'eng.1'],
  ['laliga', 'esp.1'],
  ['la liga', 'esp.1'],
  ['serie a', 'ita.1'],
  ['ligue 1', 'fra.1'],
  ['bundesliga', 'ger.1'],
  ['liga portugal', 'por.1'],
  ['eredivisie', 'ned.1'],
  ['süper lig', 'tur.1'],
  ['super lig', 'tur.1'],
  ['saudi pro', 'ksa.1'],
  ['mls', 'usa.1'],
  ['brasileirão', 'bra.1'],
  ['brasileirao', 'bra.1'],
  ['liga profesional', 'arg.1'],
  ['copa del rey', 'esp.copa_del_rey'],
  ['fa cup', 'eng.fa'],
  ['carabao', 'eng.league_cup'],
  ['coupe de france', 'fra.coupe_de_france'],
  ['coppa italia', 'ita.coppa_italia'],
  ['dfb pokal', 'ger.dfb_pokal'],
  ['caf', 'caf.champions'],
  ['can', 'caf.nations'],
  ['afcon', 'caf.nations'],
  ['nba', 'nba'],
];

const CLUB_SEARCH_ALIASES: Record<string, string[]> = {
  om: ['Olympique de Marseille', 'Marseille'],
  'olympique marseille': ['Olympique de Marseille', 'Marseille'],
  ol: ['Olympique Lyonnais', 'Lyon'],
  'olympique lyon': ['Olympique Lyonnais', 'Lyon'],
  psg: ['Paris Saint-Germain'],
  'paris sg': ['Paris Saint-Germain'],
  asse: ['Saint-Étienne', 'Saint-Etienne'],
  'st etienne': ['Saint-Étienne'],
  losc: ['Lille'],
  'losc lille': ['Lille'],
  'ogc nice': ['Nice'],
  'rc lens': ['Lens'],
  'stade rennais': ['Rennes'],
  'stade brestois': ['Brest'],
  'stade de reims': ['Reims'],
  spurs: ['Tottenham Hotspur'],
  tottenham: ['Tottenham Hotspur'],
  'man utd': ['Manchester United'],
  'man united': ['Manchester United'],
  'man city': ['Manchester City'],
  wolves: ['Wolverhampton Wanderers'],
  'west ham': ['West Ham United'],
  brighton: ['Brighton & Hove Albion'],
  newcastle: ['Newcastle United'],
  forest: ['Nottingham Forest'],
  nottingham: ['Nottingham Forest'],
  leicester: ['Leicester City'],
  'aston villa': ['Aston Villa'],
  'crystal palace': ['Crystal Palace'],
  'fc barcelone': ['Barcelona'],
  barcelone: ['Barcelona'],
  barca: ['Barcelona'],
  'real madrid': ['Real Madrid'],
  atletico: ['Atlético Madrid'],
  'atletico madrid': ['Atlético Madrid'],
  'atletico de madrid': ['Atlético Madrid'],
  'athletic bilbao': ['Athletic Club'],
  bilbao: ['Athletic Club'],
  'real betis': ['Real Betis'],
  betis: ['Real Betis'],
  'celta vigo': ['Celta Vigo'],
  celta: ['Celta Vigo'],
  'real sociedad': ['Real Sociedad'],
  sevilla: ['Sevilla'],
  seville: ['Sevilla'],
  inter: ['Internazionale'],
  'inter milan': ['Internazionale'],
  'fc internazionale': ['Internazionale'],
  'ac milan': ['AC Milan'],
  milan: ['AC Milan'],
  'as roma': ['AS Roma'],
  roma: ['AS Roma'],
  juve: ['Juventus'],
  naples: ['Napoli'],
  napoli: ['Napoli'],
  lazio: ['Lazio'],
  atalanta: ['Atalanta'],
  fiorentina: ['Fiorentina'],
  bayern: ['Bayern Munich'],
  'bayern munich': ['Bayern Munich'],
  'bayern munchen': ['Bayern Munich'],
  dortmund: ['Borussia Dortmund'],
  bvb: ['Borussia Dortmund'],
  leverkusen: ['Bayer Leverkusen'],
  gladbach: ['Borussia Mönchengladbach'],
  'rb leipzig': ['RB Leipzig'],
  leipzig: ['RB Leipzig'],
  francfort: ['Eintracht Frankfurt'],
  'eintracht francfort': ['Eintracht Frankfurt'],
  stuttgart: ['VfB Stuttgart'],
  sporting: ['Sporting CP'],
  'sporting portugal': ['Sporting CP'],
  'sporting lisbonne': ['Sporting CP'],
  porto: ['FC Porto'],
  benfica: ['Benfica'],
  psv: ['PSV Eindhoven'],
  ajax: ['Ajax'],
  feyenoord: ['Feyenoord'],
  galatasaray: ['Galatasaray'],
  fenerbahce: ['Fenerbahçe'],
  besiktas: ['Beşiktaş'],
  'al nassr': ['Al Nassr'],
  'al hilal': ['Al Hilal'],
  'al ittihad': ['Al Ittihad'],
  'al ahly': ['Al Ahly'],
  wydad: ['Wydad AC'],
  'tp mazembe': ['TP Mazembe'],
  flamengo: ['Flamengo'],
  palmeiras: ['Palmeiras'],
  botafogo: ['Botafogo'],
  'river plate': ['River Plate'],
  'boca juniors': ['Boca Juniors'],
  lakers: ['Los Angeles Lakers'],
  celtics: ['Boston Celtics'],
  warriors: ['Golden State Warriors'],
  nuggets: ['Denver Nuggets'],
  bucks: ['Milwaukee Bucks'],
  knicks: ['New York Knicks'],
  heat: ['Miami Heat'],
  suns: ['Phoenix Suns'],
  mavs: ['Dallas Mavericks'],
  thunder: ['Oklahoma City Thunder'],
};

const TOP_LEAGUES = new Set([
  'eng.1',
  'esp.1',
  'fra.1',
  'ita.1',
  'ger.1',
  'por.1',
  'ned.1',
  'tur.1',
  'ksa.1',
  'usa.1',
  'bra.1',
  'arg.1',
  'eng.2',
  'esp.2',
  'fra.2',
  'ita.2',
  'ger.2',
  'uefa.champions',
  'uefa.europa',
  'uefa.europa.conf',
  'caf.champions',
  'caf.confed',
  'conmebol.libertadores',
  'fifa.world',
  'nba',
]);

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 7000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'WeScoreSportsApp/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanClubNameForCompare(name: string): string {
  return normalizeText(name)
    .replace(
      /\b(fc|cf|sc|ac|as|us|ss|rc|cd|ud|sd|afc|bfc|ogc|vfl|vfb|rb|bk|if|ik|fk|sk|ok|deportivo|real|club|sporting|olympique|stade|united|city|athletic|atletico)\b/g,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanShortPlayerName(fullName: string): string {
  const clean = fullName.trim();
  if (!clean) return 'Joueur';
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return clean.slice(0, 14);
  if (parts.length === 2 && clean.length <= 13) return clean;
  const last = parts[parts.length - 1];
  const prev = parts[parts.length - 2];
  if (/^(de|da|do|dos|van|von|el|al|di|la|le|ben|ibn)$/i.test(prev) && parts.length >= 2) {
    return `${prev} ${last}`.slice(0, 15);
  }
  return last.slice(0, 14);
}

function classifyPosition(rawAbbr: string, rawDesc: string, sport: string): {
  roleGroup: 'GK' | 'DEF' | 'MID' | 'FWD';
  frPos: string;
} {
  if (sport === 'Basketball') {
    const a = rawAbbr.toUpperCase();
    if (a === 'PG' || a === 'G') return { roleGroup: 'GK', frPos: 'MJ' };
    if (a === 'SG') return { roleGroup: 'DEF', frPos: 'AR' };
    if (a === 'SF' || a === 'F') return { roleGroup: 'MID', frPos: 'AI' };
    if (a === 'PF') return { roleGroup: 'MID', frPos: 'AF' };
    return { roleGroup: 'FWD', frPos: 'P' };
  }

  const abbr = rawAbbr.toUpperCase().trim();
  const desc = rawDesc.toLowerCase();

  if (abbr === 'G' || abbr === 'GK' || desc.includes('goalkeeper')) {
    return { roleGroup: 'GK', frPos: 'G' };
  }
  if (abbr === 'LB' || abbr === 'LWB' || desc.includes('left back') || desc.includes('left-back')) {
    return { roleGroup: 'DEF', frPos: 'DG' };
  }
  if (abbr === 'RB' || abbr === 'RWB' || desc.includes('right back') || desc.includes('right-back')) {
    return { roleGroup: 'DEF', frPos: 'DD' };
  }
  if (abbr === 'D' || abbr === 'CB' || abbr === 'DC' || desc.includes('defender') || desc.includes('back')) {
    return { roleGroup: 'DEF', frPos: 'DC' };
  }
  if (abbr === 'CDM' || abbr === 'DM' || desc.includes('defensive mid')) {
    return { roleGroup: 'MID', frPos: 'MDC' };
  }
  if (abbr === 'CAM' || abbr === 'AM' || desc.includes('attacking mid')) {
    return { roleGroup: 'MID', frPos: 'MOC' };
  }
  if (abbr === 'LM' || desc.includes('left mid')) {
    return { roleGroup: 'MID', frPos: 'MG' };
  }
  if (abbr === 'RM' || desc.includes('right mid')) {
    return { roleGroup: 'MID', frPos: 'MD' };
  }
  if (abbr === 'M' || abbr === 'CM' || desc.includes('midfield')) {
    return { roleGroup: 'MID', frPos: 'MC' };
  }
  if (abbr === 'LW' || abbr === 'LF' || desc.includes('left wing')) {
    return { roleGroup: 'FWD', frPos: 'AG' };
  }
  if (abbr === 'RW' || abbr === 'RF' || desc.includes('right wing')) {
    return { roleGroup: 'FWD', frPos: 'AD' };
  }
  if (abbr === 'F' || abbr === 'ST' || abbr === 'CF' || desc.includes('forward') || desc.includes('striker')) {
    return { roleGroup: 'FWD', frPos: 'BU' };
  }

  return { roleGroup: 'MID', frPos: 'MC' };
}

function computeRatingAndPoints(entry: RawAthleteEntry, isOfficialMatch: boolean): {
  rating: number;
  points: number;
} {
  if (entry.ratingHint && entry.ratingHint >= 4 && entry.ratingHint <= 10) {
    const clamped = Number(entry.ratingHint.toFixed(1));
    return { rating: clamped, points: Math.round(clamped * 10) };
  }

  let base = isOfficialMatch ? 6.6 : 6.5;
  if (entry.apps > 0) {
    base += Math.min(0.6, entry.apps * 0.04);
  }
  if (isOfficialMatch) {
    base += Math.min(1.5, entry.goals * 0.75);
    base += Math.min(0.95, entry.assists * 0.55);
  } else {
    const perAppGoals = entry.apps > 0 ? entry.goals / Math.max(1, entry.apps) : entry.goals * 0.2;
    const perAppAssists = entry.apps > 0 ? entry.assists / Math.max(1, entry.apps) : entry.assists * 0.2;
    base += Math.min(1.3, perAppGoals * 1.4);
    base += Math.min(0.9, perAppAssists * 1.15);
  }
  base += Math.min(0.85, (entry.saves || 0) * 0.05);
  base -= Math.min(0.85, entry.yellowCards * 0.15 + entry.redCards * 0.65);

  const rating = Number(Math.min(9.6, Math.max(5.5, base)).toFixed(1));
  return {
    rating,
    points: Math.round(rating * 10),
  };
}

function getHorizontalCols(count: number): number[] {
  if (count <= 1) return [50];
  if (count === 2) return [34, 66];
  if (count === 3) return [20, 50, 80];
  if (count === 4) return [13, 38, 62, 87];
  if (count === 5) return [10, 30, 50, 70, 90];
  const step = 80 / (count - 1);
  return Array.from({ length: count }, (_, i) => Math.round(10 + i * step));
}

function buildFormationLines(formation: string, sport: string): number[] {
  if (sport === 'Basketball') return [1, 2, 2];
  const parts = formation
    .split(/[-–]/)
    .map((n) => parseInt(n.trim(), 10))
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 6);
  const sum = parts.reduce((acc, v) => acc + v, 0);
  if (parts.length >= 2 && sum === 10) {
    return [1, ...parts];
  }
  return [1, 4, 3, 3];
}

function mapRawToPayload(
  p: RawAthleteEntry,
  sport: string,
  isOfficialMatch: boolean,
  starter: boolean,
  slotRow: number,
  slotCol: number,
  fallbackJersey: string
): LineupPlayerPayload {
  const classified = classifyPosition(p.rawPosition, p.rawPositionDesc, sport);
  const { rating, points } = computeRatingAndPoints(p, isOfficialMatch);
  return {
    id: p.id,
    name: p.name,
    shortName: cleanShortPlayerName(p.name),
    jersey: p.jersey || fallbackJersey,
    position: classified.frPos,
    roleGroup: classified.roleGroup,
    photoUrl: p.headshotUrl,
    rating,
    points,
    appearances: p.apps,
    goals: p.goals,
    assists: p.assists,
    saves: p.saves || undefined,
    yellowCards: p.yellowCards > 0 ? p.yellowCards : undefined,
    redCards: p.redCards > 0 ? p.redCards : undefined,
    subbedInMinute: p.subbedInMinute,
    subbedOutMinute: p.subbedOutMinute,
    replacedByName: p.replacedByName,
    replacesName: p.replacesName,
    varInvolved: p.varInvolved || undefined,
    starter,
    slotRow,
    slotCol,
  };
}

function assignStartersToFormation(
  athletes: RawAthleteEntry[],
  formationRaw: string,
  sport: string,
  isOfficialMatch: boolean
): { starters: LineupPlayerPayload[]; substitutes: LineupPlayerPayload[]; formation: string } {
  const maxStarters = sport === 'Basketball' ? 5 : 11;

  const seenNames = new Set<string>();
  const uniqueAthletes = athletes.filter((a) => {
    const key = normalizeText(a.name);
    if (!key || seenNames.has(key)) return false;
    seenNames.add(key);
    return true;
  });

  if (uniqueAthletes.length === 0) {
    return {
      starters: [],
      substitutes: [],
      formation: sport === 'Basketball' ? '5 Majeur' : formationRaw || '4-3-3',
    };
  }

  let starterEntries: RawAthleteEntry[] = [];
  let subEntries: RawAthleteEntry[] = [];

  const markedStarters = uniqueAthletes.filter((a) => a.starter);
  if (markedStarters.length >= maxStarters) {
    starterEntries = markedStarters.slice(0, maxStarters);
    const starterIds = new Set(starterEntries.map((s) => `${s.id}::${s.name}`));
    subEntries = uniqueAthletes
      .filter((a) => !starterIds.has(`${a.id}::${a.name}`))
      .sort((a, b) => {
        // Put subbed-in players first on the bench for instant visibility
        const aIn = a.subbedInMinute ? 1 : 0;
        const bIn = b.subbedInMinute ? 1 : 0;
        if (bIn !== aIn) return bIn - aIn;
        return b.goals - a.goals || b.apps - a.apps;
      })
      .slice(0, 9);
  } else {
    const ranked = [...uniqueAthletes].sort((a, b) => {
      const scoreA = a.apps * 10 + a.goals * 4 + a.assists * 3 + (a.saves > 0 ? 8 : 0);
      const scoreB = b.apps * 10 + b.goals * 4 + b.assists * 3 + (b.saves > 0 ? 8 : 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return (parseInt(a.jersey, 10) || 99) - (parseInt(b.jersey, 10) || 99);
    });

    if (sport === 'Basketball') {
      starterEntries = ranked.slice(0, 5);
      subEntries = ranked.slice(5, 11);
    } else {
      const gks = ranked.filter((p) => classifyPosition(p.rawPosition, p.rawPositionDesc, sport).roleGroup === 'GK');
      const defs = ranked.filter((p) => classifyPosition(p.rawPosition, p.rawPositionDesc, sport).roleGroup === 'DEF');
      const mids = ranked.filter((p) => classifyPosition(p.rawPosition, p.rawPositionDesc, sport).roleGroup === 'MID');
      const fwds = ranked.filter((p) => classifyPosition(p.rawPosition, p.rawPositionDesc, sport).roleGroup === 'FWD');

      const picked: RawAthleteEntry[] = [];
      const pickedSet = new Set<string>();
      const pushFrom = (pool: RawAthleteEntry[], needed: number) => {
        for (const item of pool) {
          if (picked.length >= 11 || needed <= 0) break;
          const k = `${item.id}::${item.name}`;
          if (pickedSet.has(k)) continue;
          pickedSet.add(k);
          picked.push(item);
          needed--;
        }
      };

      pushFrom(gks, 1);
      pushFrom(defs, 4);
      pushFrom(mids, 3);
      pushFrom(fwds, 3);
      if (picked.length < 11) {
        pushFrom(ranked, 11 - picked.length);
      }

      starterEntries = picked.slice(0, 11);
      subEntries = ranked.filter((p) => !pickedSet.has(`${p.id}::${p.name}`)).slice(0, 8);
    }
  }

  const lines = buildFormationLines(formationRaw, sport);
  const resolvedFormation = sport === 'Basketball' ? '5 Majeur' : lines.slice(1).join('-');

  const roleOrder: Record<'GK' | 'DEF' | 'MID' | 'FWD', number> = {
    GK: 0,
    DEF: 1,
    MID: 2,
    FWD: 3,
  };
  const orderedStarters = [...starterEntries].sort((a, b) => {
    const ca = classifyPosition(a.rawPosition, a.rawPositionDesc, sport);
    const cb = classifyPosition(b.rawPosition, b.rawPositionDesc, sport);
    if (roleOrder[ca.roleGroup] !== roleOrder[cb.roleGroup]) {
      return roleOrder[ca.roleGroup] - roleOrder[cb.roleGroup];
    }
    const flankWeight = (fr: string) =>
      fr.endsWith('G') ? 0 : fr.endsWith('D') ? 2 : 1;
    return flankWeight(ca.frPos) - flankWeight(cb.frPos);
  });

  const mappedStarters: LineupPlayerPayload[] = [];
  let cursor = 0;

  lines.forEach((lineCount, rowIdx) => {
    const rowPlayers = orderedStarters.slice(cursor, cursor + lineCount);
    cursor += lineCount;
    const cols = getHorizontalCols(rowPlayers.length);

    rowPlayers.forEach((p, colIdx) => {
      mappedStarters.push(
        mapRawToPayload(p, sport, isOfficialMatch, true, rowIdx, cols[colIdx] ?? 50, String(colIdx + 1))
      );
    });
  });

  const mappedSubs: LineupPlayerPayload[] = subEntries.map((p) =>
    mapRawToPayload(p, sport, isOfficialMatch, false, -1, 50, '-')
  );

  return {
    starters: mappedStarters,
    substitutes: mappedSubs,
    formation: resolvedFormation,
  };
}

function isSportsPersonDescription(desc: string | undefined): boolean {
  if (!desc) return false;
  const d = desc.toLowerCase();
  return (
    d.includes('footballer') ||
    d.includes('footballeu') ||
    d.includes('soccer') ||
    d.includes('goalkeeper') ||
    d.includes('gardien') ||
    d.includes('midfielder') ||
    d.includes('defender') ||
    d.includes('forward') ||
    d.includes('striker') ||
    d.includes('winger') ||
    d.includes('basketball') ||
    d.includes('basketteu') ||
    d.includes('joueur') ||
    d.includes('athlete') ||
    d.includes('sportif') ||
    d.includes('futebol') ||
    d.includes('rugby')
  );
}

interface WikiBatchQueryResponse {
  query?: {
    normalized?: Array<{ from: string; to: string }>;
    redirects?: Array<{ from: string; to: string }>;
    pages?: Record<
      string,
      {
        title?: string;
        description?: string;
        thumbnail?: { source?: string };
      }
    >;
  };
}

async function applyWikipediaBatchLookup(
  wikiHost: 'en.wikipedia.org' | 'fr.wikipedia.org',
  chunk: LineupPlayerPayload[],
  sport: string
): Promise<boolean> {
  if (chunk.length === 0) return true;
  const titlesParam = chunk.map((p) => p.name.trim()).join('|');
  const url =
    `https://${wikiHost}/w/api.php?action=query&titles=${encodeURIComponent(titlesParam)}` +
    `&prop=pageimages|description&piprop=thumbnail&pithumbsize=200&redirects=1&format=json`;

  const data = await fetchJsonWithTimeout<WikiBatchQueryResponse>(url, 6000);
  if (!data?.query?.pages) return false;

  const normMap = new Map<string, string>();
  (data.query.normalized || []).forEach((n) => normMap.set(n.from, n.to));
  const redirMap = new Map<string, string>();
  (data.query.redirects || []).forEach((r) => redirMap.set(r.from, r.to));

  const pageByTitle = new Map<string, { description?: string; thumb?: string }>();
  Object.values(data.query.pages).forEach((pg) => {
    if (!pg.title) return;
    pageByTitle.set(normalizeText(pg.title), {
      description: pg.description,
      thumb: pg.thumbnail?.source,
    });
  });

  for (const p of chunk) {
    let resolvedTitle = normMap.get(p.name.trim()) || p.name.trim();
    resolvedTitle = redirMap.get(resolvedTitle) || resolvedTitle;
    const hit = pageByTitle.get(normalizeText(resolvedTitle));
    const cacheKey = `${sport}::${normalizeText(p.name)}`;

    if (hit?.thumb && isSportsPersonDescription(hit.description)) {
      p.photoUrl = hit.thumb;
      playerPhotoCache.set(cacheKey, hit.thumb);
    }
  }
  return true;
}

async function findPlayerWebPhoto(
  playerName: string,
  clubName: string,
  sport: string
): Promise<string | null> {
  const roleWord = sport === 'Basketball' ? 'basketball' : 'footballer';
  const queries = [
    `"${playerName}" ${clubName}`,
    `"${playerName}" ${roleWord}`,
  ];

  const tokens = normalizeText(playerName)
    .split(/\s+/)
    .filter((t) => t.length >= 3);
  const clubTokens = normalizeText(clubName)
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  for (const q of queries) {
    const u = `https://www.bing.com/images/search?q=${encodeURIComponent(q)}&form=HDRSC2`;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      const res = await fetch(u, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
        },
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (!res.ok) continue;
      const html = await res.text();
      const cards = [...html.matchAll(/\bm="(\{&quot;[^"]+&quot;\})"/g)]
        .map((m) => {
          try {
            return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')) as {
              t?: string;
              murl?: string;
              turl?: string;
              purl?: string;
            };
          } catch {
            return null;
          }
        })
        .filter((c): c is { t?: string; murl: string; turl: string; purl?: string } =>
          Boolean(c && c.murl && c.turl)
        );

      const scored = cards
        .filter(
          (c) =>
            !/alamy|gettyimages|shutterstock|istockphoto|dreamstime|123rf|depositphotos|vecteezy|besoccer/i.test(
              `${c.murl} ${c.purl || ''}`
            )
        )
        .map((c) => {
          const hay = normalizeText(`${c.t || ''} ${c.murl} ${c.purl || ''}`);
          const nameHits = tokens.filter((tk) => hay.includes(tk)).length;
          const clubHits = clubTokens.filter((tk) => hay.includes(tk)).length;
          const sportsMatch =
            /foot|soccer|goal|player|joueur|club|fc|caf|uefa|fifa|nba|basket|espn|transfermarkt|wikimedia|instagram|facebook|x\.com|twitter/i.test(
              hay
            )
              ? 2
              : 0;
          const score = nameHits * 5 + clubHits * 2 + sportsMatch;
          return { c, nameHits, clubHits, score };
        })
        .filter((x) => {
          if (tokens.length <= 1) {
            return x.nameHits >= 1 && (x.clubHits >= 1 || x.score >= 7);
          }
          return x.nameHits >= 2 || (x.nameHits >= 1 && x.clubHits >= 1);
        })
        .sort((a, b) => b.score - a.score);

      if (scored[0]?.c.turl) {
        return scored[0].c.turl;
      }
    } catch {
      // Ignore transient query failure and continue
    }
  }

  return null;
}

async function batchResolveVerifiedPhotos(
  entries: Array<{ player: LineupPlayerPayload; club: string }>,
  sport: string
): Promise<void> {
  const targets = entries.filter((e) => !e.player.photoUrl);
  if (targets.length === 0) return;

  const uncached: Array<{ player: LineupPlayerPayload; club: string }> = [];
  for (const item of targets) {
    const key = `${sport}::${normalizeText(item.player.name)}`;
    if (playerPhotoCache.has(key)) {
      const cachedUrl = playerPhotoCache.get(key);
      if (cachedUrl) item.player.photoUrl = cachedUrl;
    } else {
      uncached.push(item);
    }
  }

  if (uncached.length === 0) return;

  for (let i = 0; i < uncached.length; i += 35) {
    const chunk = uncached.slice(i, i + 35).map((u) => u.player);
    await applyWikipediaBatchLookup('en.wikipedia.org', chunk, sport);
  }

  const stillMissingWiki = uncached
    .filter((u) => !u.player.photoUrl)
    .slice(0, 35)
    .map((u) => u.player);
  if (stillMissingWiki.length > 0) {
    await applyWikipediaBatchLookup('fr.wikipedia.org', stillMissingWiki, sport);
  }

  const webTargets = uncached.filter((u) => !u.player.photoUrl);
  if (webTargets.length > 0) {
    let cursor = 0;
    const workers = Array.from({ length: Math.min(5, webTargets.length) }, async () => {
      while (cursor < webTargets.length) {
        const idx = cursor++;
        const { player, club } = webTargets[idx];
        const foundUrl = await findPlayerWebPhoto(player.name, club, sport);
        const cacheKey = `${sport}::${normalizeText(player.name)}`;
        if (foundUrl) {
          player.photoUrl = foundUrl;
          playerPhotoCache.set(cacheKey, foundUrl);
        } else {
          playerPhotoCache.set(cacheKey, null);
        }
      }
    });
    await Promise.all(workers);
  }
}

function resolveEspnLeagueSlug(leagueName: string, sport: string): string {
  if (sport === 'Basketball') return 'nba';
  const low = leagueName.toLowerCase();
  for (const [needle, slug] of LEAGUE_SLUG_MAP) {
    if (low.includes(needle)) return slug;
  }
  return 'all';
}

function parseStatsObject(statsList?: Array<{ name?: string; value?: number; displayValue?: string }>): Record<string, number> {
  const out: Record<string, number> = {};
  (statsList || []).forEach((s) => {
    if (s.name) {
      const num = Number(s.value);
      out[s.name] = Number.isFinite(num) ? num : parseFloat(String(s.displayValue || '0')) || 0;
    }
  });
  return out;
}

interface EspnSummaryRosterBlock {
  homeAway?: string;
  formation?: string;
  team?: { id?: string; displayName?: string; shortDisplayName?: string };
  roster?: Array<{
    starter?: boolean;
    subbedIn?: boolean;
    subbedOut?: boolean;
    jersey?: string;
    position?: { abbreviation?: string; displayName?: string };
    athlete?: {
      id?: string;
      displayName?: string;
      shortName?: string;
      headshot?: { href?: string } | string;
    };
    stats?: Array<{ name?: string; value?: number; displayValue?: string }>;
  }>;
}

interface EspnSummaryKeyEvent {
  id?: string;
  type?: { id?: string; text?: string };
  clock?: { displayValue?: string };
  team?: { id?: string; displayName?: string };
  text?: string;
  shortText?: string;
  scoringPlay?: boolean;
  participants?: Array<{
    athlete?: { id?: string; displayName?: string; shortName?: string };
  }>;
}

interface EspnSummaryCommentary {
  id?: string;
  time?: { displayValue?: string };
  text?: string;
  play?: {
    id?: string;
    text?: string;
    clock?: { displayValue?: string };
    type?: { text?: string };
  };
}

interface EspnSummaryBoxscoreTeam {
  homeAway?: string;
  team?: { id?: string; displayName?: string };
  statistics?: Array<{
    name?: string;
    displayValue?: string;
    label?: string;
  }>;
}

interface EspnSummaryResponse {
  header?: {
    competitions?: Array<{
      status?: {
        displayClock?: string;
        type?: { name?: string; state?: string; shortDetail?: string; detail?: string };
      };
      competitors?: Array<{
        id?: string;
        homeAway?: string;
        score?: string;
        team?: { id?: string; displayName?: string; shortDisplayName?: string };
      }>;
    }>;
  };
  rosters?: EspnSummaryRosterBlock[];
  keyEvents?: EspnSummaryKeyEvent[];
  commentary?: EspnSummaryCommentary[];
  boxscore?: {
    teams?: EspnSummaryBoxscoreTeam[];
  };
}

function parseMinuteOrder(clock: string): number {
  const clean = clock.replace(/['\s]/g, '');
  const parts = clean.split('+').map((x) => parseInt(x, 10) || 0);
  return (parts[0] || 0) * 100 + (parts[1] || 0);
}

function teamMatchesNormalized(candidate: string, target: string): boolean {
  const cNorm = normalizeText(candidate);
  const tNorm = normalizeText(target);
  if (!cNorm || !tNorm) return false;
  if (cNorm === tNorm) return true;

  const aliases = CLUB_SEARCH_ALIASES[tNorm] || [];
  if (aliases.some((a) => normalizeText(a) === cNorm || cNorm.includes(normalizeText(a)))) {
    return true;
  }

  const cClean = cleanClubNameForCompare(candidate);
  const tClean = cleanClubNameForCompare(target);
  if (cClean && tClean) {
    if (cClean === tClean) return true;
    if (cClean.length >= 4 && tClean.includes(cClean)) return true;
    if (tClean.length >= 4 && cClean.includes(tClean)) return true;
  }
  return false;
}

function parseRosterBlockToEntries(block: EspnSummaryRosterBlock): {
  formation: string;
  entries: RawAthleteEntry[];
} {
  const entries: RawAthleteEntry[] = (block.roster || [])
    .filter((item) => item.athlete?.displayName)
    .map((item, idx) => {
      const st = parseStatsObject(item.stats);
      const headshot =
        typeof item.athlete?.headshot === 'string'
          ? item.athlete.headshot
          : item.athlete?.headshot?.href;
      return {
        id: String(item.athlete?.id || `esp_${idx}`),
        name: String(item.athlete?.displayName || ''),
        shortName: String(item.athlete?.shortName || item.athlete?.displayName || ''),
        jersey: String(item.jersey || ''),
        rawPosition: String(item.position?.abbreviation || ''),
        rawPositionDesc: String(item.position?.displayName || ''),
        starter: Boolean(item.starter),
        apps: st.appearances || 1,
        goals: st.totalGoals || st.points || 0,
        assists: st.goalAssists || st.assists || 0,
        saves: st.saves || 0,
        yellowCards: st.yellowCards || 0,
        redCards: st.redCards || 0,
        subbedInMinute: item.subbedIn ? 'Entré' : undefined,
        subbedOutMinute: item.subbedOut ? 'Sorti' : undefined,
        headshotUrl: headshot,
      };
    });

  return {
    formation: block.formation || '4-3-3',
    entries,
  };
}

function formatFrenchVarSummary(rawText: string): { label: string; isOverturned: boolean } {
  const low = rawText.toLowerCase();
  if (low.includes('overturned') || low.includes('no goal') || low.includes('disallowed')) {
    return { label: 'But annulé après vérification VAR', isOverturned: true };
  }
  if (low.includes('no penalty')) {
    return { label: 'VAR : Pas de penalty confirmé', isOverturned: true };
  }
  if (low.includes('var decision: penalty') || low.includes('penalty awarded')) {
    return { label: 'VAR : Penalty accordé', isOverturned: false };
  }
  if (low.includes('red card') && (low.includes('upgraded') || low.includes('var'))) {
    return { label: 'VAR : Décision carton rouge', isOverturned: false };
  }
  if (low.includes('goal confirmed') || low.includes('var decision: goal')) {
    return { label: 'But validé après vérification VAR', isOverturned: false };
  }
  return { label: `Vérification VAR : ${rawText.slice(0, 95)}`, isOverturned: false };
}

function extractEventsAndStatsFromSummary(
  summaryData: EspnSummaryResponse,
  homeTeamName: string,
  awayTeamName: string,
  homeEntries: RawAthleteEntry[],
  awayEntries: RawAthleteEntry[],
  sport: string
): {
  matchClock?: string;
  score?: string;
  events: MatchEventPayload[];
  stats: MatchStatRowPayload[];
  hasVar: boolean;
  varSummary?: string;
  latestSubText?: string;
} {
  const comp = summaryData.header?.competitions?.[0];
  const competitors = comp?.competitors || [];
  let homeComp = competitors.find((c) =>
    teamMatchesNormalized(c.team?.displayName || c.team?.shortDisplayName || '', homeTeamName)
  );
  let awayComp = competitors.find(
    (c) =>
      c !== homeComp &&
      teamMatchesNormalized(c.team?.displayName || c.team?.shortDisplayName || '', awayTeamName)
  );
  if (!homeComp) {
    homeComp = competitors.find((c) => c !== awayComp && c.homeAway === 'home') || competitors[0];
  }
  if (!awayComp) {
    awayComp = competitors.find((c) => c !== homeComp) || competitors[1];
  }

  const homeTeamId = String(homeComp?.team?.id || homeComp?.id || '');
  const awayTeamId = String(awayComp?.team?.id || awayComp?.id || '');
  const homeOfficialName = homeComp?.team?.displayName || homeTeamName;
  const awayOfficialName = awayComp?.team?.displayName || awayTeamName;

  const matchClock = comp?.status?.type?.shortDetail || comp?.status?.displayClock;
  const score =
    homeComp?.score !== undefined && awayComp?.score !== undefined
      ? `${homeComp.score}-${awayComp.score}`
      : undefined;

  const resolveSide = (teamObj?: { id?: string; displayName?: string }): 'home' | 'away' | 'neutral' => {
    if (!teamObj) return 'neutral';
    if (teamObj.id && homeTeamId && String(teamObj.id) === homeTeamId) return 'home';
    if (teamObj.id && awayTeamId && String(teamObj.id) === awayTeamId) return 'away';
    const d = teamObj.displayName || '';
    if (d && teamMatchesNormalized(d, homeOfficialName)) return 'home';
    if (d && teamMatchesNormalized(d, awayOfficialName)) return 'away';
    if (d && teamMatchesNormalized(d, homeTeamName)) return 'home';
    if (d && teamMatchesNormalized(d, awayTeamName)) return 'away';
    return 'neutral';
  };

  const findEntry = (
    side: 'home' | 'away' | 'neutral',
    athleteId?: string,
    athleteName?: string
  ): RawAthleteEntry | undefined => {
    const pools =
      side === 'home'
        ? [homeEntries]
        : side === 'away'
        ? [awayEntries]
        : [homeEntries, awayEntries];
    for (const pool of pools) {
      if (athleteId) {
        const byId = pool.find((e) => e.id === athleteId);
        if (byId) return byId;
      }
      if (athleteName) {
        const normTarget = normalizeText(athleteName);
        const byName = pool.find(
          (e) =>
            normalizeText(e.name) === normTarget ||
            normalizeText(e.shortName) === normTarget
        );
        if (byName) return byName;
      }
    }
    return undefined;
  };

  const events: MatchEventPayload[] = [];
  let latestSubText: string | undefined;

  // 1. Parse keyEvents (Goals, Yellow Cards, Red Cards, Substitutions)
  for (let i = 0; i < (summaryData.keyEvents || []).length; i++) {
    const ev = summaryData.keyEvents![i];
    const typeText = (ev.type?.text || '').toLowerCase();
    const rawText = ev.text || ev.shortText || ev.type?.text || '';
    const minute = ev.clock?.displayValue || '';
    const side = resolveSide(ev.team);
    const evTeamName =
      side === 'home' ? homeTeamName : side === 'away' ? awayTeamName : ev.team?.displayName;

    const p0 = ev.participants?.[0]?.athlete;
    const p1 = ev.participants?.[1]?.athlete;

    if (typeText.includes('substitution')) {
      let inId = p0?.id ? String(p0.id) : undefined;
      let inName = p0?.displayName || p0?.shortName || '';
      let outId = p1?.id ? String(p1.id) : undefined;
      let outName = p1?.displayName || p1?.shortName || '';

      // Verify order against ESPN text: "Substitution, Team. PlayerIN replaces PlayerOUT."
      const subTextMatch = rawText.match(/substitution[^.]*\.\s*(.+?)\s+replaces\s+(.+?)\.?$/i);
      if (subTextMatch) {
        const txtIn = subTextMatch[1].trim();
        const txtOut = subTextMatch[2].trim();
        if (inName && normalizeText(inName) !== normalizeText(txtIn) && normalizeText(outName) === normalizeText(txtIn)) {
          [inId, outId] = [outId, inId];
          [inName, outName] = [outName, inName];
        } else if (!inName || !outName) {
          inName = inName || txtIn;
          outName = outName || txtOut;
        }
      }

      const inEntry = findEntry(side, inId, inName);
      const outEntry = findEntry(side, outId, outName);

      if (inEntry) {
        inEntry.subbedInMinute = minute || 'Entré';
        if (outName) inEntry.replacesName = cleanShortPlayerName(outName);
      }
      if (outEntry) {
        outEntry.subbedOutMinute = minute || 'Sorti';
        if (inName) outEntry.replacedByName = cleanShortPlayerName(inName);
      }

      const shortIn = inName ? cleanShortPlayerName(inName) : 'Entrant';
      const shortOut = outName ? cleanShortPlayerName(outName) : 'Sortant';
      const subSummary = `${shortIn} ⇄ ${shortOut}${minute ? ` ${minute}` : ''}`;
      latestSubText = subSummary;

      events.push({
        id: ev.id || `sub_${i}`,
        type: 'sub',
        minute,
        side,
        teamName: evTeamName,
        primaryPlayer: inName || undefined,
        secondaryPlayer: outName || undefined,
        detailText: `Entrée : ${shortIn} · Sortie : ${shortOut}`,
      });
    } else if (typeText.includes('yellow')) {
      const playerName = p0?.displayName || p0?.shortName || '';
      const entry = findEntry(side, p0?.id ? String(p0.id) : undefined, playerName);
      if (entry && entry.yellowCards === 0) entry.yellowCards = 1;

      events.push({
        id: ev.id || `yc_${i}`,
        type: 'yellow',
        minute,
        side,
        teamName: evTeamName,
        primaryPlayer: playerName || undefined,
        detailText: `Carton jaune · ${playerName || evTeamName || 'Joueur'}`,
      });
    } else if (typeText.includes('red')) {
      const playerName = p0?.displayName || p0?.shortName || '';
      const entry = findEntry(side, p0?.id ? String(p0.id) : undefined, playerName);
      if (entry && entry.redCards === 0) entry.redCards = 1;

      events.push({
        id: ev.id || `rc_${i}`,
        type: 'red',
        minute,
        side,
        teamName: evTeamName,
        primaryPlayer: playerName || undefined,
        detailText: typeText.includes('second')
          ? `2e jaune / Carton rouge · ${playerName || evTeamName || 'Joueur'}`
          : `Carton rouge · ${playerName || evTeamName || 'Joueur'}`,
      });
    } else if (typeText.includes('goal') || ev.scoringPlay) {
      const scorerName = p0?.displayName || p0?.shortName || '';
      const assistName = p1?.displayName || p1?.shortName || '';
      const isPenalty = typeText.includes('penalty');
      const isOwnGoal = typeText.includes('own goal');

      const scorerEntry = findEntry(side, p0?.id ? String(p0.id) : undefined, scorerName);
      if (scorerEntry && scorerEntry.goals === 0 && !isOwnGoal) {
        scorerEntry.goals = 1;
      }
      if (assistName) {
        const assistEntry = findEntry(side, p1?.id ? String(p1.id) : undefined, assistName);
        if (assistEntry && assistEntry.assists === 0) {
          assistEntry.assists = 1;
        }
      }

      const tag = isPenalty ? ' (Pénalty)' : isOwnGoal ? ' (CSC)' : '';
      events.push({
        id: ev.id || `goal_${i}`,
        type: 'goal',
        minute,
        side,
        teamName: evTeamName,
        primaryPlayer: scorerName || undefined,
        secondaryPlayer: assistName || undefined,
        detailText: `But${tag} · ${scorerName || evTeamName || 'Équipe'}${
          assistName ? ` (Passe : ${cleanShortPlayerName(assistName)})` : ''
        }`,
        isPenalty,
        isOwnGoal,
      });
    }
  }

  // 2. Parse commentary for authentic VAR checks & decisions
  const varRegex = /\bvar\b|video assistant|overturn|var decision|var review/i;
  const seenVarMinutes = new Set<string>();
  const varEvents: MatchEventPayload[] = [];

  for (let i = 0; i < (summaryData.commentary || []).length; i++) {
    const c = summaryData.commentary![i];
    const txt = (c.text || c.play?.text || '').trim();
    if (!txt || !varRegex.test(txt)) continue;

    const minute = (c.time?.displayValue || c.play?.clock?.displayValue || '').trim();
    const { label, isOverturned } = formatFrenchVarSummary(txt);
    const dedupeKey = `${minute}::${isOverturned ? 'ov' : 'ok'}`;
    if (seenVarMinutes.has(dedupeKey)) continue;
    seenVarMinutes.add(dedupeKey);

    let side: 'home' | 'away' | 'neutral' = 'neutral';
    const txtNorm = normalizeText(txt);
    const hClean = cleanClubNameForCompare(homeTeamName);
    const aClean = cleanClubNameForCompare(awayTeamName);
    if (hClean.length >= 3 && txtNorm.includes(hClean)) side = 'home';
    else if (aClean.length >= 3 && txtNorm.includes(aClean)) side = 'away';

    // Mark involved players on pitch/bench if mentioned in VAR text
    for (const entry of [...homeEntries, ...awayEntries]) {
      const shortN = normalizeText(entry.shortName);
      const fullN = normalizeText(entry.name);
      if ((fullN.length >= 4 && txtNorm.includes(fullN)) || (shortN.length >= 4 && txtNorm.includes(shortN))) {
        entry.varInvolved = true;
      }
    }

    varEvents.push({
      id: c.id || `var_${i}`,
      type: 'var',
      minute,
      side,
      teamName: side === 'home' ? homeTeamName : side === 'away' ? awayTeamName : 'Arbitrage VAR',
      detailText: label,
      isOverturned,
    });
  }

  events.push(...varEvents);

  // Chronological sort (earliest minute first)
  events.sort((a, b) => parseMinuteOrder(a.minute) - parseMinuteOrder(b.minute));

  // 3. Parse boxscore team stats
  const stats: MatchStatRowPayload[] = [];
  const boxTeams = summaryData.boxscore?.teams || [];
  if (boxTeams.length >= 2) {
    const homeBox =
      (homeTeamId
        ? boxTeams.find((t) => t.team?.id && String(t.team.id) === homeTeamId)
        : undefined) ||
      boxTeams.find((t) => teamMatchesNormalized(t.team?.displayName || '', homeTeamName)) ||
      boxTeams.find((t) => t.homeAway === 'home') ||
      boxTeams[0];
    const awayBox =
      (awayTeamId
        ? boxTeams.find((t) => t !== homeBox && t.team?.id && String(t.team.id) === awayTeamId)
        : undefined) ||
      boxTeams.find((t) => t !== homeBox && teamMatchesNormalized(t.team?.displayName || '', awayTeamName)) ||
      boxTeams.find((t) => t !== homeBox && t.homeAway === 'away') ||
      boxTeams.find((t) => t !== homeBox) ||
      boxTeams[1];

    const statMap = (box?: EspnSummaryBoxscoreTeam) => {
      const m = new Map<string, string>();
      (box?.statistics || []).forEach((s) => {
        if (s.name && s.displayValue !== undefined) {
          m.set(s.name, String(s.displayValue));
        }
      });
      return m;
    };

    const hStats = statMap(homeBox);
    const aStats = statMap(awayBox);

    const desiredStats: Array<[string, string]> =
      sport === 'Basketball'
        ? [
            ['fieldGoalPct', 'Adresse tirs (%)'],
            ['threePointFieldGoalPct', 'Adresse 3 pts (%)'],
            ['freeThrowPct', 'Lancers francs (%)'],
            ['totalRebounds', 'Rebonds totaux'],
            ['assists', 'Passes décisives'],
            ['steals', 'Interceptions'],
            ['blocks', 'Contres'],
            ['turnovers', 'Balles perdues'],
          ]
        : [
            ['possessionPct', 'Possession (%)'],
            ['totalShots', 'Tirs totaux'],
            ['shotsOnTarget', 'Tirs cadrés'],
            ['wonCorners', 'Corners'],
            ['foulsCommitted', 'Fautes commises'],
            ['offsides', 'Hors-jeu'],
            ['yellowCards', 'Cartons jaunes'],
            ['redCards', 'Cartons rouges'],
            ['saves', 'Arrêts gardien'],
            ['accuratePasses', 'Passes réussies'],
          ];

    for (const [key, label] of desiredStats) {
      const hv = hStats.get(key);
      const av = aStats.get(key);
      if (hv !== undefined && av !== undefined) {
        stats.push({
          key,
          label,
          homeValue: key.toLowerCase().includes('pct') && !hv.includes('%') ? `${hv}%` : hv,
          awayValue: key.toLowerCase().includes('pct') && !av.includes('%') ? `${av}%` : av,
        });
      }
    }
  }

  return {
    matchClock,
    score,
    events,
    stats,
    hasVar: varEvents.length > 0,
    varSummary: varEvents[0]?.detailText,
    latestSubText,
  };
}

async function fetchSummaryJson(
  eventId: string,
  league: string,
  sport: string
): Promise<EspnSummaryResponse | null> {
  if (!eventId) return null;
  const sportSegment = sport === 'Basketball' ? 'basketball' : 'soccer';
  const primarySlug = resolveEspnLeagueSlug(league, sport);
  const slugs =
    primarySlug === 'all'
      ? ['eng.1', 'esp.1', 'uefa.champions', 'fra.1', 'ita.1', 'ger.1', 'all']
      : Array.from(new Set([primarySlug, 'all']));

  for (const slug of slugs) {
    const url = `https://site.api.espn.com/apis/site/v2/sports/${sportSegment}/${slug}/summary?event=${encodeURIComponent(eventId)}`;
    const res = await fetchJsonWithTimeout<EspnSummaryResponse>(url, 5500);
    if (res && (res.rosters?.length || res.keyEvents?.length || res.boxscore?.teams?.length || res.header)) {
      return res;
    }
  }
  return null;
}

async function fetchOfficialSummaryLineups(
  eventId: string,
  league: string,
  sport: string,
  team1: string,
  team2: string
): Promise<{
  home?: { formation: string; entries: RawAthleteEntry[] };
  away?: { formation: string; entries: RawAthleteEntry[] };
  matchClock?: string;
  score?: string;
  events: MatchEventPayload[];
  stats: MatchStatRowPayload[];
  hasVar: boolean;
  varSummary?: string;
} | null> {
  const summaryData = await fetchSummaryJson(eventId, league, sport);
  if (!summaryData) return null;

  let homeBlock: EspnSummaryRosterBlock | undefined;
  let awayBlock: EspnSummaryRosterBlock | undefined;

  if (summaryData.rosters && summaryData.rosters.length >= 2) {
    homeBlock = summaryData.rosters.find((r) =>
      teamMatchesNormalized(r.team?.displayName || '', team1)
    );
    awayBlock = summaryData.rosters.find(
      (r) => r !== homeBlock && teamMatchesNormalized(r.team?.displayName || '', team2)
    );

    if (!homeBlock) {
      homeBlock = summaryData.rosters.find((r) => r !== awayBlock && r.homeAway === 'home');
    }
    if (!awayBlock) {
      awayBlock = summaryData.rosters.find((r) => r !== homeBlock && r.homeAway === 'away') ||
        summaryData.rosters.find((r) => r !== homeBlock);
    }
  }

  const parsedHome = homeBlock ? parseRosterBlockToEntries(homeBlock) : undefined;
  const parsedAway = awayBlock ? parseRosterBlockToEntries(awayBlock) : undefined;

  const extra = extractEventsAndStatsFromSummary(
    summaryData,
    team1,
    team2,
    parsedHome?.entries || [],
    parsedAway?.entries || [],
    sport
  );

  return {
    home: parsedHome,
    away: parsedAway,
    matchClock: extra.matchClock,
    score: extra.score,
    events: extra.events,
    stats: extra.stats,
    hasVar: extra.hasVar,
    varSummary: extra.varSummary,
  };
}

function isDisallowedTeamCandidate(
  candidateName: string,
  candidateLeague: string,
  requestedTeam: string,
  requestedLeague: string
): boolean {
  const reqFull = `${requestedTeam} ${requestedLeague}`.toLowerCase();
  const candLeagueLow = candidateLeague.toLowerCase();
  const candNameLow = candidateName.toLowerCase();

  const wantsWomen = /\b(f[eé]minin|fem\.?|women|woman|wnba)\b/i.test(reqFull);
  const isWomenCand =
    /\.w\.|womens|nwsl|wsl|f[eé]minin|\bwomen\b|\bwnba\b/i.test(`${candLeagueLow} ${candNameLow}`);
  if (!wantsWomen && isWomenCand) return true;

  const wantsYouthOrReserve = /\b(u1[0-9]|u2[0-3]|castilla|youth|academy|reserve|primavera|ii|iii)\b/i.test(
    requestedTeam
  );
  const isYouthOrReserve =
    /\b(u1[0-9]|u2[0-3]|castilla|youth|academy|reserve|primavera|ii|iii)\b/i.test(candNameLow) ||
    /\sb$/i.test(candNameLow.trim());
  if (!wantsYouthOrReserve && isYouthOrReserve) return true;

  // Reject one-off friendly tournament slugs unless explicitly matching requested league
  if (candLeagueLow.includes('joan_gamper') && !reqFull.includes('gamper')) {
    return true;
  }

  return false;
}

function scoreTeamCandidate(
  candidateName: string,
  candidateLeague: string,
  searchTerms: string[],
  leagueHintSlug: string
): number {
  const candNorm = normalizeText(candidateName);
  const candClean = cleanClubNameForCompare(candidateName);
  if (!candNorm) return -1;

  let bestNameScore = -1;

  for (const rawTerm of searchTerms) {
    const termNorm = normalizeText(rawTerm);
    const termClean = cleanClubNameForCompare(rawTerm);
    if (!termNorm) continue;

    if (candNorm === termNorm || (candClean && termClean && candClean === termClean)) {
      bestNameScore = Math.max(bestNameScore, 100);
      continue;
    }

    if (candClean && termClean && candClean.length >= 4 && termClean.length >= 4) {
      if (candClean.includes(termClean) || termClean.includes(candClean)) {
        bestNameScore = Math.max(bestNameScore, 75);
        continue;
      }
    }

    const candTokens = candClean.split(' ').filter((t) => t.length >= 3);
    const termTokens = termClean.split(' ').filter((t) => t.length >= 3);
    if (candTokens.length > 0 && termTokens.length > 0) {
      const common = termTokens.filter((tk) => candTokens.includes(tk));
      if (common.length === termTokens.length || common.length === candTokens.length) {
        bestNameScore = Math.max(bestNameScore, 62);
      }
    }
  }

  if (bestNameScore < 55) return -1;

  let total = bestNameScore;
  if (leagueHintSlug && leagueHintSlug !== 'all' && candidateLeague === leagueHintSlug) {
    total += 30;
  } else if (TOP_LEAGUES.has(candidateLeague)) {
    total += 15;
  }

  return total;
}

async function searchEspnTeam(
  teamName: string,
  leagueHint: string,
  sport: string
): Promise<{ teamId: string; league: string; name: string } | null> {
  const normKey = normalizeText(teamName);
  const leagueSlugHint = resolveEspnLeagueSlug(leagueHint, sport);
  const cacheKey = `${sport}::${leagueSlugHint}::${normKey}`;
  const cached = teamSearchCache.get(cacheKey);
  if (cached === null) return null;
  if (cached && Date.now() - cached.fetchedAt < TEAM_CACHE_TTL_MS) return cached;

  const targetSport = sport === 'Basketball' ? 'basketball' : 'soccer';
  const aliasQueries = CLUB_SEARCH_ALIASES[normKey] || [];
  const stripped = cleanClubNameForCompare(teamName);

  const queries = Array.from(
    new Set([...aliasQueries, teamName.trim(), stripped].filter((q) => q.length >= 3))
  );

  // Include canonical search terms when validating exact club alignment
  const verificationTerms = Array.from(
    new Set([...aliasQueries, teamName.trim()].filter((t) => t.length >= 2))
  );

  let bestCandidate: { teamId: string; league: string; name: string; score: number } | null = null;

  for (const q of queries) {
    const url = `https://site.web.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(q)}&type=team&limit=12`;
    const res = await fetchJsonWithTimeout<{
      items?: Array<{
        id?: string;
        displayName?: string;
        league?: string;
        sport?: string;
      }>;
    }>(url, 6000);

    const items = (res?.items || []).filter((it) => it.sport === targetSport && it.id && it.displayName);
    for (const it of items) {
      const disp = String(it.displayName);
      const lg = String(it.league || (targetSport === 'basketball' ? 'nba' : 'all'));
      if (isDisallowedTeamCandidate(disp, lg, teamName, leagueHint)) continue;

      const score = scoreTeamCandidate(disp, lg, verificationTerms, leagueSlugHint);
      if (score >= 55 && (!bestCandidate || score > bestCandidate.score)) {
        bestCandidate = {
          teamId: String(it.id),
          league: lg,
          name: disp,
          score,
        };
      }
    }

    if (bestCandidate && bestCandidate.score >= 110) break;
  }

  if (bestCandidate) {
    const hit = {
      fetchedAt: Date.now(),
      teamId: bestCandidate.teamId,
      league: bestCandidate.league,
      name: bestCandidate.name,
    };
    teamSearchCache.set(cacheKey, hit);
    return hit;
  }

  teamSearchCache.set(cacheKey, null);
  return null;
}

async function fetchClubRecentOrRosterFromEspn(
  teamName: string,
  leagueHint: string,
  sport: string
): Promise<{ formation: string; entries: RawAthleteEntry[]; isRecentVerifiedLineup: boolean } | null> {
  const found = await searchEspnTeam(teamName, leagueHint, sport);
  if (!found) return null;

  const recentCacheKey = `${sport}::${found.teamId}::${found.league}`;
  const cachedRecent = clubRecentCache.get(recentCacheKey);
  if (cachedRecent === null) return null;
  if (cachedRecent && Date.now() - cachedRecent.fetchedAt < CLUB_RECENT_CACHE_TTL_MS) {
    return {
      formation: cachedRecent.formation,
      entries: cachedRecent.entries,
      isRecentVerifiedLineup: cachedRecent.officialRecent,
    };
  }

  const sportSegment = sport === 'Basketball' ? 'basketball' : 'soccer';
  const candidateLeagues = Array.from(
    new Set([found.league, resolveEspnLeagueSlug(leagueHint, sport), 'all'].filter(Boolean))
  );

  // 1. Prefer the club's MOST RECENT completed official match lineup (guarantees current active XI + real formation)
  for (const lg of candidateLeagues) {
    const schedUrl = `https://site.api.espn.com/apis/site/v2/sports/${sportSegment}/${lg}/teams/${found.teamId}/schedule`;
    const schedRes = await fetchJsonWithTimeout<{
      events?: Array<{
        id?: string;
        date?: string;
        competitions?: Array<{
          status?: { type?: { state?: string; completed?: boolean } };
          competitors?: Array<{ id?: string; team?: { id?: string } }>;
        }>;
      }>;
    }>(schedUrl, 6000);

    const completedEvents = (schedRes?.events || [])
      .filter((e) => {
        const comp = e.competitions?.[0];
        const st = comp?.status?.type;
        const isCompleted = st?.completed === true || st?.state === 'post';
        if (!isCompleted || !e.id) return false;
        const comps = comp?.competitors || [];
        return comps.some((c) => String(c.team?.id || c.id || '') === found.teamId);
      })
      .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());

    for (const ev of completedEvents.slice(0, 2)) {
      const sumUrl = `https://site.api.espn.com/apis/site/v2/sports/${sportSegment}/${lg}/summary?event=${ev.id}`;
      const sumRes = await fetchJsonWithTimeout<EspnSummaryResponse>(sumUrl, 6000);
      const matchedBlock = (sumRes?.rosters || []).find(
        (r) => String(r.team?.id || '') === found.teamId
      );
      if (matchedBlock && (matchedBlock.roster?.length || 0) >= (sport === 'Basketball' ? 5 : 11)) {
        const parsed = parseRosterBlockToEntries(matchedBlock);
        // Reset single-match events (goals/cards/subs from previous game shouldn't show on upcoming fixture)
        const cleanEntries = parsed.entries.map((entry) => ({
          ...entry,
          goals: 0,
          assists: 0,
          saves: 0,
          yellowCards: 0,
          redCards: 0,
          subbedInMinute: undefined,
          subbedOutMinute: undefined,
          replacedByName: undefined,
          replacesName: undefined,
          varInvolved: false,
        }));
        if (cleanEntries.length >= (sport === 'Basketball' ? 5 : 11)) {
          clubRecentCache.set(recentCacheKey, {
            fetchedAt: Date.now(),
            formation: parsed.formation,
            entries: cleanEntries,
            officialRecent: true,
          });
          return {
            formation: parsed.formation,
            entries: cleanEntries,
            isRecentVerifiedLineup: true,
          };
        }
      }
    }
  }

  // 2. Fallback ONLY to that exact verified teamId's official ESPN roster
  for (const lg of candidateLeagues) {
    const url = `https://site.api.espn.com/apis/site/v2/sports/${sportSegment}/${lg}/teams/${found.teamId}/roster`;
    const res = await fetchJsonWithTimeout<{
      team?: { id?: string; displayName?: string };
      athletes?: Array<{
        id?: string;
        displayName?: string;
        shortName?: string;
        jersey?: string;
        headshot?: { href?: string };
        position?: { abbreviation?: string; displayName?: string };
        statistics?: {
          splits?: {
            categories?: Array<{
              stats?: Array<{ name?: string; value?: number }>;
            }>;
          };
        };
      }>;
    }>(url, 6500);

    // Extra identity check if response contains team metadata
    if (res?.team?.id && String(res.team.id) !== found.teamId) continue;

    const athletes = res?.athletes || [];
    if (athletes.length > 0) {
      const mapped = athletes
        .filter((a) => a.displayName)
        .map((a, idx) => {
          const st: Record<string, number> = {};
          (a.statistics?.splits?.categories || []).forEach((cat) => {
            (cat.stats || []).forEach((s) => {
              if (s.name) st[s.name] = Number(s.value) || 0;
            });
          });

          return {
            id: String(a.id || `club_${found.teamId}_${idx}`),
            name: String(a.displayName || ''),
            shortName: String(a.shortName || a.displayName || ''),
            jersey: String(a.jersey || ''),
            rawPosition: String(a.position?.abbreviation || ''),
            rawPositionDesc: String(a.position?.displayName || ''),
            starter: false,
            apps: st.appearances || st.gamesPlayed || 0,
            goals: st.totalGoals || st.points || 0,
            assists: st.goalAssists || st.assists || 0,
            saves: st.saves || 0,
            yellowCards: 0,
            redCards: 0,
            headshotUrl: a.headshot?.href,
          };
        });

      if (mapped.length > 0) {
        clubRecentCache.set(recentCacheKey, {
          fetchedAt: Date.now(),
          formation: '4-3-3',
          entries: mapped,
          officialRecent: false,
        });
        return {
          formation: '4-3-3',
          entries: mapped,
          isRecentVerifiedLineup: false,
        };
      }
    }
  }

  clubRecentCache.set(recentCacheKey, null);
  return null;
}

export async function getMatchLineups(params: {
  eventId?: string;
  team1: string;
  team2: string;
  league?: string;
  sport?: string;
}): Promise<MatchLineupsResult> {
  const team1 = params.team1.trim();
  const team2 = params.team2.trim();
  const league = (params.league || '').trim();
  const sport = (params.sport || 'Football').trim();
  const eventId = (params.eventId || '').trim();

  const cacheKey = `${eventId}|${normalizeText(team1)}|${normalizeText(team2)}|${sport}`;
  const cached = lineupCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < LINEUP_CACHE_TTL_MS) {
    return cached.result;
  }

  let homeRaw: { formation: string; entries: RawAthleteEntry[]; official: boolean } | null = null;
  let awayRaw: { formation: string; entries: RawAthleteEntry[]; official: boolean } | null = null;
  let matchClock: string | undefined;
  let score: string | undefined;
  let events: MatchEventPayload[] = [];
  let stats: MatchStatRowPayload[] = [];
  let hasVar = false;
  let varSummary: string | undefined;

  // 1. Official Match Summary Lineup + Live Events + Stats + VAR
  if (eventId) {
    const official = await fetchOfficialSummaryLineups(eventId, league, sport, team1, team2);
    if (official) {
      matchClock = official.matchClock;
      score = official.score;
      events = official.events;
      stats = official.stats;
      hasVar = official.hasVar;
      varSummary = official.varSummary;

      if (official.home && official.home.entries.length >= 5) {
        homeRaw = { formation: official.home.formation, entries: official.home.entries, official: true };
      }
      if (official.away && official.away.entries.length >= 5) {
        awayRaw = { formation: official.away.formation, entries: official.away.entries, official: true };
      }
    }
  }

  // 2. Strictly verified Club Most Recent XI / Roster (NEVER guesses wrong clubs)
  const [fallbackHome, fallbackAway] = await Promise.all([
    homeRaw ? Promise.resolve(null) : fetchClubRecentOrRosterFromEspn(team1, league, sport),
    awayRaw ? Promise.resolve(null) : fetchClubRecentOrRosterFromEspn(team2, league, sport),
  ]);

  if (!homeRaw && fallbackHome && fallbackHome.entries.length > 0) {
    homeRaw = {
      formation: fallbackHome.formation,
      entries: fallbackHome.entries,
      official: false,
    };
  }
  if (!awayRaw && fallbackAway && fallbackAway.entries.length > 0) {
    awayRaw = {
      formation: fallbackAway.formation,
      entries: fallbackAway.entries,
      official: false,
    };
  }

  const homeBuilt = homeRaw
    ? assignStartersToFormation(homeRaw.entries, homeRaw.formation, sport, homeRaw.official)
    : { starters: [], substitutes: [], formation: '4-3-3' };

  const awayBuilt = awayRaw
    ? assignStartersToFormation(awayRaw.entries, awayRaw.formation, sport, awayRaw.official)
    : { starters: [], substitutes: [], formation: '4-2-3-1' };

  // 3. Batch-verify real player faces
  await batchResolveVerifiedPhotos(
    [
      ...homeBuilt.starters.map((player) => ({ player, club: team1 })),
      ...awayBuilt.starters.map((player) => ({ player, club: team2 })),
      ...homeBuilt.substitutes.slice(0, 6).map((player) => ({ player, club: team1 })),
      ...awayBuilt.substitutes.slice(0, 6).map((player) => ({ player, club: team2 })),
    ],
    sport
  );

  const anyOfficial = Boolean(homeRaw?.official && awayRaw?.official);
  const result: MatchLineupsResult = {
    ok: true,
    sport,
    sourceLabel: anyOfficial ? 'Feuille de match officielle' : 'Effectifs & XI vérifiés du club',
    matchClock,
    score,
    home: {
      teamName: team1,
      formation: homeBuilt.formation,
      isOfficialMatchLineup: Boolean(homeRaw?.official),
      starters: homeBuilt.starters,
      substitutes: homeBuilt.substitutes,
    },
    away: {
      teamName: team2,
      formation: awayBuilt.formation,
      isOfficialMatchLineup: Boolean(awayRaw?.official),
      starters: awayBuilt.starters,
      substitutes: awayBuilt.substitutes,
    },
    events,
    stats,
    hasVar,
    varSummary,
  };

  lineupCache.set(cacheKey, { fetchedAt: Date.now(), result });
  return result;
}

export async function getMatchLiveEventsSummary(
  eventIds: string[]
): Promise<Record<string, LiveMatchEventsSummaryPayload>> {
  const uniqueIds = Array.from(
    new Set(eventIds.map((id) => id.replace(/[^a-zA-Z0-9_-]/g, '')).filter(Boolean))
  ).slice(0, 24);

  const output: Record<string, LiveMatchEventsSummaryPayload> = {};
  const toFetch: string[] = [];

  for (const id of uniqueIds) {
    const cached = liveEventsCache.get(id);
    if (cached && Date.now() - cached.fetchedAt < LIVE_EVENTS_CACHE_TTL_MS) {
      output[id] = cached.summary;
    } else {
      toFetch.push(id);
    }
  }

  let cursor = 0;
  const workers = Array.from({ length: Math.min(6, toFetch.length) }, async () => {
    while (cursor < toFetch.length) {
      const idx = cursor++;
      const eventId = toFetch[idx];
      const summaryData = await fetchJsonWithTimeout<EspnSummaryResponse>(
        `https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event=${encodeURIComponent(eventId)}`,
        4500
      );

      if (!summaryData) continue;

      const comp = summaryData.header?.competitions?.[0];
      const competitors = comp?.competitors || [];
      const homeComp = competitors.find((c) => c.homeAway === 'home') || competitors[0];
      const awayComp = competitors.find((c) => c.homeAway === 'away') || competitors[1];
      const homeName = homeComp?.team?.displayName || 'Domicile';
      const awayName = awayComp?.team?.displayName || 'Extérieur';

      const parsed = extractEventsAndStatsFromSummary(
        summaryData,
        homeName,
        awayName,
        [],
        [],
        'Football'
      );

      let yellowHome = 0;
      let yellowAway = 0;
      let redHome = 0;
      let redAway = 0;
      let subCountHome = 0;
      let subCountAway = 0;

      for (const ev of parsed.events) {
        if (ev.type === 'yellow') {
          if (ev.side === 'home') yellowHome++;
          else if (ev.side === 'away') yellowAway++;
        } else if (ev.type === 'red') {
          if (ev.side === 'home') redHome++;
          else if (ev.side === 'away') redAway++;
        } else if (ev.type === 'sub') {
          if (ev.side === 'home') subCountHome++;
          else if (ev.side === 'away') subCountAway++;
        }
      }

      // If keyEvents was incomplete for cards, supplement with boxscore yellow/red stats
      const ycStat = parsed.stats.find((s) => s.key === 'yellowCards');
      const rcStat = parsed.stats.find((s) => s.key === 'redCards');
      if (ycStat) {
        yellowHome = Math.max(yellowHome, parseInt(ycStat.homeValue, 10) || 0);
        yellowAway = Math.max(yellowAway, parseInt(ycStat.awayValue, 10) || 0);
      }
      if (rcStat) {
        redHome = Math.max(redHome, parseInt(rcStat.homeValue, 10) || 0);
        redAway = Math.max(redAway, parseInt(rcStat.awayValue, 10) || 0);
      }

      const summary: LiveMatchEventsSummaryPayload = {
        eventId,
        yellowHome,
        yellowAway,
        redHome,
        redAway,
        subCountHome,
        subCountAway,
        latestSub: parsed.latestSubText,
        hasVar: parsed.hasVar,
        varLabel: parsed.varSummary,
      };

      liveEventsCache.set(eventId, { fetchedAt: Date.now(), summary });
      output[eventId] = summary;
    }
  });

  await Promise.all(workers);
  return output;
}
