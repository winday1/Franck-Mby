export const ALL_SPORTS = [
  'Football',
  'Basketball',
  'Tennis',
  'Rugby',
  'Football Américain',
  'Handball',
  'Volleyball',
  'Hockey sur glace',
  'Baseball',
  'Boxe',
  'MMA',
  'Formule 1',
  'MotoGP',
  'Cyclisme',
  'Athlétisme',
  'Cricket',
  'Golf',
  'Badminton',
  'Tennis de table',
  'Natation',
  'Futsal',
  'Esport',
  'Snooker',
  'Fléchettes',
  'Water-polo',
] as const;

export type SportType = (typeof ALL_SPORTS)[number];

export const SPORT_EMOJIS: Record<SportType, string> = {
  Football: '⚽',
  Basketball: '🏀',
  Tennis: '🎾',
  Rugby: '🏉',
  'Football Américain': '🏈',
  Handball: '🤾',
  Volleyball: '🏐',
  'Hockey sur glace': '🏒',
  Baseball: '⚾',
  Boxe: '🥊',
  MMA: '🥋',
  'Formule 1': '🏎️',
  MotoGP: '🏍️',
  Cyclisme: '🚴',
  Athlétisme: '🏃',
  Cricket: '🏏',
  Golf: '⛳',
  Badminton: '🏸',
  'Tennis de table': '🏓',
  Natation: '🏊',
  Futsal: '⚽',
  Esport: '🎮',
  Snooker: '🎱',
  Fléchettes: '🎯',
  'Water-polo': '🤽',
};

export function getSportEmoji(sport: string): string {
  return SPORT_EMOJIS[sport as SportType] ?? '🏆';
}

export function formatSportWithEmoji(sport: string): string {
  return `${getSportEmoji(sport)} ${sport}`;
}

export function generateReferenceNumber(): string {
  const firstDigit = Math.floor(1 + Math.random() * 9);
  let rest = '';
  for (let i = 0; i < 10; i++) {
    rest += Math.floor(Math.random() * 10).toString();
  }
  return `${firstDigit}${rest}`;
}

function derive11DigitFromId(rawId: string): string {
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
  return raw11.startsWith('0') ? `2${raw11.slice(1)}` : raw11;
}

export function getMatchBetNumber(match: Pick<Match, 'id' | 'betNumber'>): string {
  if (match.betNumber && /^\d{11}$/.test(match.betNumber)) {
    return match.betNumber;
  }
  return derive11DigitFromId(match.id);
}

export function getCouponNumber(coupon: Pick<Coupon, 'id' | 'couponNumber'>): string {
  if (coupon.couponNumber && /^\d{11}$/.test(coupon.couponNumber)) {
    return coupon.couponNumber;
  }
  return derive11DigitFromId(coupon.id);
}

export function isExactScoreMatch(match: Match): boolean {
  if (match.isExactScore === true) return true;
  if (match.isExactScore === false) return false;
  return !match.prediction && !!match.isPreMatch && !!match.score && match.score !== 'À venir';
}

export interface Match {
  id: string;
  betNumber?: string; // Numéro unique du pari simple (ex: 33553215444)
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  league: string;
  team1: string;
  team2: string;
  score: string; // e.g. "2-1" or "À venir"
  prediction?: string; // e.g. "Victoire Real", "1X", "+2.5 Buts"
  odds: string; // e.g. "2.30"
  points?: number; // Points attribués à ce match
  confidence: number; // e.g. 90
  isVip?: boolean;
  isLive?: boolean; // Mention "En direct"
  isPreMatch?: boolean; // Pronostic posté avant le début du match
  isExactScore?: boolean; // Score exact uniquement
  sport: SportType;
  status: 'pending' | 'won' | 'lost';
  resolvedDate?: string; // Date où l'admin a déclaré gagné/perdu (DD/MM/YYYY)
  resolvedTime?: string; // Heure où l'admin a déclaré gagné/perdu (HH:mm)
  isCarousel?: boolean;
  isAuto?: boolean; // Publié et analysé automatiquement depuis les calendriers sportifs WeScore
  analysisNote?: string; // Résumé d'analyse statistique d'avant-match
  adminEdited?: boolean; // Verrouille les modifications manuelles de l'admin contre l'écrasement auto
}

export interface Coupon {
  id: string;
  couponNumber?: string; // Numéro unique du coupon combiné (ex: 23444366787)
  title: string;
  bookingCode?: string; // Code de pari directement copiable (ex: XK84P)
  bookmaker?: string; // Catégorie ou libellé de code (ex: Code WeScore, Combiné Sûr)
  description?: string; // Notes / détails du coupon code
  date?: string; // YYYY-MM-DD
  matches: Match[];
  totalOdds: string;
  totalPoints?: number;
  createdAt: string;
  isAuto?: boolean;
}

export interface UserPenalty {
  challengeId: string;
  winnerId: string;
  winnerName: string;
  loserId: string;
  winningTeam: string;
  penaltyType: 'jersey' | 'pseudo';
  startedAtMs: number;
  expiresAtMs: number;
}

export interface LockedPrediction {
  id: string;
  matchId: string;
  matchLabel: string;
  team1: string;
  team2: string;
  league: string;
  sport: SportType;
  matchDate: string;
  matchTime: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  rawText: string;
  predictedHomeScore: number;
  predictedAwayScore: number;
  lockedAtStr: string;
  lockedAtMs: number;
  status: 'locked' | 'won' | 'lost';
  finalScore?: string;
  pointsAwarded?: number;
  resolvedAtMs?: number;
}

export interface FaceOffChallenge {
  id: string;
  matchId: string;
  matchLabel: string;
  team1: string;
  team2: string;
  league: string;
  sport: SportType;
  matchDate: string;
  matchTime: string;
  challengerId: string;
  challengerName: string;
  challengerAvatar?: string;
  challengerHomeScore: number;
  challengerAwayScore: number;
  opponentId: string;
  opponentName: string;
  opponentAvatar?: string;
  opponentHomeScore?: number;
  opponentAwayScore?: number;
  penaltyType: 'jersey' | 'pseudo';
  tauntText?: string;
  status: 'pending' | 'accepted' | 'declined' | 'won_challenger' | 'won_opponent' | 'draw';
  winnerId?: string;
  winnerName?: string;
  loserId?: string;
  loserName?: string;
  winningTeam?: string;
  finalScore?: string;
  penaltyExpiresAtMs?: number;
  createdAt: string;
  createdAtMs: number;
  acceptedAtMs?: number;
  resolvedAtMs?: number;
}

export type TribuneReactionType = 'goal' | 'referee' | 'player';

export interface TribuneReaction {
  id: string;
  matchId: string;
  matchLabel: string;
  userId: string;
  userName: string;
  type: TribuneReactionType;
  createdAtMs: number;
}

export interface MatchComment {
  id: string;
  matchId: string;
  authorId?: string;
  authorName: string;
  authorCountry?: string;
  text: string;
  lockedPredictionId?: string;
  challengeId?: string;
  createdAt: string;
  createdAtMs: number;
}

export type NotificationCategory = 'goals' | 'ratings' | 'chat' | 'prematch' | 'general';

export interface NotificationPreferences {
  goals: boolean;
  ratings: boolean;
  chat: boolean;
  prematch: boolean;
  general: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  goals: true,
  ratings: true,
  chat: true,
  prematch: true,
  general: false,
};

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
  category?: NotificationCategory;
  avatarUrl?: string;
  actionLabel?: string;
  targetTab?: 'accueil' | 'scores' | 'chat' | 'profil';
  matchId?: string;
  playerName?: string;
  clubName?: string;
  senderId?: string;
  createdAtMs?: number;
}

export type PlayerVotePhase = 'pre' | 'live60' | 'verdict';

export interface PlayerRatingVote {
  id: string; // deterministic for verdict/live/pre per user/match/player
  matchId: string;
  matchLabel: string;
  matchDate: string;
  playerKey: string; // normalized player name
  playerName: string;
  clubName: string;
  position?: string;
  jersey?: string;
  photoUrl?: string;
  phase: PlayerVotePhase;
  userId: string;
  userName: string;
  userAvatar?: string;
  overallScore: number; // 1-10
  techniqueScore?: number; // 1-10
  mentalScore?: number; // 1-10
  impactScore?: number; // 1-10
  liveStars?: number; // 1-5 stars in 60th min prompt
  comment?: string;
  createdAt: string;
  createdAtMs: number;
}

export interface VerifiedPlayerReply {
  id: string; // deterministic: preply_${matchId}_${playerKey} (1 reply per match!)
  matchId: string;
  playerKey: string;
  playerName: string;
  playerUserId: string;
  targetVoteId: string;
  targetFanName: string;
  replyText: string;
  createdAt: string;
  createdAtMs: number;
}

export interface ClubRatingVote {
  id: string; // deterministic per user/matchWindow/club
  clubKey: string;
  clubName: string;
  matchId?: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  ambianceScore: number; // 1-10
  attackScore: number; // 1-10
  defenseScore: number; // 1-10
  coachScore: number; // 1-10
  overallScore: number; // average 1-10
  comment?: string;
  createdAt: string;
  createdAtMs: number;
}

export interface ClubSubscription {
  id: string; // csub_${clubKey}_${userKey}
  clubKey: string;
  clubName: string;
  userId: string;
  userName: string;
  createdAtMs: number;
}

export interface ClubProfileInfo {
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

export interface PlayerBioInfo {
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

export interface UserProfile {
  name: string;
  whatsapp: string;
  country?: string;
  countryCode?: string;
  avatar: string;
  isDemo?: boolean;
  promoCode?: string;
  points?: number;
  isCertifiedSeer?: boolean;
  certifiedSeerCount?: number;
  activePenalty?: UserPenalty | null;
  isVerifiedPlayer?: boolean;
  verifiedPlayerName?: string;
  verifiedPlayerClub?: string;
  favoriteClub?: string;
  favoritePlayers?: string[];
  notificationPrefs?: NotificationPreferences;
  hasAnsweredPushPrompt?: boolean;
  lastSeenAt?: number;
}

export interface RegisteredUserRecord {
  id: string;
  name: string;
  whatsapp: string;
  country?: string;
  countryCode?: string;
  avatar?: string;
  points?: number;
  isCertifiedSeer?: boolean;
  certifiedSeerCount?: number;
  activePenalty?: UserPenalty | null;
  isVerifiedPlayer?: boolean;
  verifiedPlayerName?: string;
  verifiedPlayerClub?: string;
  favoriteClub?: string;
  favoritePlayers?: string[];
  notificationPrefs?: NotificationPreferences;
  hasAnsweredPushPrompt?: boolean;
  lastSeenAt?: number;
  authType: 'signup' | 'login' | 'demo';
  firstSeenAt: string;
  lastLoginAt: string;
  loginCount: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  recipientId?: string; // if direct message, or empty for match/public chat
  matchId?: string; // if match chat room
  lockedPredictionId?: string;
  challengeId?: string;
  text: string;
  createdAt: string;
  createdAtMs: number;
}

export interface LineupPlayer {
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

export interface TeamLineupData {
  teamName: string;
  formation: string;
  isOfficialMatchLineup: boolean;
  starters: LineupPlayer[];
  substitutes: LineupPlayer[];
}

export interface MatchEventItem {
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

export interface MatchStatRow {
  key: string;
  label: string;
  homeValue: string;
  awayValue: string;
}

export interface LiveMatchEventsSummary {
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

export interface MatchLineupsResponse {
  ok: boolean;
  sport: string;
  sourceLabel: string;
  matchClock?: string;
  score?: string;
  home: TeamLineupData;
  away: TeamLineupData;
  events?: MatchEventItem[];
  stats?: MatchStatRow[];
  hasVar?: boolean;
  varSummary?: string;
  error?: string;
}
