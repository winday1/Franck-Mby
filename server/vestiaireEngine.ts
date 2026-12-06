export interface VestiaireWorldPlayer {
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

export interface VestiaireWorldClub {
  id: string;
  handle: string;
  name: string;
  league: string;
  sport: 'Football' | 'Basketball';
  logoUrl?: string;
  verified: true;
}

export interface VestiaireDirectoryResponse {
  ok: boolean;
  players: VestiaireWorldPlayer[];
  clubs: VestiaireWorldClub[];
  totalPlayers: number;
  totalClubs: number;
  updatedAtMs: number;
}

const DIRECTORY_TTL_MS = 60 * 60_000;
const SEARCH_TTL_MS = 20 * 60_000;

let cachedDirectory: VestiaireDirectoryResponse | null = null;
let directoryInflight: Promise<VestiaireDirectoryResponse> | null = null;
const playerSearchCache = new Map<string, { at: number; items: VestiaireWorldPlayer[] }>();
const clubSearchCache = new Map<string, { at: number; items: VestiaireWorldClub[] }>();

function makeHandle(name: string): string {
  const clean = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
  return `@${clean || 'wescorepro'}`;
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

async function fetchJsonFast<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'WeScoreVestiaire/1.0' },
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

const WORLD_LEAGUE_FEEDS: Array<{
  sport: 'soccer' | 'basketball';
  sportLabel: 'Football' | 'Basketball';
  slug: string;
  leagueLabel: string;
  rosterClubLimit: number;
}> = [
  { sport: 'soccer', sportLabel: 'Football', slug: 'esp.1', leagueLabel: 'LaLiga', rosterClubLimit: 5 },
  { sport: 'soccer', sportLabel: 'Football', slug: 'eng.1', leagueLabel: 'Premier League', rosterClubLimit: 6 },
  { sport: 'soccer', sportLabel: 'Football', slug: 'fra.1', leagueLabel: 'Ligue 1', rosterClubLimit: 5 },
  { sport: 'soccer', sportLabel: 'Football', slug: 'ita.1', leagueLabel: 'Serie A', rosterClubLimit: 5 },
  { sport: 'soccer', sportLabel: 'Football', slug: 'ger.1', leagueLabel: 'Bundesliga', rosterClubLimit: 4 },
  { sport: 'soccer', sportLabel: 'Football', slug: 'por.1', leagueLabel: 'Liga Portugal', rosterClubLimit: 3 },
  { sport: 'soccer', sportLabel: 'Football', slug: 'ned.1', leagueLabel: 'Eredivisie', rosterClubLimit: 2 },
  { sport: 'soccer', sportLabel: 'Football', slug: 'ksa.1', leagueLabel: 'Saudi Pro League', rosterClubLimit: 3 },
  { sport: 'soccer', sportLabel: 'Football', slug: 'usa.1', leagueLabel: 'MLS', rosterClubLimit: 2 },
  { sport: 'soccer', sportLabel: 'Football', slug: 'bra.1', leagueLabel: 'Brasileirão', rosterClubLimit: 3 },
  { sport: 'soccer', sportLabel: 'Football', slug: 'arg.1', leagueLabel: 'Liga Argentina', rosterClubLimit: 2 },
  { sport: 'basketball', sportLabel: 'Basketball', slug: 'nba', leagueLabel: 'NBA', rosterClubLimit: 4 },
];

const PRIORITY_CLUB_KEYWORDS = [
  'real madrid', 'barcelona', 'atletico', 'paris saint-germain', 'marseille', 'lyon', 'monaco',
  'arsenal', 'liverpool', 'manchester city', 'manchester united', 'chelsea', 'tottenham',
  'bayern', 'dortmund', 'leverkusen', 'internazionale', 'inter', 'milan', 'juventus', 'napoli',
  'benfica', 'porto', 'sporting', 'ajax', 'psv', 'al nassr', 'al hilal', 'inter miami',
  'flamengo', 'palmeiras', 'boca juniors', 'river plate', 'lakers', 'celtics', 'warriors', 'spurs',
];

const AFRICAN_EXTRA_CLUBS: VestiaireWorldClub[] = [
  { id: 'club_mazembe', handle: '@tpmazembe', name: 'TP Mazembe', league: 'Linafoot · CAF', sport: 'Football', verified: true },
  { id: 'club_vitaclub', handle: '@asvitaclub', name: 'AS Vita Club', league: 'Linafoot · CAF', sport: 'Football', verified: true },
  { id: 'club_alahly', handle: '@alahly', name: 'Al Ahly', league: 'CAF Champions League', sport: 'Football', verified: true },
  { id: 'club_wydad', handle: '@wydadac', name: 'Wydad AC', league: 'Botola Pro · CAF', sport: 'Football', verified: true },
  { id: 'club_raja', handle: '@rajaca', name: 'Raja CA', league: 'Botola Pro · CAF', sport: 'Football', verified: true },
  { id: 'club_esperance', handle: '@estunis', name: 'Espérance de Tunis', league: 'Ligue 1 · CAF', sport: 'Football', verified: true },
  { id: 'club_sundowns', handle: '@sundowns', name: 'Mamelodi Sundowns', league: 'PSL · CAF', sport: 'Football', verified: true },
  { id: 'club_asec', handle: '@asecmimosas', name: 'ASEC Mimosas', league: 'Ligue 1 CI · CAF', sport: 'Football', verified: true },
];

async function fetchLeagueTeamsAndRosters(): Promise<{
  players: VestiaireWorldPlayer[];
  clubs: VestiaireWorldClub[];
}> {
  const clubMap = new Map<string, VestiaireWorldClub>();
  const rosterJobs: Array<{
    sport: 'soccer' | 'basketball';
    sportLabel: 'Football' | 'Basketball';
    slug: string;
    leagueLabel: string;
    teamId: string;
    teamName: string;
    priority: number;
  }> = [];

  for (const c of AFRICAN_EXTRA_CLUBS) {
    clubMap.set(normalizeText(c.name), c);
  }

  const leagueTeamResponses = await Promise.allSettled(
    WORLD_LEAGUE_FEEDS.map(async (lf) => {
      const url = `https://site.api.espn.com/apis/site/v2/sports/${lf.sport}/${lf.slug}/teams?limit=50`;
      const data = await fetchJsonFast<{
        sports?: Array<{
          leagues?: Array<{
            teams?: Array<{
              team?: {
                id?: string;
                displayName?: string;
                shortDisplayName?: string;
                logos?: Array<{ href?: string }>;
              };
            }>;
          }>;
        }>;
      }>(url, 4500);
      return { lf, data };
    })
  );

  for (const res of leagueTeamResponses) {
    if (res.status !== 'fulfilled' || !res.value.data) continue;
    const { lf, data } = res.value;
    const rawTeams = data.sports?.[0]?.leagues?.[0]?.teams || [];
    const perLeagueJobs: typeof rosterJobs = [];

    for (const entry of rawTeams) {
      const t = entry.team;
      if (!t?.id || !t.displayName) continue;
      const cleanName = t.displayName.trim();
      const norm = normalizeText(cleanName);
      if (!clubMap.has(norm)) {
        clubMap.set(norm, {
          id: `club_${lf.slug}_${t.id}`,
          handle: makeHandle(cleanName),
          name: cleanName,
          league: lf.leagueLabel,
          sport: lf.sportLabel,
          logoUrl: t.logos?.[0]?.href,
          verified: true,
        });
      }

      const priorityIdx = PRIORITY_CLUB_KEYWORDS.findIndex((kw) => norm.includes(kw));
      perLeagueJobs.push({
        sport: lf.sport,
        sportLabel: lf.sportLabel,
        slug: lf.slug,
        leagueLabel: lf.leagueLabel,
        teamId: String(t.id),
        teamName: cleanName,
        priority: priorityIdx >= 0 ? 100 - priorityIdx : 0,
      });
    }

    perLeagueJobs.sort((a, b) => b.priority - a.priority);
    rosterJobs.push(...perLeagueJobs.slice(0, lf.rosterClubLimit));
  }

  const playerMap = new Map<string, VestiaireWorldPlayer>();
  const BATCH_SIZE = 10;

  for (let i = 0; i < rosterJobs.length; i += BATCH_SIZE) {
    const batch = rosterJobs.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.allSettled(
      batch.map(async (job) => {
        const url = `https://site.api.espn.com/apis/site/v2/sports/${job.sport}/${job.slug}/teams/${job.teamId}/roster`;
        const json = await fetchJsonFast<{
          athletes?: Array<{
            id?: string;
            displayName?: string;
            fullName?: string;
            age?: number;
            jersey?: string;
            citizenship?: string;
            birthPlace?: { country?: string };
            position?: { displayName?: string; abbreviation?: string };
            headshot?: { href?: string };
          }>;
        }>(url, 4000);
        return { job, json };
      })
    );

    for (const r of batchResults) {
      if (r.status !== 'fulfilled' || !r.value.json?.athletes) continue;
      const { job, json } = r.value;
      const athletes = json?.athletes;
      if (!athletes) continue;
      for (const a of athletes) {
        const name = (a.displayName || a.fullName || '').trim();
        if (!name || !a.headshot?.href) continue;
        const pKey = normalizeText(name);
        if (playerMap.has(pKey)) continue;
        playerMap.set(pKey, {
          id: `espn_${job.sport}_${a.id || pKey}`,
          handle: makeHandle(name),
          name,
          clubName: job.teamName,
          league: job.leagueLabel,
          sport: job.sportLabel,
          position: a.position?.displayName || a.position?.abbreviation || undefined,
          jersey: a.jersey || undefined,
          nationality: a.citizenship || a.birthPlace?.country || undefined,
          age: typeof a.age === 'number' && a.age > 14 ? a.age : undefined,
          photoUrl: a.headshot.href,
          verified: true,
        });
      }
    }
  }

  // Also ensure global megastars & African stars with real photos are indexed via search if missed
  const EXTRA_GLOBAL_NAMES = [
    'Lamine Yamal',
    'Cristiano Ronaldo',
    'Lionel Messi',
    'Kylian Mbappé',
    'Neymar',
    'Erling Haaland',
    'Jude Bellingham',
    'Vinicius Junior',
    'Bukayo Saka',
    'Cole Palmer',
    'Phil Foden',
    'Jamal Musiala',
    'Florian Wirtz',
    'Rodri',
    'Martin Odegaard',
    'Declan Rice',
    'William Saliba',
    'Virgil van Dijk',
    'Thibaut Courtois',
    'Gianluigi Donnarumma',
    'Mike Maignan',
    'Achraf Hakimi',
    'Theo Hernandez',
    'Jules Kounde',
    'Eduardo Camavinga',
    'Aurelien Tchouameni',
    'Federico Valverde',
    'Rodrygo',
    'Victor Osimhen',
    'Romelu Lukaku',
    'Rafael Leao',
    'Lautaro Martinez',
    'Julian Alvarez',
    'Khvicha Kvaratskhelia',
    'Bradley Barcola',
    'Endrick',
    'Viktor Gyokeres',
    'Serhou Guirassy',
    'Riyad Mahrez',
    'Pierre-Emerick Aubameyang',
    'Chancel Mbemba',
    'Cedric Bakambu',
    'Fiston Mayele',
    'Yoane Wissa',
    'Ademola Lookman',
    'Sadio Mane',
    'Mohamed Salah',
  ];

  const missingNames = EXTRA_GLOBAL_NAMES.filter((n) => !playerMap.has(normalizeText(n)));
  if (missingNames.length > 0) {
    const extraRes = await Promise.allSettled(
      missingNames.map((n) => searchSingleEspnPlayerWithPhoto(n))
    );
    for (const r of extraRes) {
      if (r.status === 'fulfilled' && r.value && r.value.photoUrl) {
        const k = normalizeText(r.value.name);
        if (!playerMap.has(k)) {
          playerMap.set(k, r.value);
        }
      }
    }
  }

  return {
    players: Array.from(playerMap.values()),
    clubs: Array.from(clubMap.values()),
  };
}

async function searchSingleEspnPlayerWithPhoto(name: string): Promise<VestiaireWorldPlayer | null> {
  const url = `https://site.web.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(name)}&type=player&limit=4`;
  const data = await fetchJsonFast<{
    items?: Array<{
      id?: string;
      displayName?: string;
      sport?: string;
      league?: string;
      team?: { displayName?: string };
      headshot?: { href?: string };
    }>;
  }>(url, 3000);

  const items = (data?.items || []).filter(
    (it) => (it.sport === 'soccer' || it.sport === 'basketball') && it.displayName
  );
  const best = items.find((it) => it.headshot?.href) || items[0];
  if (!best?.displayName) return null;

  let photoUrl = best.headshot?.href;
  if (!photoUrl) {
    photoUrl = await fetchFallbackPortraitPhoto(best.displayName);
  }
  if (!photoUrl) return null;

  return {
    id: `espn_${best.sport || 'soccer'}_${best.id || normalizeText(best.displayName)}`,
    handle: makeHandle(best.displayName),
    name: best.displayName,
    clubName: best.team?.displayName || 'International',
    league: best.league || undefined,
    sport: best.sport === 'basketball' ? 'Basketball' : 'Football',
    photoUrl,
    verified: true,
  };
}

async function fetchFallbackPortraitPhoto(playerName: string): Promise<string | undefined> {
  const tsdbUrl = `https://www.thesportsdb.com/api/v1/json/3/searchplayers.php?p=${encodeURIComponent(playerName)}`;
  const tsdb = await fetchJsonFast<{
    player?: Array<{ strThumb?: string; strCutout?: string; strRender?: string }>;
  }>(tsdbUrl, 2500);
  const p = tsdb?.player?.[0];
  if (p?.strCutout) return p.strCutout;
  if (p?.strThumb) return p.strThumb;
  if (p?.strRender) return p.strRender;

  const wikiSlug = encodeURIComponent(playerName.trim().replace(/\s+/g, '_'));
  const wiki = await fetchJsonFast<{ thumbnail?: { source?: string } }>(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${wikiSlug}`,
    2200
  );
  if (wiki?.thumbnail?.source) return wiki.thumbnail.source;

  return undefined;
}

export async function getVestiaireDirectory(): Promise<VestiaireDirectoryResponse> {
  if (cachedDirectory && Date.now() - cachedDirectory.updatedAtMs < DIRECTORY_TTL_MS) {
    return cachedDirectory;
  }
  if (directoryInflight) return directoryInflight;

  directoryInflight = (async () => {
    try {
      const { players, clubs } = await fetchLeagueTeamsAndRosters();
      const resp: VestiaireDirectoryResponse = {
        ok: true,
        players,
        clubs,
        totalPlayers: players.length,
        totalClubs: clubs.length,
        updatedAtMs: Date.now(),
      };
      cachedDirectory = resp;
      return resp;
    } finally {
      directoryInflight = null;
    }
  })();

  return directoryInflight;
}

export function warmVestiaireDirectory(): void {
  void getVestiaireDirectory().catch(() => {
    // Non-fatal background warm-up
  });
}

export async function searchWorldPlayers(query: string): Promise<VestiaireWorldPlayer[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const normQ = normalizeText(clean);

  const cached = playerSearchCache.get(normQ);
  if (cached && Date.now() - cached.at < SEARCH_TTL_MS) {
    return cached.items;
  }

  const resultsMap = new Map<string, VestiaireWorldPlayer>();

  // 1. Instant local matches from directory
  if (cachedDirectory) {
    for (const p of cachedDirectory.players) {
      if (
        normalizeText(p.name).includes(normQ) ||
        normalizeText(p.clubName).includes(normQ)
      ) {
        resultsMap.set(normalizeText(p.name), p);
      }
    }
  }

  // 2. Live global ESPN athlete search + TheSportsDB fallback in parallel
  const [espnRes, tsdbRes] = await Promise.allSettled([
    fetchJsonFast<{
      items?: Array<{
        id?: string;
        displayName?: string;
        sport?: string;
        league?: string;
        team?: { displayName?: string };
        headshot?: { href?: string };
      }>;
    }>(
      `https://site.web.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(clean)}&type=player&limit=30`,
      3200
    ),
    fetchJsonFast<{
      player?: Array<{
        idPlayer?: string;
        strPlayer?: string;
        strTeam?: string;
        strSport?: string;
        strPosition?: string;
        strNationality?: string;
        strNumber?: string;
        strCutout?: string;
        strThumb?: string;
      }>;
    }>(
      `https://www.thesportsdb.com/api/v1/json/3/searchplayers.php?p=${encodeURIComponent(clean)}`,
      3200
    ),
  ]);

  if (espnRes.status === 'fulfilled' && espnRes.value?.items) {
    for (const it of espnRes.value.items) {
      if ((it.sport !== 'soccer' && it.sport !== 'basketball') || !it.displayName) continue;
      const k = normalizeText(it.displayName);
      if (resultsMap.has(k)) continue;
      resultsMap.set(k, {
        id: `espn_${it.sport}_${it.id || k}`,
        handle: makeHandle(it.displayName),
        name: it.displayName,
        clubName: it.team?.displayName || 'International',
        league: it.league || undefined,
        sport: it.sport === 'basketball' ? 'Basketball' : 'Football',
        photoUrl: it.headshot?.href || undefined,
        verified: true,
      });
    }
  }

  if (tsdbRes.status === 'fulfilled' && tsdbRes.value?.player) {
    for (const p of tsdbRes.value.player) {
      if (!p.strPlayer) continue;
      const sportLow = (p.strSport || '').toLowerCase();
      if (sportLow && !sportLow.includes('soccer') && !sportLow.includes('foot') && !sportLow.includes('basket')) {
        continue;
      }
      const k = normalizeText(p.strPlayer);
      const photo = p.strCutout || p.strThumb || undefined;
      const existing = resultsMap.get(k);
      if (existing) {
        if (!existing.photoUrl && photo) existing.photoUrl = photo;
        if ((!existing.clubName || existing.clubName === 'International') && p.strTeam) {
          existing.clubName = p.strTeam;
        }
        if (!existing.position && p.strPosition) existing.position = p.strPosition;
        if (!existing.nationality && p.strNationality) existing.nationality = p.strNationality;
      } else {
        resultsMap.set(k, {
          id: `tsdb_${p.idPlayer || k}`,
          handle: makeHandle(p.strPlayer),
          name: p.strPlayer,
          clubName: p.strTeam || 'International',
          sport: sportLow.includes('basket') ? 'Basketball' : 'Football',
          position: p.strPosition || undefined,
          jersey: p.strNumber || undefined,
          nationality: p.strNationality || undefined,
          photoUrl: photo,
          verified: true,
        });
      }
    }
  }

  // Prioritize items with real portrait photos first
  const finalItems = Array.from(resultsMap.values())
    .sort((a, b) => (b.photoUrl ? 1 : 0) - (a.photoUrl ? 1 : 0))
    .slice(0, 40);

  if (playerSearchCache.size > 300) playerSearchCache.clear();
  playerSearchCache.set(normQ, { at: Date.now(), items: finalItems });
  return finalItems;
}

export async function searchWorldClubs(query: string): Promise<VestiaireWorldClub[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const normQ = normalizeText(clean);

  const cached = clubSearchCache.get(normQ);
  if (cached && Date.now() - cached.at < SEARCH_TTL_MS) {
    return cached.items;
  }

  const resultsMap = new Map<string, VestiaireWorldClub>();

  if (cachedDirectory) {
    for (const c of cachedDirectory.clubs) {
      if (normalizeText(c.name).includes(normQ) || normalizeText(c.league).includes(normQ)) {
        resultsMap.set(normalizeText(c.name), c);
      }
    }
  }

  const espnTeams = await fetchJsonFast<{
    items?: Array<{
      id?: string;
      displayName?: string;
      sport?: string;
      league?: string;
      logos?: Array<{ href?: string }>;
    }>;
  }>(
    `https://site.web.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(clean)}&type=team&limit=25`,
    3200
  );

  for (const t of espnTeams?.items || []) {
    if ((t.sport !== 'soccer' && t.sport !== 'basketball') || !t.displayName) continue;
    const k = normalizeText(t.displayName);
    if (!resultsMap.has(k)) {
      resultsMap.set(k, {
        id: `espn_club_${t.sport}_${t.id || k}`,
        handle: makeHandle(t.displayName),
        name: t.displayName,
        league: t.league || (t.sport === 'basketball' ? 'Basketball' : 'Football'),
        sport: t.sport === 'basketball' ? 'Basketball' : 'Football',
        logoUrl: t.logos?.[0]?.href,
        verified: true,
      });
    }
  }

  const items = Array.from(resultsMap.values()).slice(0, 35);
  if (clubSearchCache.size > 200) clubSearchCache.clear();
  clubSearchCache.set(normQ, { at: Date.now(), items });
  return items;
}
