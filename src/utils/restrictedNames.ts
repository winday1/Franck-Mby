export const RESTRICTED_NAME_ERROR =
  "Le nom « Franck Mby » est réservé et ne peut pas être utilisé.";

export type RestrictedNameReason = 'reserved' | 'club' | 'player';

export interface NameRestrictionResult {
  blocked: boolean;
  reason?: RestrictedNameReason;
  matchedLabel?: string;
  message?: string;
}

export function normalizeSportsName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactNormalized(value: string): string {
  return normalizeSportsName(value).replace(/\s+/g, '');
}

function tokenize(value: string): string[] {
  return normalizeSportsName(value)
    .split(' ')
    .map((t) => t.trim())
    .filter(Boolean);
}

// Clubs, sélections et équipes connus (tout format / alias courants)
const KNOWN_CLUB_LABELS: string[] = [
  // Ligue 1 & France
  'Paris Saint-Germain', 'PSG', 'Paris SG', 'Olympique de Marseille', 'Marseille', 'OM',
  'Olympique Lyonnais', 'Lyon', 'OL', 'AS Monaco', 'Monaco', 'LOSC', 'Lille',
  'RC Lens', 'Lens', 'OGC Nice', 'Nice', 'Stade Rennais', 'Rennes',
  'Stade Brestois', 'Brest', 'RC Strasbourg', 'Strasbourg', 'FC Nantes', 'Nantes',
  'Toulouse FC', 'Toulouse', 'Stade de Reims', 'Reims', 'Montpellier HSC', 'Montpellier',
  'AS Saint-Etienne', 'Saint-Etienne', 'ASSE', 'AJ Auxerre', 'Auxerre', 'Angers SCO', 'Le Havre',
  // Premier League
  'Arsenal', 'Manchester City', 'Man City', 'Liverpool', 'Chelsea', 'Manchester United', 'Man Utd',
  'Man United', 'Tottenham Hotspur', 'Tottenham', 'Spurs', 'Newcastle United', 'Newcastle',
  'Aston Villa', 'West Ham United', 'West Ham', 'Brighton', 'Crystal Palace', 'Fulham',
  'Brentford', 'Wolverhampton', 'Wolves', 'Everton', 'Nottingham Forest', 'Bournemouth',
  'Leicester City', 'Ipswich Town', 'Southampton', 'Leeds United',
  // LaLiga
  'Real Madrid', 'FC Barcelone', 'FC Barcelona', 'Barcelona', 'Barcelone', 'Barca',
  'Atletico Madrid', 'Atletico de Madrid', 'Atletico', 'Athletic Bilbao', 'Athletic Club',
  'Real Sociedad', 'Real Betis', 'Betis', 'Villarreal', 'Sevilla', 'FC Seville', 'Seville',
  'Girona', 'Valencia', 'Valence', 'Celta Vigo', 'Getafe', 'Osasuna', 'Mallorca', 'Majorque',
  'Rayo Vallecano', 'Espanyol',
  // Serie A
  'Inter Milan', 'Internazionale', 'AC Milan', 'Milan AC', 'Juventus', 'Juve',
  'Napoli', 'Naples', 'AS Roma', 'Roma', 'Lazio', 'Atalanta', 'Fiorentina', 'Bologna', 'Bologne',
  'Torino', 'Udinese', 'Genoa', 'Como', 'Parma',
  // Bundesliga
  'Bayern Munich', 'Bayern Munchen', 'Bayern', 'Borussia Dortmund', 'Dortmund', 'BVB',
  'Bayer Leverkusen', 'Leverkusen', 'RB Leipzig', 'Leipzig', 'Eintracht Frankfurt', 'Eintracht Francfort',
  'VfB Stuttgart', 'Stuttgart', 'Borussia Monchengladbach', 'Gladbach', 'VfL Wolfsburg', 'Wolfsburg',
  'Freiburg', 'Fribourg', 'Werder Bremen', 'Hoffenheim', 'Union Berlin',
  // Portugal / Pays-Bas / Turquie / Belgique / Ecosse / Autres Europe
  'Benfica', 'SL Benfica', 'FC Porto', 'Porto', 'Sporting CP', 'Sporting Portugal', 'Sporting Lisbonne',
  'SC Braga', 'Braga', 'Ajax', 'Ajax Amsterdam', 'PSV', 'PSV Eindhoven', 'Feyenoord', 'AZ Alkmaar',
  'Galatasaray', 'Fenerbahce', 'Besiktas', 'Trabzonspor',
  'Club Brugge', 'Club Bruges', 'Anderlecht', 'Union Saint-Gilloise', 'Standard Liege', 'KRC Genk',
  'Celtic', 'Rangers', 'Shakhtar Donetsk', 'Dynamo Kyiv', 'Red Bull Salzburg', 'Olympiacos', 'Panathinaikos',
  // Arabie Saoudite / MLS / Amériques
  'Al Nassr', 'Al Hilal', 'Al Ittihad', 'Al Ahli', 'Inter Miami', 'LA Galaxy', 'LAFC',
  'Flamengo', 'Palmeiras', 'Botafogo', 'Sao Paulo', 'Corinthians', 'Santos', 'Fluminense', 'Atletico Mineiro',
  'River Plate', 'Boca Juniors', 'Racing Club', 'Club America',
  // Afrique / CAF
  'TP Mazembe', 'Mazembe', 'AS Vita Club', 'Vita Club', 'DCMP', 'FC Saint Eloi Lupopo', 'Lupopo',
  'Al Ahly', 'Zamalek', 'Pyramids FC', 'Wydad AC', 'Wydad', 'Raja Casablanca', 'Raja',
  'Esperance de Tunis', 'Esperance Tunis', 'Etoile du Sahel', 'Mamelodi Sundowns', 'Sundowns',
  'Orlando Pirates', 'Kaizer Chiefs', 'Simba SC', 'Young Africans', 'Yanga', 'ASEC Mimosas',
  'Horoya AC', 'USM Alger', 'CR Belouizdad', 'MC Alger', 'JS Kabylie', 'Petro de Luanda',
  // Sélections nationales majeures
  'Equipe de France', 'Les Bleus', 'Selecao', 'Real', 'FC Bayern',
  // NBA
  'Los Angeles Lakers', 'Lakers', 'Boston Celtics', 'Celtics', 'Golden State Warriors', 'Warriors',
  'Milwaukee Bucks', 'Bucks', 'Denver Nuggets', 'Nuggets', 'Miami Heat', 'Heat',
  'New York Knicks', 'Knicks', 'Philadelphia 76ers', 'Sixers', 'Phoenix Suns', 'Suns',
  'Dallas Mavericks', 'Mavericks', 'Mavs', 'Oklahoma City Thunder', 'Chicago Bulls', 'Bulls',
  'San Antonio Spurs', 'Brooklyn Nets', 'Minnesota Timberwolves', 'Cleveland Cavaliers',
];

// Sigles courts : uniquement si correspondance exacte (évite "Romain" -> "OM" ou "Olivier" -> "OL")
const SHORT_CLUB_TOKENS = new Set([
  'psg', 'om', 'ol', 'bvb', 'losc', 'asse', 'psv', 'lafc', 'dcmp', 'fcb', 'rma', 'afc', 'cfc', 'mufc', 'mcfc',
]);

// Joueurs célèbres (noms complets)
const KNOWN_PLAYER_FULL_NAMES: string[] = [
  'Kylian Mbappe', 'Lionel Messi', 'Cristiano Ronaldo', 'Neymar Jr', 'Neymar',
  'Erling Haaland', 'Jude Bellingham', 'Vinicius Junior', 'Vinicius Jr', 'Lamine Yamal',
  'Ousmane Dembele', 'Mohamed Salah', 'Antoine Griezmann', 'Kevin De Bruyne', 'Harry Kane',
  'Robert Lewandowski', 'Karim Benzema', 'Luka Modric', 'Toni Kroos', 'Bukayo Saka',
  'Cole Palmer', 'Phil Foden', 'Jamal Musiala', 'Florian Wirtz', 'Rodrigo Hernandez',
  'Martin Odegaard', 'Declan Rice', 'William Saliba', 'Virgil van Dijk', 'Alisson Becker',
  'Thibaut Courtois', 'Gianluigi Donnarumma', 'Mike Maignan', 'Achraf Hakimi', 'Theo Hernandez',
  'Jules Kounde', 'Eduardo Camavinga', 'Aurelien Tchouameni', 'Federico Valverde', 'Rodrygo Goes',
  'Victor Osimhen', 'Romelu Lukaku', 'Rafael Leao', 'Lautaro Martinez', 'Julian Alvarez',
  'Khvicha Kvaratskhelia', 'Bradley Barcola', 'Desire Doue', 'Warren Zaire-Emery', 'Randal Kolo Muani',
  'Marcus Thuram', 'Olivier Giroud', 'NGolo Kante', 'Paul Pogba', 'Kingsley Coman',
  'Marcus Rashford', 'Bruno Fernandes', 'Bernardo Silva', 'Ruben Dias', 'Joao Neves',
  'Vitinha', 'Nuno Mendes', 'Marquinhos', 'Dayot Upamecano', 'Ibrahima Konate',
  'Trent Alexander-Arnold', 'Mohamed Kudus', 'Viktor Gyokeres', 'Alexander Isak', 'Heung-Min Son',
  'Son Heung-Min', 'Paulo Dybala', 'Alexis Mac Allister', 'Enzo Fernandez', 'Emiliano Martinez',
  'Raphinha', 'Pedri Gonzalez', 'Gavi', 'Pau Cubarsi', 'Dani Olmo', 'Nico Williams',
  'Marc-Andre ter Stegen', 'Jan Oblak', 'Manuel Neuer', 'Joshua Kimmich', 'Leroy Sane',
  'Serge Gnabry', 'Harry Maguire', 'Darwin Nunez', 'Luis Diaz', 'Cody Gakpo', 'Diogo Jota',
  'Sadio Mane', 'Riyad Mahrez', 'Pierre-Emerick Aubameyang', 'Serhou Guirassy', 'Nicolas Jackson',
  'Chancel Mbemba', 'Yoane Wissa', 'Cedric Bakambu', 'Gaetan Laura', 'Fiston Mayele',
  'Simon Banza', 'Meshack Elia', 'Theo Bongonda', 'Silas Katompa', 'Arthur Masuaku',
  'Samuel Etoo', 'Didier Drogba', 'Yaya Toure', 'Zinedine Zidane', 'Thierry Henry',
  'Ronaldinho', 'Ronaldo Nazario', 'Roberto Carlos', 'Paolo Maldini', 'Diego Maradona',
  'Pele', 'Johan Cruyff', 'Zlatan Ibrahimovic', 'Wayne Rooney', 'David Beckham',
  'Luis Suarez', 'Gareth Bale', 'Eden Hazard', 'Sergio Ramos', 'Andres Iniesta', 'Xavi Hernandez',
  'LeBron James', 'Stephen Curry', 'Kevin Durant', 'Giannis Antetokounmpo', 'Nikola Jokic',
  'Luka Doncic', 'Victor Wembanyama', 'Joel Embiid', 'Jayson Tatum', 'Anthony Edwards',
  'Shai Gilgeous-Alexander', 'Ja Morant', 'Devin Booker', 'Kyrie Irving', 'James Harden',
  'Jimmy Butler', 'Anthony Davis', 'Kobe Bryant', 'Michael Jordan', 'Shaquille ONeal',
];

// Noms de famille / surnoms distinctifs de joueurs (un seul mot, >= 4 lettres, non génériques)
const DISTINCTIVE_PLAYER_SURNAMES: Array<{ token: string; label: string }> = [
  { token: 'mbappe', label: 'Kylian Mbappé' },
  { token: 'messi', label: 'Lionel Messi' },
  { token: 'ronaldo', label: 'Cristiano Ronaldo' },
  { token: 'neymar', label: 'Neymar' },
  { token: 'haaland', label: 'Erling Haaland' },
  { token: 'bellingham', label: 'Jude Bellingham' },
  { token: 'vinicius', label: 'Vinícius Júnior' },
  { token: 'vinijr', label: 'Vinícius Júnior' },
  { token: 'yamal', label: 'Lamine Yamal' },
  { token: 'dembele', label: 'Ousmane Dembélé' },
  { token: 'salah', label: 'Mohamed Salah' },
  { token: 'griezmann', label: 'Antoine Griezmann' },
  { token: 'debruyne', label: 'Kevin De Bruyne' },
  { token: 'lewandowski', label: 'Robert Lewandowski' },
  { token: 'benzema', label: 'Karim Benzema' },
  { token: 'modric', label: 'Luka Modrić' },
  { token: 'kroos', label: 'Toni Kroos' },
  { token: 'saka', label: 'Bukayo Saka' },
  { token: 'musiala', label: 'Jamal Musiala' },
  { token: 'wirtz', label: 'Florian Wirtz' },
  { token: 'odegaard', label: 'Martin Ødegaard' },
  { token: 'saliba', label: 'William Saliba' },
  { token: 'vandijk', label: 'Virgil van Dijk' },
  { token: 'courtois', label: 'Thibaut Courtois' },
  { token: 'donnarumma', label: 'Gianluigi Donnarumma' },
  { token: 'maignan', label: 'Mike Maignan' },
  { token: 'hakimi', label: 'Achraf Hakimi' },
  { token: 'kounde', label: 'Jules Koundé' },
  { token: 'camavinga', label: 'Eduardo Camavinga' },
  { token: 'tchouameni', label: 'Aurélien Tchouaméni' },
  { token: 'valverde', label: 'Federico Valverde' },
  { token: 'rodrygo', label: 'Rodrygo' },
  { token: 'osimhen', label: 'Victor Osimhen' },
  { token: 'lukaku', label: 'Romelu Lukaku' },
  { token: 'kvaratskhelia', label: 'Khvicha Kvaratskhelia' },
  { token: 'barcola', label: 'Bradley Barcola' },
  { token: 'endrick', label: 'Endrick' },
  { token: 'gyokeres', label: 'Viktor Gyökeres' },
  { token: 'guirassy', label: 'Serhou Guirassy' },
  { token: 'mahrez', label: 'Riyad Mahrez' },
  { token: 'aubameyang', label: 'Pierre-Emerick Aubameyang' },
  { token: 'mbemba', label: 'Chancel Mbemba' },
  { token: 'bakambu', label: 'Cédric Bakambu' },
  { token: 'mayele', label: 'Fiston Mayele' },
  { token: 'wissa', label: 'Yoane Wissa' },
  { token: 'raphinha', label: 'Raphinha' },
  { token: 'pedri', label: 'Pedri' },
  { token: 'gavi', label: 'Gavi' },
  { token: 'rodri', label: 'Rodri' },
  { token: 'vitinha', label: 'Vitinha' },
  { token: 'marquinhos', label: 'Marquinhos' },
  { token: 'kimmich', label: 'Joshua Kimmich' },
  { token: 'upamecano', label: 'Dayot Upamecano' },
  { token: 'zidane', label: 'Zinédine Zidane' },
  { token: 'ronaldinho', label: 'Ronaldinho' },
  { token: 'maradona', label: 'Diego Maradona' },
  { token: 'pele', label: 'Pelé' },
  { token: 'drogba', label: 'Didier Drogba' },
  { token: 'ibrahimovic', label: 'Zlatan Ibrahimović' },
  { token: 'beckham', label: 'David Beckham' },
  { token: 'iniesta', label: 'Andrés Iniesta' },
  { token: 'lebron', label: 'LeBron James' },
  { token: 'antetokounmpo', label: 'Giannis Antetokounmpo' },
  { token: 'wembanyama', label: 'Victor Wembanyama' },
  { token: 'jokic', label: 'Nikola Jokić' },
  { token: 'doncic', label: 'Luka Dončić' },
  { token: 'embiid', label: 'Joel Embiid' },
];

// Prénoms ou noms très courants à ne JAMAIS bloquer seuls (uniquement si nom complet d'un joueur)
export const COMMON_GENERIC_WORDS = new Set([
  'alex', 'jean', 'paul', 'pierre', 'marc', 'luc', 'lucas', 'louis', 'david', 'daniel',
  'gabriel', 'michael', 'michel', 'kevin', 'eric', 'thomas', 'robert', 'martin', 'bernard',
  'nicolas', 'julien', 'romain', 'olivier', 'franck', 'frank', 'samuel', 'benjamin',
  'jose', 'carlos', 'luis', 'pedro', 'juan', 'diego', 'pablo', 'sergio', 'jorge', 'antonio',
  'mohamed', 'mohammed', 'ahmed', 'ali', 'omar', 'ibrahim', 'mamadou', 'moussa', 'ousmane',
  'emmanuel', 'patrick', 'christophe', 'christian', 'stephane', 'laurent', 'hugo', 'leo',
  'theo', 'nathan', 'maxime', 'antoine', 'arthur', 'adam', 'noah', 'ethan', 'jules',
  'victor', 'felix', 'junior', 'prince', 'king', 'star', 'pro', 'foot', 'fc', 'as', 'us',
  'rc', 'sc', 'ac', 'real', 'city', 'united', 'club', 'sport', 'team', 'paris', 'milan',
  'roma', 'lyon', 'nice', 'lille', 'lens', 'nantes', 'rennes', 'brest', 'monaco', 'valence',
  'sevilla', 'porto', 'napoli', 'garcia', 'silva', 'santos', 'lopez', 'martinez', 'pereira',
  'ferreira', 'diallo', 'traore', 'kone', 'camara', 'toure', 'keita', 'cisse', 'ndiaye',
  'sarr', 'diouf', 'ba', 'sy', 'john', 'james', 'chris', 'ryan', 'mark', 'steve', 'stephen',
  'anthony', 'jordan', 'kyrie', 'cole', 'declan', 'harry', 'jack', 'phil', 'mason', 'reece',
  'luka', 'bruno', 'ruben', 'joao', 'diogo', 'mario', 'marco', 'andrea', 'matteo', 'lorenzo',
  'alessandro', 'federico', 'nico', 'dani', 'pau', 'eduardo', 'rafael', 'cristiano', 'lionel',
  'kylian', 'erling', 'jude', 'bukayo', 'florian', 'jamal', 'william', 'virgil', 'karim',
]);

function containsWholeWords(haystackTokens: string[], needleTokens: string[]): boolean {
  if (needleTokens.length === 0 || haystackTokens.length < needleTokens.length) return false;
  for (let i = 0; i <= haystackTokens.length - needleTokens.length; i++) {
    let allMatch = true;
    for (let j = 0; j < needleTokens.length; j++) {
      if (haystackTokens[i + j] !== needleTokens[j]) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) return true;
  }
  return false;
}

function matchesEntityName(inputRaw: string, targetRaw: string): boolean {
  const inputNorm = normalizeSportsName(inputRaw);
  const targetNorm = normalizeSportsName(targetRaw);
  if (!inputNorm || !targetNorm) return false;

  const inputCompact = inputNorm.replace(/\s+/g, '');
  const targetCompact = targetNorm.replace(/\s+/g, '');

  if (inputNorm === targetNorm || inputCompact === targetCompact) {
    return true;
  }

  const inputTokens = tokenize(inputNorm);
  const targetTokens = tokenize(targetNorm);

  // Short club codes (PSG, OM, OL, etc.) only match as exact token or whole standalone word
  if (SHORT_CLUB_TOKENS.has(targetCompact)) {
    return inputTokens.includes(targetCompact);
  }

  // Multi-word entity (ex: "Real Madrid", "Kylian Mbappe", "TP Mazembe")
  if (targetTokens.length >= 2) {
    // Check if the full multi-word name appears inside the entered name
    if (containsWholeWords(inputTokens, targetTokens)) {
      return true;
    }
    // Check reversed order (ex: "Mbappe Kylian")
    if (
      inputTokens.length >= 2 &&
      targetTokens.every((t) => inputTokens.includes(t))
    ) {
      return true;
    }
    // Common short-form club names like "FC Barcelone" -> "Barcelone", "AS Monaco" -> "Monaco"
    // Only if non-generic significant token >= 5 chars matches exact single-word input
    const nonGenericTokens = targetTokens.filter(
      (t) => t.length >= 5 && !COMMON_GENERIC_WORDS.has(t) && !['saint', 'united', 'athletic', 'olympique', 'stade', 'borussia', 'sporting', 'inter'].includes(t)
    );
    if (inputTokens.length === 1 && nonGenericTokens.includes(inputTokens[0])) {
      return true;
    }
  } else if (targetTokens.length === 1) {
    const token = targetTokens[0];
    if (token.length >= 4 && !COMMON_GENERIC_WORDS.has(token)) {
      if (inputTokens.includes(token)) {
        return true;
      }
    }
  }

  return false;
}

export function buildBlockedErrorMessage(
  reason: RestrictedNameReason,
  matchedLabel?: string
): string {
  if (reason === 'reserved') {
    return RESTRICTED_NAME_ERROR;
  }
  if (reason === 'club') {
    return matchedLabel
      ? `Nom refusé : « ${matchedLabel} » est un nom de club ou d'équipe. Veuillez utiliser votre propre nom ou pseudo.`
      : `Nom refusé : il est interdit d'utiliser le nom d'un club ou d'une équipe pour créer un compte.`;
  }
  return matchedLabel
    ? `Nom refusé : « ${matchedLabel} » est un nom de joueur professionnel. Veuillez utiliser votre propre nom ou pseudo.`
    : `Nom refusé : il est interdit d'utiliser le nom d'un joueur pour créer un compte.`;
}

export function checkRestrictedAccountName(
  name: string,
  options?: {
    checkSportsNames?: boolean;
    extraKnownClubs?: string[];
    extraKnownPlayers?: string[];
  }
): NameRestrictionResult {
  const trimmed = name.trim();
  if (!trimmed) return { blocked: false };

  const compact = compactNormalized(trimmed);
  if (compact === 'franckmby' || compact.includes('franckmby')) {
    return {
      blocked: true,
      reason: 'reserved',
      matchedLabel: 'Franck Mby',
      message: RESTRICTED_NAME_ERROR,
    };
  }

  if (options?.checkSportsNames === false) {
    return { blocked: false };
  }

  // 1. Check clubs dynamically from current app matches/ratings + static clubs
  const allClubs = Array.from(
    new Set([...(options?.extraKnownClubs || []), ...KNOWN_CLUB_LABELS])
  );
  for (const club of allClubs) {
    if (!club || club.trim().length < 2) continue;
    if (matchesEntityName(trimmed, club)) {
      return {
        blocked: true,
        reason: 'club',
        matchedLabel: club,
        message: buildBlockedErrorMessage('club', club),
      };
    }
  }

  // 2. Check players dynamically from current app scorers/ratings + static players
  const allPlayers = Array.from(
    new Set([...(options?.extraKnownPlayers || []), ...KNOWN_PLAYER_FULL_NAMES])
  );
  for (const player of allPlayers) {
    if (!player || player.trim().length < 3) continue;
    if (matchesEntityName(trimmed, player)) {
      return {
        blocked: true,
        reason: 'player',
        matchedLabel: player,
        message: buildBlockedErrorMessage('player', player),
      };
    }
  }

  // 3. Check distinctive single-word player surnames / mononyms
  const inputTokens = tokenize(trimmed);
  for (const entry of DISTINCTIVE_PLAYER_SURNAMES) {
    if (compact === entry.token || inputTokens.includes(entry.token)) {
      return {
        blocked: true,
        reason: 'player',
        matchedLabel: entry.label,
        message: buildBlockedErrorMessage('player', entry.label),
      };
    }
  }

  return { blocked: false };
}

export function isRestrictedAccountName(
  name: string,
  options?: {
    checkSportsNames?: boolean;
    extraKnownClubs?: string[];
    extraKnownPlayers?: string[];
  }
): boolean {
  return checkRestrictedAccountName(name, options).blocked;
}

export async function verifyAccountNameWithServer(
  name: string,
  options?: {
    extraKnownClubs?: string[];
    extraKnownPlayers?: string[];
  }
): Promise<NameRestrictionResult> {
  const localRes = checkRestrictedAccountName(name, {
    checkSportsNames: true,
    extraKnownClubs: options?.extraKnownClubs,
    extraKnownPlayers: options?.extraKnownPlayers,
  });
  if (localRes.blocked) {
    return localRes;
  }

  const normalized = normalizeSportsName(name);
  const tokens = tokenize(name);
  // Skip remote lookup if single very short/common generic first name
  if (
    normalized.length < 3 ||
    (tokens.length === 1 && (tokens[0].length < 4 || COMMON_GENERIC_WORDS.has(tokens[0])))
  ) {
    return { blocked: false };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    const res = await fetch('/api/auth/check-name', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim() }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return { blocked: false };
    const data = (await res.json()) as {
      ok?: boolean;
      blocked?: boolean;
      reason?: RestrictedNameReason;
      matchedLabel?: string;
      message?: string;
    };
    if (data.blocked) {
      const reason = data.reason || 'player';
      return {
        blocked: true,
        reason,
        matchedLabel: data.matchedLabel,
        message: data.message || buildBlockedErrorMessage(reason, data.matchedLabel),
      };
    }
    return { blocked: false };
  } catch {
    return { blocked: false };
  }
}
