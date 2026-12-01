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

export interface Match {
  id: string;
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
  isVip: boolean;
  isLive?: boolean; // Mention "En direct"
  isPreMatch?: boolean; // Pronostic posté avant le début du match
  sport: SportType;
  status: 'pending' | 'won' | 'lost';
  resolvedDate?: string; // Date où l'admin a déclaré gagné/perdu (DD/MM/YYYY)
  resolvedTime?: string; // Heure où l'admin a déclaré gagné/perdu (HH:mm)
  isCarousel?: boolean;
}

export interface Coupon {
  id: string;
  title: string;
  matches: Match[];
  totalOdds: string;
  totalPoints?: number;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
  matchId?: string;
}

export interface UserProfile {
  name: string;
  whatsapp: string;
  country?: string;
  countryCode?: string;
  avatar: string;
  isDemo?: boolean;
  isVip: boolean;
  vipStatus?: 'none' | 'pending' | 'approved' | 'rejected';
  vipExpiry?: string;
  plan?: 'Jour' | 'Semaine' | 'Mois' | null;
  promoCode?: string;
}

export interface VipPaymentRequest {
  id: string;
  userName: string;
  userWhatsapp: string;
  paymentPhone: string;
  provider: 'Orange Money' | 'Airtel Money';
  plan: 'Jour' | 'Semaine' | 'Mois';
  amount: string;
  screenshots: string[]; // Base64 Data URLs stockées dans IndexedDB
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: string;
  reviewedAt?: string;
}

export interface RegisteredUserRecord {
  id: string;
  name: string;
  whatsapp: string;
  country?: string;
  countryCode?: string;
  authType: 'signup' | 'login' | 'demo';
  isVip: boolean;
  plan?: 'Jour' | 'Semaine' | 'Mois' | null;
  firstSeenAt: string;
  lastLoginAt: string;
  loginCount: number;
}
