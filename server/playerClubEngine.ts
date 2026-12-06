export interface ServerClubProfileInfo {
  ok: boolean;
  teamName: string;
  officialName: string;
  logoUrl?: string;
  stadiumName?: string;
  stadiumCity?: string;
  stadiumCapacity?: string;
  stadiumPhotoUrl?: string;
  leagueName?: string;
  standingSummary?: string;
  rankLabel?: string;
  coachName?: string;
}

export interface ServerPlayerBioInfo {
  ok: boolean;
  playerName: string;
  clubName?: string;
  age?: number;
  nationality?: string;
  position?: string;
  jersey?: string;
  photoUrl?: string;
  height?: string;
}

const clubProfileCache = new Map<string, { fetchedAt: number; data: ServerClubProfileInfo }>();
const playerBioCache = new Map<string, { fetchedAt: number; data: ServerPlayerBioInfo }>();
const CACHE_TTL_MS = 30 * 60_000;

const LEAGUE_SLUG_MAP: Array<[string, string]> = [
  ['champions league', 'uefa.champions'],
  ['ligue des champions', 'uefa.champions'],
  ['europa league', 'uefa.europa'],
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
  ['nba', 'nba'],
];

const CLUB_SEARCH_ALIASES: Record<string, string[]> = {
  om: ['Olympique de Marseille', 'Marseille'],
  ol: ['Olympique Lyonnais', 'Lyon'],
  psg: ['Paris Saint-Germain'],
  'paris sg': ['Paris Saint-Germain'],
  barca: ['Barcelona'],
  barcelone: ['Barcelona'],
  'fc barcelone': ['Barcelona'],
  'real madrid': ['Real Madrid'],
  atletico: ['Atlético Madrid'],
  'man city': ['Manchester City'],
  'man utd': ['Manchester United'],
  'man united': ['Manchester United'],
  spurs: ['Tottenham Hotspur'],
  inter: ['Internazionale'],
  'ac milan': ['AC Milan'],
  juve: ['Juventus'],
  bayern: ['Bayern Munich'],
  dortmund: ['Borussia Dortmund'],
  bvb: ['Borussia Dortmund'],
};

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveEspnLeagueSlug(leagueName: string, sport: string): string {
  if (sport === 'Basketball') return 'nba';
  const low = leagueName.toLowerCase();
  for (const [needle, slug] of LEAGUE_SLUG_MAP) {
    if (low.includes(needle)) return slug;
  }
  return 'all';
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 5500): Promise<T | null> {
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

function calcAgeFromIso(dob?: string): number | undefined {
  if (!dob) return undefined;
  const parsed = new Date(dob);
  if (Number.isNaN(parsed.getTime())) return undefined;
  const now = new Date();
  let age = now.getUTCFullYear() - parsed.getUTCFullYear();
  const mDiff = now.getUTCMonth() - parsed.getUTCMonth();
  if (mDiff < 0 || (mDiff === 0 && now.getUTCDate() < parsed.getUTCDate())) {
    age--;
  }
  return age >= 15 && age <= 55 ? age : undefined;
}

export async function getClubProfile(params: {
  teamName: string;
  league?: string;
  sport?: string;
}): Promise<ServerClubProfileInfo> {
  const teamName = params.teamName.trim();
  const league = (params.league || '').trim();
  const sport = (params.sport || 'Football').trim();
  const key = `${sport}::${normalizeText(teamName)}::${normalizeText(league)}`;

  const cached = clubProfileCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  const targetSport = sport === 'Basketball' ? 'basketball' : 'soccer';
  const normTeam = normalizeText(teamName);
  const queries = Array.from(
    new Set([...(CLUB_SEARCH_ALIASES[normTeam] || []), teamName])
  );

  let foundTeamId = '';
  let foundLeague = resolveEspnLeagueSlug(league, sport);
  let officialName = teamName;

  for (const q of queries) {
    const searchUrl = `https://site.web.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(q)}&type=team&limit=8`;
    const searchRes = await fetchJsonWithTimeout<{
      items?: Array<{ id?: string; displayName?: string; league?: string; sport?: string }>;
    }>(searchUrl);

    const match = (searchRes?.items || []).find(
      (it) => it.sport === targetSport && it.id && it.displayName
    );
    if (match?.id) {
      foundTeamId = String(match.id);
      if (match.league) foundLeague = String(match.league);
      if (match.displayName) officialName = String(match.displayName);
      break;
    }
  }

  const result: ServerClubProfileInfo = {
    ok: true,
    teamName,
    officialName,
    leagueName: league || undefined,
  };

  if (foundTeamId) {
    const teamDetailUrl = `https://site.api.espn.com/apis/site/v2/sports/${targetSport}/${foundLeague}/teams/${foundTeamId}`;
    const teamDetail = await fetchJsonWithTimeout<{
      team?: {
        displayName?: string;
        logos?: Array<{ href?: string }>;
        standingSummary?: string;
        league?: { name?: string };
        record?: { items?: Array<{ summary?: string }> };
        venue?: {
          fullName?: string;
          address?: { city?: string; country?: string };
          capacity?: number;
          images?: Array<{ href?: string }>;
        };
      };
      coach?: Array<{ firstName?: string; lastName?: string }>;
    }>(teamDetailUrl);

    const t = teamDetail?.team;
    if (t) {
      result.officialName = t.displayName || officialName;
      result.logoUrl = t.logos?.[0]?.href;
      result.stadiumName = t.venue?.fullName;
      result.stadiumCity = [t.venue?.address?.city, t.venue?.address?.country]
        .filter(Boolean)
        .join(', ') || undefined;
      result.stadiumCapacity =
        typeof t.venue?.capacity === 'number' && t.venue.capacity > 0
          ? t.venue.capacity.toLocaleString('fr-FR')
          : undefined;
      result.stadiumPhotoUrl = t.venue?.images?.[0]?.href;
      result.leagueName = t.league?.name || league || undefined;
      result.standingSummary = t.standingSummary || t.record?.items?.[0]?.summary;

      if (t.standingSummary) {
        const rankMatch = t.standingSummary.match(/(\d+(?:st|nd|rd|th|e|er)?)/i);
        if (rankMatch) {
          result.rankLabel = rankMatch[1].replace(/(?:st|nd|rd|th)/i, (suf) =>
            suf.toLowerCase() === 'st' ? 'er' : 'e'
          );
        }
      }
    }

    if (teamDetail?.coach?.[0]) {
      result.coachName = [teamDetail.coach[0].firstName, teamDetail.coach[0].lastName]
        .filter(Boolean)
        .join(' ') || undefined;
    }
  }

  clubProfileCache.set(key, { fetchedAt: Date.now(), data: result });
  return result;
}

export async function getPlayerBioProfile(params: {
  playerName: string;
  clubName?: string;
  sport?: string;
}): Promise<ServerPlayerBioInfo> {
  const playerName = params.playerName.trim();
  const clubName = (params.clubName || '').trim();
  const sport = (params.sport || 'Football').trim();
  const key = `${sport}::${normalizeText(playerName)}::${normalizeText(clubName)}`;

  const cached = playerBioCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  const targetSport = sport === 'Basketball' ? 'basketball' : 'soccer';
  const result: ServerPlayerBioInfo = {
    ok: true,
    playerName,
    clubName: clubName || undefined,
  };

  const searchUrl = `https://site.web.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(playerName)}&type=player&limit=8`;
  const searchRes = await fetchJsonWithTimeout<{
    items?: Array<{
      id?: string;
      displayName?: string;
      sport?: string;
      league?: string;
      team?: { displayName?: string };
      headshot?: { href?: string };
    }>;
  }>(searchUrl);

  const items = (searchRes?.items || []).filter(
    (it) => it.sport === targetSport && it.id && it.displayName
  );
  const normTarget = normalizeText(playerName);
  const normClub = normalizeText(clubName);

  const best =
    items.find(
      (it) =>
        normalizeText(it.displayName || '').includes(normTarget) &&
        (!normClub || normalizeText(it.team?.displayName || '').includes(normClub))
    ) ||
    items.find((it) => normalizeText(it.displayName || '').includes(normTarget)) ||
    items[0];

  if (best?.id) {
    if (best.headshot?.href) result.photoUrl = best.headshot.href;
    if (best.team?.displayName && !result.clubName) result.clubName = best.team.displayName;

    const athleteUrl = `https://site.web.api.espn.com/apis/common/v3/sports/${targetSport}/${best.league || 'all'}/athletes/${best.id}`;
    const athleteRes = await fetchJsonWithTimeout<{
      athlete?: {
        displayName?: string;
        age?: number;
        dateOfBirth?: string;
        displayHeight?: string;
        jersey?: string;
        citizenship?: string;
        birthPlace?: { country?: string };
        position?: { displayName?: string; abbreviation?: string };
        team?: { displayName?: string };
        headshot?: { href?: string };
      };
    }>(athleteUrl);

    const a = athleteRes?.athlete;
    if (a) {
      result.age = typeof a.age === 'number' && a.age > 0 ? a.age : calcAgeFromIso(a.dateOfBirth);
      result.nationality = a.citizenship || a.birthPlace?.country;
      result.position = a.position?.displayName || a.position?.abbreviation;
      result.jersey = a.jersey;
      result.height = a.displayHeight;
      result.clubName = a.team?.displayName || result.clubName;
      result.photoUrl = a.headshot?.href || result.photoUrl;
    }
  }

  playerBioCache.set(key, { fetchedAt: Date.now(), data: result });
  return result;
}

export interface ServerNameCheckResult {
  ok: boolean;
  blocked: boolean;
  reason?: 'reserved' | 'club' | 'player';
  matchedLabel?: string;
  message?: string;
}

const nameCheckCache = new Map<string, { fetchedAt: number; result: ServerNameCheckResult }>();

const GENERIC_NON_BLOCKED_SINGLE_WORDS = new Set([
  'alex', 'jean', 'paul', 'pierre', 'marc', 'luc', 'lucas', 'louis', 'david', 'daniel',
  'gabriel', 'michael', 'michel', 'kevin', 'eric', 'thomas', 'robert', 'martin', 'bernard',
  'nicolas', 'julien', 'romain', 'olivier', 'franck', 'frank', 'samuel', 'benjamin',
  'jose', 'carlos', 'luis', 'pedro', 'juan', 'diego', 'pablo', 'sergio', 'jorge', 'antonio',
  'mohamed', 'mohammed', 'ahmed', 'ali', 'omar', 'ibrahim', 'mamadou', 'moussa', 'ousmane',
  'emmanuel', 'patrick', 'christophe', 'christian', 'stephane', 'laurent', 'hugo', 'leo',
  'theo', 'nathan', 'maxime', 'antoine', 'arthur', 'adam', 'noah', 'ethan', 'jules',
  'victor', 'felix', 'junior', 'prince', 'king', 'garcia', 'silva', 'santos', 'lopez',
  'martinez', 'pereira', 'ferreira', 'diallo', 'traore', 'kone', 'camara', 'toure', 'keita',
  'cisse', 'ndiaye', 'sarr', 'diouf', 'konate', 'kabongo', 'ilunga', 'kasongo', 'mulamba',
  'john', 'james', 'chris', 'ryan', 'mark', 'steve', 'stephen', 'anthony', 'jordan', 'harry',
  'jack', 'phil', 'luka', 'bruno', 'ruben', 'joao', 'diogo', 'mario', 'marco', 'andrea',
  'matteo', 'lorenzo', 'federico', 'nico', 'dani', 'pau', 'eduardo', 'rafael', 'paris',
  'milan', 'roma', 'lyon', 'nice', 'lille', 'lens', 'nantes', 'rennes', 'brest', 'monaco',
  'real', 'city', 'united', 'club', 'sport', 'team',
]);

const MAJOR_LEAGUE_CODES = new Set([
  'eng.1', 'esp.1', 'fra.1', 'ita.1', 'ger.1', 'por.1', 'ned.1', 'tur.1', 'ksa.1',
  'uefa.champions', 'uefa.europa', 'nba', 'usa.1', 'bra.1', 'arg.1', 'caf.champions',
]);

export async function checkRestrictedSportsName(rawName: string): Promise<ServerNameCheckResult> {
  const trimmed = rawName.trim();
  const norm = normalizeText(trimmed);
  if (!norm || norm.length < 2) {
    return { ok: true, blocked: false };
  }

  const compact = norm.replace(/\s+/g, '');
  if (compact === 'franckmby' || compact.includes('franckmby')) {
    return {
      ok: true,
      blocked: true,
      reason: 'reserved',
      matchedLabel: 'Franck Mby',
      message: "Le nom « Franck Mby » est réservé et ne peut pas être utilisé.",
    };
  }

  const cached = nameCheckCache.get(norm);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.result;
  }

  // Check club alias dictionary
  if (CLUB_SEARCH_ALIASES[norm]) {
    const label = CLUB_SEARCH_ALIASES[norm][0];
    const res: ServerNameCheckResult = {
      ok: true,
      blocked: true,
      reason: 'club',
      matchedLabel: label,
      message: `Nom refusé : « ${label} » est un nom de club ou d'équipe. Veuillez utiliser votre propre nom ou pseudo.`,
    };
    nameCheckCache.set(norm, { fetchedAt: Date.now(), result: res });
    return res;
  }

  const inputTokens = norm.split(' ').filter(Boolean);
  if (inputTokens.length === 1 && (inputTokens[0].length < 4 || GENERIC_NON_BLOCKED_SINGLE_WORDS.has(inputTokens[0]))) {
    const res: ServerNameCheckResult = { ok: true, blocked: false };
    nameCheckCache.set(norm, { fetchedAt: Date.now(), result: res });
    return res;
  }

  // Query ESPN Teams & Players in parallel
  const [teamSearch, playerSearch] = await Promise.all([
    fetchJsonWithTimeout<{
      items?: Array<{
        id?: string;
        displayName?: string;
        shortDisplayName?: string;
        name?: string;
        location?: string;
        sport?: string;
      }>;
    }>(`https://site.web.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(trimmed)}&type=team&limit=8`, 2500),
    fetchJsonWithTimeout<{
      items?: Array<{
        id?: string;
        displayName?: string;
        sport?: string;
        league?: string;
      }>;
    }>(`https://site.web.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(trimmed)}&type=player&limit=8`, 2500),
  ]);

  const sportTeams = (teamSearch?.items || []).filter(
    (it) => (it.sport === 'soccer' || it.sport === 'basketball') && it.displayName
  );
  for (const team of sportTeams) {
    const candidates = [team.displayName, team.shortDisplayName, team.name]
      .filter((c): c is string => Boolean(c))
      .map((c) => normalizeText(c));
    for (const cand of candidates) {
      if (!cand) continue;
      const candTokens = cand.split(' ').filter(Boolean);
      const exactOrFullMatch =
        cand === norm ||
        (candTokens.length >= 2 && candTokens.every((t) => inputTokens.includes(t))) ||
        (inputTokens.length >= 2 && inputTokens.every((t) => candTokens.includes(t)));
      const singleTokenClubMatch =
        inputTokens.length === 1 &&
        inputTokens[0].length >= 5 &&
        !GENERIC_NON_BLOCKED_SINGLE_WORDS.has(inputTokens[0]) &&
        candTokens.some((t) => t === inputTokens[0]);

      if (exactOrFullMatch || singleTokenClubMatch) {
        const label = team.displayName || trimmed;
        const res: ServerNameCheckResult = {
          ok: true,
          blocked: true,
          reason: 'club',
          matchedLabel: label,
          message: `Nom refusé : « ${label} » est un nom de club ou d'équipe. Veuillez utiliser votre propre nom ou pseudo.`,
        };
        nameCheckCache.set(norm, { fetchedAt: Date.now(), result: res });
        return res;
      }
    }
  }

  const sportPlayers = (playerSearch?.items || []).filter(
    (it) => (it.sport === 'soccer' || it.sport === 'basketball') && it.displayName
  );
  for (const player of sportPlayers) {
    const pNorm = normalizeText(player.displayName || '');
    if (!pNorm) continue;
    const pTokens = pNorm.split(' ').filter(Boolean);

    // Exact match or 2+ word full-name match (any word order)
    const fullNameMatch =
      pNorm === norm ||
      (inputTokens.length >= 2 &&
        pTokens.length >= 2 &&
        (pTokens.every((t) => inputTokens.includes(t)) ||
          inputTokens.every((t) => pTokens.includes(t))));

    // Single-word match: exact mononym OR distinctive surname in a top league
    const singleMajorSurnameMatch =
      inputTokens.length === 1 &&
      inputTokens[0].length >= 5 &&
      !GENERIC_NON_BLOCKED_SINGLE_WORDS.has(inputTokens[0]) &&
      Boolean(player.league && MAJOR_LEAGUE_CODES.has(player.league)) &&
      pTokens[pTokens.length - 1] === inputTokens[0];

    if (fullNameMatch || singleMajorSurnameMatch) {
      const label = player.displayName || trimmed;
      const res: ServerNameCheckResult = {
        ok: true,
        blocked: true,
        reason: 'player',
        matchedLabel: label,
        message: `Nom refusé : « ${label} » est un nom de joueur professionnel. Veuillez utiliser votre propre nom ou pseudo.`,
      };
      nameCheckCache.set(norm, { fetchedAt: Date.now(), result: res });
      return res;
    }
  }

  const cleanResult: ServerNameCheckResult = { ok: true, blocked: false };
  nameCheckCache.set(norm, { fetchedAt: Date.now(), result: cleanResult });
  return cleanResult;
}

