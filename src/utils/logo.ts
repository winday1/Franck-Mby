// Official Team & League Logo Resolver
// Multi-source lookup: Instant ESPN/Official Map -> TheSportsDB API (key 3) -> Wikipedia FR/EN Image API

const teamLogoCache: Record<string, string> = {};
const leagueLogoCache: Record<string, string> = {};
const inFlightTeamRequests = new Map<string, Promise<string>>();
const inFlightLeagueRequests = new Map<string, Promise<string>>();

export function normalizeLogoKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[&'.\-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripClubAffixes(normalized: string): string {
  return normalized
    .replace(/\b(fc|cf|sc|ac|as|ss|us|rc|og|aj|ca|cd|ud|sd|rcd|osc|stade|olympique|sporting|club|athletic|real|inter|dynamo|fk|sk|bk|if|tsv|vfb|vfl|rb|sv|1)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function espnSoccerTeam(id: number | string): string {
  return `https://a.espncdn.com/i/teamlogos/soccer/500/${id}.png`;
}

function espnNbaTeam(code: string): string {
  return `https://a.espncdn.com/i/teamlogos/nba/500/${code}.png`;
}

function espnNflTeam(code: string): string {
  return `https://a.espncdn.com/i/teamlogos/nfl/500/${code}.png`;
}

function espnSoccerLeague(id: number | string): string {
  return `https://a.espncdn.com/i/leaguelogos/soccer/500/${id}.png`;
}

const TEAM_LOGO_MAP: Record<string, string> = {
  // Premier League & England
  'arsenal': espnSoccerTeam(359),
  'aston villa': espnSoccerTeam(362),
  'bournemouth': espnSoccerTeam(349),
  'afc bournemouth': espnSoccerTeam(349),
  'brentford': espnSoccerTeam(337),
  'brighton': espnSoccerTeam(331),
  'brighton hove albion': espnSoccerTeam(331),
  'chelsea': espnSoccerTeam(363),
  'crystal palace': espnSoccerTeam(384),
  'everton': espnSoccerTeam(368),
  'fulham': espnSoccerTeam(370),
  'ipswich': espnSoccerTeam(373),
  'ipswich town': espnSoccerTeam(373),
  'leicester': espnSoccerTeam(375),
  'leicester city': espnSoccerTeam(375),
  'liverpool': espnSoccerTeam(364),
  'manchester city': espnSoccerTeam(382),
  'man city': espnSoccerTeam(382),
  'manchester united': espnSoccerTeam(360),
  'man united': espnSoccerTeam(360),
  'man utd': espnSoccerTeam(360),
  'newcastle': espnSoccerTeam(361),
  'newcastle united': espnSoccerTeam(361),
  'nottingham forest': espnSoccerTeam(393),
  'nottingham': espnSoccerTeam(393),
  'southampton': espnSoccerTeam(376),
  'tottenham': espnSoccerTeam(367),
  'tottenham hotspur': espnSoccerTeam(367),
  'spurs': espnSoccerTeam(367),
  'west ham': espnSoccerTeam(371),
  'west ham united': espnSoccerTeam(371),
  'wolves': espnSoccerTeam(380),
  'wolverhampton': espnSoccerTeam(380),
  'wolverhampton wanderers': espnSoccerTeam(380),
  'leeds': espnSoccerTeam(357),
  'leeds united': espnSoccerTeam(357),
  'burnley': espnSoccerTeam(379),
  'sheffield united': espnSoccerTeam(398),
  'sunderland': espnSoccerTeam(366),
  'luton': espnSoccerTeam(301),
  'luton town': espnSoccerTeam(301),
  'norwich': espnSoccerTeam(381),
  'watford': espnSoccerTeam(395),
  'west brom': espnSoccerTeam(383),
  'middlesbrough': espnSoccerTeam(369),

  // La Liga & Spain
  'real madrid': espnSoccerTeam(86),
  'barcelona': espnSoccerTeam(83),
  'fc barcelona': espnSoccerTeam(83),
  'fc barcelone': espnSoccerTeam(83),
  'barcelone': espnSoccerTeam(83),
  'barca': espnSoccerTeam(83),
  'atletico madrid': espnSoccerTeam(1068),
  'atletico de madrid': espnSoccerTeam(1068),
  'atletico': espnSoccerTeam(1068),
  'athletic bilbao': espnSoccerTeam(93),
  'athletic club': espnSoccerTeam(93),
  'bilbao': espnSoccerTeam(93),
  'real sociedad': espnSoccerTeam(89),
  'villarreal': espnSoccerTeam(102),
  'real betis': espnSoccerTeam(244),
  'betis': espnSoccerTeam(244),
  'betis seville': espnSoccerTeam(244),
  'sevilla': espnSoccerTeam(243),
  'fc seville': espnSoccerTeam(243),
  'seville': espnSoccerTeam(243),
  'valencia': espnSoccerTeam(94),
  'valence': espnSoccerTeam(94),
  'celta vigo': espnSoccerTeam(85),
  'osasuna': espnSoccerTeam(97),
  'getafe': espnSoccerTeam(2922),
  'girona': espnSoccerTeam(9812),
  'gerone': espnSoccerTeam(9812),
  'mallorca': espnSoccerTeam(84),
  'majorque': espnSoccerTeam(84),
  'rayo vallecano': espnSoccerTeam(101),
  'las palmas': espnSoccerTeam(98),
  'alaves': espnSoccerTeam(96),
  'espanyol': espnSoccerTeam(88),
  'leganes': espnSoccerTeam(17534),
  'valladolid': espnSoccerTeam(95),
  'real valladolid': espnSoccerTeam(95),
  'levante': espnSoccerTeam(1538),
  'granada': espnSoccerTeam(3747),
  'cadiz': espnSoccerTeam(3842),
  'almeria': espnSoccerTeam(6832),

  // Ligue 1 & France
  'psg': espnSoccerTeam(160),
  'paris sg': espnSoccerTeam(160),
  'paris saint germain': espnSoccerTeam(160),
  'marseille': espnSoccerTeam(176),
  'olympique de marseille': espnSoccerTeam(176),
  'om': espnSoccerTeam(176),
  'lyon': espnSoccerTeam(167),
  'olympique lyonnais': espnSoccerTeam(167),
  'ol': espnSoccerTeam(167),
  'monaco': espnSoccerTeam(174),
  'as monaco': espnSoccerTeam(174),
  'lille': espnSoccerTeam(166),
  'losc': espnSoccerTeam(166),
  'losc lille': espnSoccerTeam(166),
  'nice': espnSoccerTeam(2502),
  'ogc nice': espnSoccerTeam(2502),
  'lens': espnSoccerTeam(175),
  'rc lens': espnSoccerTeam(175),
  'rennes': espnSoccerTeam(169),
  'stade rennais': espnSoccerTeam(169),
  'strasbourg': espnSoccerTeam(180),
  'rc strasbourg': espnSoccerTeam(180),
  'brest': espnSoccerTeam(6997),
  'stade brestois': espnSoccerTeam(6997),
  'reims': espnSoccerTeam(3243),
  'stade de reims': espnSoccerTeam(3243),
  'toulouse': espnSoccerTeam(179),
  'nantes': espnSoccerTeam(165),
  'fc nantes': espnSoccerTeam(165),
  'montpellier': espnSoccerTeam(274),
  'auxerre': espnSoccerTeam(172),
  'aj auxerre': espnSoccerTeam(172),
  'angers': espnSoccerTeam(7868),
  'saint etienne': espnSoccerTeam(178),
  'as saint etienne': espnSoccerTeam(178),
  'asse': espnSoccerTeam(178),
  'le havre': espnSoccerTeam(3236),
  'lorient': espnSoccerTeam(273),
  'metz': espnSoccerTeam(177),
  'paris fc': espnSoccerTeam(6851),

  // Serie A & Italy
  'inter': espnSoccerTeam(110),
  'inter milan': espnSoccerTeam(110),
  'internazionale': espnSoccerTeam(110),
  'ac milan': espnSoccerTeam(103),
  'milan': espnSoccerTeam(103),
  'milan ac': espnSoccerTeam(103),
  'juventus': espnSoccerTeam(111),
  'juve': espnSoccerTeam(111),
  'napoli': espnSoccerTeam(114),
  'naples': espnSoccerTeam(114),
  'roma': espnSoccerTeam(104),
  'as roma': espnSoccerTeam(104),
  'as rome': espnSoccerTeam(104),
  'lazio': espnSoccerTeam(112),
  'lazio rome': espnSoccerTeam(112),
  'atalanta': espnSoccerTeam(105),
  'atalanta bergame': espnSoccerTeam(105),
  'fiorentina': espnSoccerTeam(109),
  'bologna': espnSoccerTeam(107),
  'bologne': espnSoccerTeam(107),
  'torino': espnSoccerTeam(239),
  'udinese': espnSoccerTeam(118),
  'genoa': espnSoccerTeam(3263),
  'cagliari': espnSoccerTeam(2925),
  'verona': espnSoccerTeam(119),
  'hellas verona': espnSoccerTeam(119),
  'lecce': espnSoccerTeam(113),
  'empoli': espnSoccerTeam(2574),
  'parma': espnSoccerTeam(115),
  'parme': espnSoccerTeam(115),
  'como': espnSoccerTeam(2572),
  'monza': espnSoccerTeam(4007),
  'venezia': espnSoccerTeam(121),
  'sassuolo': espnSoccerTeam(3997),

  // Bundesliga & Germany
  'bayern munich': espnSoccerTeam(132),
  'bayern': espnSoccerTeam(132),
  'fc bayern': espnSoccerTeam(132),
  'dortmund': espnSoccerTeam(124),
  'borussia dortmund': espnSoccerTeam(124),
  'bvb': espnSoccerTeam(124),
  'bayer leverkusen': espnSoccerTeam(131),
  'leverkusen': espnSoccerTeam(131),
  'rb leipzig': espnSoccerTeam(11420),
  'leipzig': espnSoccerTeam(11420),
  'stuttgart': espnSoccerTeam(134),
  'vfb stuttgart': espnSoccerTeam(134),
  'eintracht frankfurt': espnSoccerTeam(125),
  'eintracht francfort': espnSoccerTeam(125),
  'frankfurt': espnSoccerTeam(125),
  'francfort': espnSoccerTeam(125),
  'freiburg': espnSoccerTeam(126),
  'fribourg': espnSoccerTeam(126),
  'wolfsburg': espnSoccerTeam(138),
  'monchengladbach': espnSoccerTeam(268),
  'borussia monchengladbach': espnSoccerTeam(268),
  'hoffenheim': espnSoccerTeam(7911),
  'werder bremen': espnSoccerTeam(137),
  'werder breme': espnSoccerTeam(137),
  'union berlin': espnSoccerTeam(598),
  'mainz': espnSoccerTeam(2950),
  'mayence': espnSoccerTeam(2950),
  'augsburg': espnSoccerTeam(3841),
  'bochum': espnSoccerTeam(127),
  'heidenheim': espnSoccerTeam(6418),
  'st pauli': espnSoccerTeam(270),
  'holstein kiel': espnSoccerTeam(7884),
  'schalke 04': espnSoccerTeam(133),
  'schalke': espnSoccerTeam(133),
  'hamburg': espnSoccerTeam(128),
  'hambourg': espnSoccerTeam(128),
  'koln': espnSoccerTeam(122),
  'cologne': espnSoccerTeam(122),

  // Rest of Europe, Saudi, Americas
  'benfica': espnSoccerTeam(1929),
  'sl benfica': espnSoccerTeam(1929),
  'porto': espnSoccerTeam(437),
  'fc porto': espnSoccerTeam(437),
  'sporting cp': espnSoccerTeam(2250),
  'sporting portugal': espnSoccerTeam(2250),
  'sporting lisbonne': espnSoccerTeam(2250),
  'braga': espnSoccerTeam(2994),
  'sporting braga': espnSoccerTeam(2994),
  'ajax': espnSoccerTeam(139),
  'ajax amsterdam': espnSoccerTeam(139),
  'psv': espnSoccerTeam(148),
  'psv eindhoven': espnSoccerTeam(148),
  'feyenoord': espnSoccerTeam(142),
  'az alkmaar': espnSoccerTeam(140),
  'club brugge': espnSoccerTeam(570),
  'club bruges': espnSoccerTeam(570),
  'bruges': espnSoccerTeam(570),
  'anderlecht': espnSoccerTeam(440),
  'rsc anderlecht': espnSoccerTeam(440),
  'union saint gilloise': espnSoccerTeam(5807),
  'union sg': espnSoccerTeam(5807),
  'genk': espnSoccerTeam(938),
  'galatasaray': espnSoccerTeam(432),
  'fenerbahce': espnSoccerTeam(436),
  'besiktas': espnSoccerTeam(1895),
  'trabzonspor': espnSoccerTeam(997),
  'celtic': espnSoccerTeam(256),
  'rangers': espnSoccerTeam(257),
  'inter miami': espnSoccerTeam(20232),
  'la galaxy': espnSoccerTeam(187),
  'lafc': espnSoccerTeam(18966),
  'al hilal': espnSoccerTeam(929),
  'al nassr': espnSoccerTeam(817),
  'al ittihad': espnSoccerTeam(930),
  'al ahli': espnSoccerTeam(927),
  'flamengo': espnSoccerTeam(819),
  'palmeiras': espnSoccerTeam(2029),
  'boca juniors': espnSoccerTeam(5),
  'river plate': espnSoccerTeam(16),
  'sao paulo': espnSoccerTeam(2026),
  'santos': espnSoccerTeam(2674),
  'botafogo': espnSoccerTeam(6086),

  // National Football Teams
  'france': espnSoccerTeam(478),
  'brazil': espnSoccerTeam(205),
  'bresil': espnSoccerTeam(205),
  'argentina': espnSoccerTeam(202),
  'argentine': espnSoccerTeam(202),
  'spain': espnSoccerTeam(164),
  'espagne': espnSoccerTeam(164),
  'england': espnSoccerTeam(448),
  'angleterre': espnSoccerTeam(448),
  'germany': espnSoccerTeam(481),
  'allemagne': espnSoccerTeam(481),
  'portugal': espnSoccerTeam(482),
  'italy': espnSoccerTeam(162),
  'italie': espnSoccerTeam(162),
  'netherlands': espnSoccerTeam(449),
  'pays bas': espnSoccerTeam(449),
  'belgium': espnSoccerTeam(459),
  'belgique': espnSoccerTeam(459),
  'morocco': espnSoccerTeam(2869),
  'maroc': espnSoccerTeam(2869),
  'senegal': espnSoccerTeam(654),
  'ivory coast': espnSoccerTeam(4791),
  'cote d ivoire': espnSoccerTeam(4791),
  'cameroon': espnSoccerTeam(656),
  'cameroun': espnSoccerTeam(656),
  'nigeria': espnSoccerTeam(657),
  'egypt': espnSoccerTeam(658),
  'egypte': espnSoccerTeam(658),
  'algeria': espnSoccerTeam(624),
  'algerie': espnSoccerTeam(624),
  'tunisia': espnSoccerTeam(659),
  'tunisie': espnSoccerTeam(659),
  'ghana': espnSoccerTeam(4469),
  'dr congo': espnSoccerTeam(4353),
  'congo dr': espnSoccerTeam(4353),
  'rd congo': espnSoccerTeam(4353),
  'rdc': espnSoccerTeam(4353),

  // NBA Teams
  'lakers': espnNbaTeam('lal'),
  'los angeles lakers': espnNbaTeam('lal'),
  'la lakers': espnNbaTeam('lal'),
  'warriors': espnNbaTeam('gs'),
  'golden state warriors': espnNbaTeam('gs'),
  'golden state': espnNbaTeam('gs'),
  'bulls': espnNbaTeam('chi'),
  'chicago bulls': espnNbaTeam('chi'),
  'celtics': espnNbaTeam('bos'),
  'boston celtics': espnNbaTeam('bos'),
  'heat': espnNbaTeam('mia'),
  'miami heat': espnNbaTeam('mia'),
  'bucks': espnNbaTeam('mil'),
  'milwaukee bucks': espnNbaTeam('mil'),
  'nuggets': espnNbaTeam('den'),
  'denver nuggets': espnNbaTeam('den'),
  'knicks': espnNbaTeam('ny'),
  'new york knicks': espnNbaTeam('ny'),
  'nets': espnNbaTeam('bkn'),
  'brooklyn nets': espnNbaTeam('bkn'),
  '76ers': espnNbaTeam('phi'),
  'sixers': espnNbaTeam('phi'),
  'philadelphia 76ers': espnNbaTeam('phi'),
  'mavericks': espnNbaTeam('dal'),
  'dallas mavericks': espnNbaTeam('dal'),
  'suns': espnNbaTeam('phx'),
  'phoenix suns': espnNbaTeam('phx'),
  'clippers': espnNbaTeam('lac'),
  'la clippers': espnNbaTeam('lac'),
  'san antonio': espnNbaTeam('sa'),
  'san antonio spurs': espnNbaTeam('sa'),
  'thunder': espnNbaTeam('okc'),
  'oklahoma city thunder': espnNbaTeam('okc'),
  'timberwolves': espnNbaTeam('min'),
  'minnesota timberwolves': espnNbaTeam('min'),
  'cavaliers': espnNbaTeam('cle'),
  'cleveland cavaliers': espnNbaTeam('cle'),
  'pacers': espnNbaTeam('ind'),
  'indiana pacers': espnNbaTeam('ind'),
  'magic': espnNbaTeam('orl'),
  'orlando magic': espnNbaTeam('orl'),
  'rockets': espnNbaTeam('hou'),
  'houston rockets': espnNbaTeam('hou'),
  'grizzlies': espnNbaTeam('mem'),
  'memphis grizzlies': espnNbaTeam('mem'),
  'hawks': espnNbaTeam('atl'),
  'atlanta hawks': espnNbaTeam('atl'),
  'raptors': espnNbaTeam('tor'),
  'toronto raptors': espnNbaTeam('tor'),
  'kings': espnNbaTeam('sac'),
  'sacramento kings': espnNbaTeam('sac'),

  // NFL popular teams
  'chiefs': espnNflTeam('kc'),
  'kansas city chiefs': espnNflTeam('kc'),
  'eagles': espnNflTeam('phi'),
  'philadelphia eagles': espnNflTeam('phi'),
  '49ers': espnNflTeam('sf'),
  'san francisco 49ers': espnNflTeam('sf'),
  'cowboys': espnNflTeam('dal'),
  'dallas cowboys': espnNflTeam('dal'),
  'ravens': espnNflTeam('bal'),
  'bills': espnNflTeam('buf'),
};

const LEAGUE_LOGO_MAP: Record<string, string> = {
  'premier league': espnSoccerLeague(23),
  'epl': espnSoccerLeague(23),
  'english premier league': espnSoccerLeague(23),
  'angleterre premier league': espnSoccerLeague(23),
  'champions league': espnSoccerLeague(2),
  'uefa champions league': espnSoccerLeague(2),
  'ligue des champions': espnSoccerLeague(2),
  'ucl': espnSoccerLeague(2),
  'ldc': espnSoccerLeague(2),
  'europa league': espnSoccerLeague(2310),
  'uefa europa league': espnSoccerLeague(2310),
  'uel': espnSoccerLeague(2310),
  'conference league': espnSoccerLeague(20296),
  'uefa conference league': espnSoccerLeague(20296),
  'uefa europa conference league': espnSoccerLeague(20296),
  'la liga': espnSoccerLeague(15),
  'laliga': espnSoccerLeague(15),
  'liga': espnSoccerLeague(15),
  'espagne la liga': espnSoccerLeague(15),
  'serie a': espnSoccerLeague(12),
  'italie serie a': espnSoccerLeague(12),
  'bundesliga': espnSoccerLeague(10),
  'allemagne bundesliga': espnSoccerLeague(10),
  'ligue 1': espnSoccerLeague(9),
  'ligue 1 mcdonald s': espnSoccerLeague(9),
  'ligue 1 uber eats': espnSoccerLeague(9),
  'france ligue 1': espnSoccerLeague(9),
  'ligue 2': espnSoccerLeague(96),
  'eredivisie': espnSoccerLeague(11),
  'liga portugal': espnSoccerLeague(14),
  'primeira liga': espnSoccerLeague(14),
  'championship': espnSoccerLeague(24),
  'efl championship': espnSoccerLeague(24),
  'fa cup': espnSoccerLeague(40),
  'emirates fa cup': espnSoccerLeague(40),
  'carabao cup': espnSoccerLeague(41),
  'efl cup': espnSoccerLeague(41),
  'copa del rey': espnSoccerLeague(80),
  'coupe du roi': espnSoccerLeague(80),
  'coupe de france': espnSoccerLeague(182),
  'coppa italia': espnSoccerLeague(2192),
  'dfb pokal': espnSoccerLeague(2061),
  'mls': espnSoccerLeague(19),
  'major league soccer': espnSoccerLeague(19),
  'saudi pro league': espnSoccerLeague(2488),
  'roshn saudi league': espnSoccerLeague(2488),
  'super lig': espnSoccerLeague(18),
  'turkish super lig': espnSoccerLeague(18),
  'jupiler pro league': espnSoccerLeague(6),
  'belgian pro league': espnSoccerLeague(6),
  'pro league': espnSoccerLeague(6),
  'world cup': espnSoccerLeague(4),
  'coupe du monde': espnSoccerLeague(4),
  'fifa world cup': espnSoccerLeague(4),
  'euro': espnSoccerLeague(5),
  'uefa euro': espnSoccerLeague(5),
  'nations league': espnSoccerLeague(20312),
  'uefa nations league': espnSoccerLeague(20312),
  'ligue des nations': espnSoccerLeague(20312),
  'copa america': espnSoccerLeague(83),
  'can': espnSoccerLeague(67),
  'afcon': espnSoccerLeague(67),
  'coupe d afrique': espnSoccerLeague(67),
  'africa cup of nations': espnSoccerLeague(67),
  'caf champions league': espnSoccerLeague(2298),
  'ligue des champions caf': espnSoccerLeague(2298),
  'copa libertadores': espnSoccerLeague(13),
  'brasileirao': espnSoccerLeague(85),
  'nba': 'https://a.espncdn.com/i/teamlogos/leagues/500/nba.png',
  'wnba': 'https://a.espncdn.com/i/teamlogos/leagues/500/wnba.png',
  'nfl': 'https://a.espncdn.com/i/teamlogos/leagues/500/nfl.png',
  'mlb': 'https://a.espncdn.com/i/teamlogos/leagues/500/mlb.png',
  'nhl': 'https://a.espncdn.com/i/teamlogos/leagues/500/nhl.png',
  'ufc': 'https://a.espncdn.com/i/teamlogos/leagues/500/ufc.png',
  'f1': 'https://a.espncdn.com/i/teamlogos/leagues/500/f1.png',
  'formula 1': 'https://a.espncdn.com/i/teamlogos/leagues/500/f1.png',
  'formule 1': 'https://a.espncdn.com/i/teamlogos/leagues/500/f1.png',
};

function findBestMapMatch(normalized: string, map: Record<string, string>): string | null {
  if (!normalized) return null;
  if (map[normalized]) return map[normalized];

  const stripped = stripClubAffixes(normalized);
  if (stripped && map[stripped]) return map[stripped];

  // Substring match favoring longest known key contained inside query
  let bestKey = '';
  for (const key of Object.keys(map)) {
    if (key.length < 3) continue;
    const regex = new RegExp(`(^|\\s)${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`);
    if (regex.test(normalized) && key.length > bestKey.length) {
      bestKey = key;
    }
  }
  return bestKey ? map[bestKey] : null;
}

async function fetchWithTimeout(url: string, timeoutMs = 4500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function queryTheSportsDbTeam(query: string): Promise<string> {
  if (!query) return '';
  try {
    const res = await fetchWithTimeout(
      `https://www.thesportsdb.com/api/v1/json/3/searchteams.php?t=${encodeURIComponent(query)}`
    );
    if (!res.ok) return '';
    const data = await res.json();
    const teams = Array.isArray(data?.teams) ? data.teams : [];
    for (const t of teams) {
      const badge = t?.strBadge || t?.strTeamBadge;
      if (typeof badge === 'string' && badge.startsWith('http')) {
        return badge;
      }
    }
  } catch {
    // Ignore transient network error
  }
  return '';
}

async function queryWikipediaImage(lang: 'en' | 'fr', searchTerm: string): Promise<string> {
  if (!searchTerm) return '';
  try {
    const url = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      searchTerm
    )}&gsrlimit=3&prop=pageimages&piprop=thumbnail&pithumbsize=240&format=json&origin=*`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return '';
    const data = await res.json();
    const pagesObj = data?.query?.pages;
    if (!pagesObj || typeof pagesObj !== 'object') return '';
    const pages = Object.values(pagesObj) as Array<{
      index?: number;
      thumbnail?: { source?: string };
    }>;
    pages.sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
    for (const p of pages) {
      const src = p.thumbnail?.source;
      if (typeof src === 'string' && src.startsWith('http')) {
        return src;
      }
    }
  } catch {
    // Ignore network error
  }
  return '';
}

async function resolveTeamFromApis(cleanName: string): Promise<string> {
  const norm = normalizeLogoKey(cleanName);
  const stripped = stripClubAffixes(norm);

  // 1. TheSportsDB full name -> stripped name
  const tsdbFull = await queryTheSportsDbTeam(cleanName);
  if (tsdbFull) return tsdbFull;

  if (stripped && stripped !== norm && stripped.length >= 3) {
    const tsdbStripped = await queryTheSportsDbTeam(stripped);
    if (tsdbStripped) return tsdbStripped;
  }

  // 2. Wikipedia EN & FR image search fallback (covers African/local clubs & individual athletes)
  const wikiEn = await queryWikipediaImage('en', `${cleanName} football OR basketball OR club`);
  if (wikiEn) return wikiEn;

  const wikiFr = await queryWikipediaImage('fr', `${cleanName} club`);
  if (wikiFr) return wikiFr;

  const wikiPlain = await queryWikipediaImage('en', cleanName);
  if (wikiPlain) return wikiPlain;

  return '';
}

export function getTeamLogo(_teamName: string): string {
  return '';
}

export async function getTeamLogoAsync(
  teamName: string,
  options?: { skipPrimaryMap?: boolean }
): Promise<string> {
  if (!teamName) return '';
  const cleanName = teamName.trim();
  if (!cleanName || cleanName === 'WD' || cleanName === 'WS') return '';
  const norm = normalizeLogoKey(cleanName);
  const cacheKey = options?.skipPrimaryMap ? `api:${norm}` : norm;

  if (teamLogoCache[cacheKey]) {
    return teamLogoCache[cacheKey];
  }

  if (!options?.skipPrimaryMap) {
    const mapped = findBestMapMatch(norm, TEAM_LOGO_MAP);
    if (mapped) {
      teamLogoCache[cacheKey] = mapped;
      return mapped;
    }
  }

  const existingPromise = inFlightTeamRequests.get(cacheKey);
  if (existingPromise) return existingPromise;

  const task = resolveTeamFromApis(cleanName)
    .then((url) => {
      if (url) {
        teamLogoCache[cacheKey] = url;
        teamLogoCache[norm] = url;
      }
      return url;
    })
    .finally(() => {
      inFlightTeamRequests.delete(cacheKey);
    });

  inFlightTeamRequests.set(cacheKey, task);
  return task;
}

async function resolveLeagueFromApis(cleanName: string, sport?: string): Promise<string> {
  const queries = [
    `${cleanName} ${sport || ''} logo`.trim(),
    `${cleanName} competition football`,
    cleanName,
  ];

  for (const q of queries) {
    const wikiEn = await queryWikipediaImage('en', q);
    if (wikiEn) return wikiEn;
    const wikiFr = await queryWikipediaImage('fr', q);
    if (wikiFr) return wikiFr;
  }
  return '';
}

export async function getLeagueLogoAsync(
  leagueName: string,
  options?: { sport?: string; skipPrimaryMap?: boolean }
): Promise<string> {
  if (!leagueName) return '';
  const cleanName = leagueName.trim();
  if (!cleanName || cleanName.toLowerCase() === 'compétition') return '';

  const norm = normalizeLogoKey(cleanName);
  const cacheKey = options?.skipPrimaryMap ? `api:${norm}` : norm;

  if (leagueLogoCache[cacheKey]) {
    return leagueLogoCache[cacheKey];
  }

  if (!options?.skipPrimaryMap) {
    const mapped = findBestMapMatch(norm, LEAGUE_LOGO_MAP);
    if (mapped) {
      leagueLogoCache[cacheKey] = mapped;
      return mapped;
    }
  }

  const existingPromise = inFlightLeagueRequests.get(cacheKey);
  if (existingPromise) return existingPromise;

  const task = resolveLeagueFromApis(cleanName, options?.sport)
    .then((url) => {
      if (url) {
        leagueLogoCache[cacheKey] = url;
        leagueLogoCache[norm] = url;
      }
      return url;
    })
    .finally(() => {
      inFlightLeagueRequests.delete(cacheKey);
    });

  inFlightLeagueRequests.set(cacheKey, task);
  return task;
}

export function getInitials(name: string): string {
  if (!name) return 'WS';
  return name
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .substring(0, 3);
}
