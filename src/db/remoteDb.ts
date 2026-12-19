import { supabase } from './supabase';
import {
  AppNotification,
  ChatMessage,
  ClubRatingVote,
  ClubSubscription,
  Coupon,
  FaceOffChallenge,
  LockedPrediction,
  Match,
  MatchComment,
  PlayerRatingVote,
  RegisteredUserRecord,
  TribuneReaction,
  UserProfile,
  VerifiedPlayerReply,
} from '../types';

export type StoreKind =
  | 'matches'
  | 'coupons'
  | 'notifications'
  | 'users'
  | 'settings'
  | 'comments'
  | 'chats'
  | 'locked_predictions'
  | 'challenges'
  | 'tribune_reactions'
  | 'player_ratings'
  | 'player_replies'
  | 'club_ratings'
  | 'club_subscriptions';
export type SupabaseSyncStatus =
  | 'checking'
  | 'connected'
  | 'sqlite_fallback'
  | 'missing_table'
  | 'error';

export interface RemoteDbSnapshot {
  matches: Match[];
  coupons: Coupon[];
  notifications: AppNotification[];
  users: RegisteredUserRecord[];
  comments: MatchComment[];
  chats: ChatMessage[];
  lockedPredictions: LockedPrediction[];
  challenges: FaceOffChallenge[];
  tribuneReactions: TribuneReaction[];
  playerRatings: PlayerRatingVote[];
  playerReplies: VerifiedPlayerReply[];
  clubRatings: ClubRatingVote[];
  clubSubscriptions: ClubSubscription[];
  deletedAutoIds: string[];
}

export interface RemoteMutationResult {
  ok: boolean;
  error?: string;
}

export interface FetchAllResult {
  ok: boolean;
  changed?: boolean;
  error?: string;
  supabaseStatus: SupabaseSyncStatus;
  snapshot: RemoteDbSnapshot;
}

export const SUPABASE_SETUP_SQL = `create table if not exists public.winday_data (
  id text primary key,
  kind text not null,
  payload jsonb not null,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);
alter table public.winday_data enable row level security;
drop policy if exists "Public full access" on public.winday_data;
create policy "Public full access" on public.winday_data
  for all to anon, authenticated
  using (true) with check (true);
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'winday_data'
  ) then
    alter publication supabase_realtime add table public.winday_data;
  end if;
end $$;`;

interface WindayDataRow {
  id: string;
  kind: StoreKind;
  payload: Record<string, unknown>;
  created_at: number;
}

const EMPTY_SNAPSHOT: RemoteDbSnapshot = {
  matches: [],
  coupons: [],
  notifications: [],
  users: [],
  comments: [],
  chats: [],
  lockedPredictions: [],
  challenges: [],
  tribuneReactions: [],
  playerRatings: [],
  playerReplies: [],
  clubRatings: [],
  clubSubscriptions: [],
  deletedAutoIds: [],
};

let currentSupabaseStatus: SupabaseSyncStatus = 'checking';
const statusListeners = new Set<(status: SupabaseSyncStatus) => void>();
let lastSnapshotFingerprint = '';
let lastSnapshotCache: RemoteDbSnapshot | null = null;

function setSupabaseStatus(next: SupabaseSyncStatus): void {
  if (currentSupabaseStatus !== next) {
    currentSupabaseStatus = next;
    statusListeners.forEach((cb) => cb(next));
  }
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code || '';
  const msg = (error.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function formatSupabaseError(error: { code?: string; message?: string } | null): string {
  if (!error) return 'Erreur inconnue Supabase';
  if (isMissingTableError(error)) {
    return "La table 'winday_data' est introuvable dans Supabase.";
  }
  return error.message || error.code || 'Erreur de connexion à Supabase';
}

function extractCreatedAt(id: string): number {
  const match = id.match(/(\d{13})/);
  if (match) {
    const parsed = Number(match[1]);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return Date.now();
}

function sortSnapshotItems<T extends { id: string }>(
  items: Array<{ item: T; createdAt: number }>
): T[] {
  return items
    .sort((a, b) => {
      const diff = (b.createdAt || 0) - (a.createdAt || 0);
      if (diff !== 0) return diff;
      return b.item.id.localeCompare(a.item.id);
    })
    .map((x) => x.item);
}

async function sqliteFetchAll(): Promise<{ ok: boolean; rows: WindayDataRow[]; error?: string }> {
  try {
    const res = await fetch('/api/db/all', { method: 'GET' });
    if (!res.ok) {
      return { ok: false, rows: [], error: `SQLite HTTP ${res.status}` };
    }
    const data = (await res.json()) as { ok?: boolean; rows?: WindayDataRow[]; error?: string };
    if (!data?.ok || !Array.isArray(data.rows)) {
      return { ok: false, rows: [], error: data?.error || 'Réponse SQLite invalide' };
    }
    return { ok: true, rows: data.rows };
  } catch (err) {
    return {
      ok: false,
      rows: [],
      error: err instanceof Error ? err.message : 'SQLite inaccessible',
    };
  }
}

async function sqliteUpsertBatch(rows: WindayDataRow[]): Promise<RemoteMutationResult> {
  try {
    const res = await fetch('/api/db/upsert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows }),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || `SQLite HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'SQLite inaccessible',
    };
  }
}

async function sqliteDeleteById(id: string): Promise<RemoteMutationResult> {
  try {
    const res = await fetch('/api/db/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || `SQLite HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'SQLite inaccessible',
    };
  }
}

async function sqliteClearKind(kind: StoreKind): Promise<RemoteMutationResult> {
  try {
    const res = await fetch('/api/db/clear-kind', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind }),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || `SQLite HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'SQLite inaccessible',
    };
  }
}

function buildSnapshotFromRows(rows: WindayDataRow[]): {
  fingerprint: string;
  snapshot: RemoteDbSnapshot;
} {
  const fingerprint = rows
    .map((r) => `${r.id}:${r.created_at}:${JSON.stringify(r.payload || {}).length}`)
    .join('|');

  const buckets: {
    matches: Array<{ item: Match; createdAt: number }>;
    coupons: Array<{ item: Coupon; createdAt: number }>;
    notifications: Array<{ item: AppNotification; createdAt: number }>;
    users: Array<{ item: RegisteredUserRecord; createdAt: number }>;
    comments: Array<{ item: MatchComment; createdAt: number }>;
    chats: Array<{ item: ChatMessage; createdAt: number }>;
    lockedPredictions: Array<{ item: LockedPrediction; createdAt: number }>;
    challenges: Array<{ item: FaceOffChallenge; createdAt: number }>;
    tribuneReactions: Array<{ item: TribuneReaction; createdAt: number }>;
    playerRatings: Array<{ item: PlayerRatingVote; createdAt: number }>;
    playerReplies: Array<{ item: VerifiedPlayerReply; createdAt: number }>;
    clubRatings: Array<{ item: ClubRatingVote; createdAt: number }>;
    clubSubscriptions: Array<{ item: ClubSubscription; createdAt: number }>;
  } = {
    matches: [],
    coupons: [],
    notifications: [],
    users: [],
    comments: [],
    chats: [],
    lockedPredictions: [],
    challenges: [],
    tribuneReactions: [],
    playerRatings: [],
    playerReplies: [],
    clubRatings: [],
    clubSubscriptions: [],
  };
  let deletedAutoIds: string[] = [];

  for (const row of rows) {
    if (!row.payload || typeof row.payload !== 'object') continue;
    const createdAt = Number(row.created_at) || extractCreatedAt(row.id);
    switch (row.kind) {
      case 'matches':
        buckets.matches.push({ item: row.payload as unknown as Match, createdAt });
        break;
      case 'coupons':
        buckets.coupons.push({ item: row.payload as unknown as Coupon, createdAt });
        break;
      case 'notifications':
        buckets.notifications.push({ item: row.payload as unknown as AppNotification, createdAt });
        break;
      case 'users':
        buckets.users.push({ item: row.payload as unknown as RegisteredUserRecord, createdAt });
        break;
      case 'comments':
        buckets.comments.push({ item: row.payload as unknown as MatchComment, createdAt });
        break;
      case 'chats':
        buckets.chats.push({ item: row.payload as unknown as ChatMessage, createdAt });
        break;
      case 'locked_predictions':
        buckets.lockedPredictions.push({
          item: row.payload as unknown as LockedPrediction,
          createdAt,
        });
        break;
      case 'challenges':
        buckets.challenges.push({ item: row.payload as unknown as FaceOffChallenge, createdAt });
        break;
      case 'tribune_reactions':
        buckets.tribuneReactions.push({
          item: row.payload as unknown as TribuneReaction,
          createdAt,
        });
        break;
      case 'player_ratings':
        buckets.playerRatings.push({ item: row.payload as unknown as PlayerRatingVote, createdAt });
        break;
      case 'player_replies':
        buckets.playerReplies.push({
          item: row.payload as unknown as VerifiedPlayerReply,
          createdAt,
        });
        break;
      case 'club_ratings':
        buckets.clubRatings.push({ item: row.payload as unknown as ClubRatingVote, createdAt });
        break;
      case 'club_subscriptions':
        buckets.clubSubscriptions.push({
          item: row.payload as unknown as ClubSubscription,
          createdAt,
        });
        break;
      case 'settings':
        if (row.id === 'auto_deleted_ids' && Array.isArray((row.payload as { ids?: unknown }).ids)) {
          deletedAutoIds = ((row.payload as { ids: unknown[] }).ids).filter(
            (v): v is string => typeof v === 'string'
          );
        }
        break;
    }
  }

  return {
    fingerprint,
    snapshot: {
      matches: sortSnapshotItems(buckets.matches),
      coupons: sortSnapshotItems(buckets.coupons),
      notifications: sortSnapshotItems(buckets.notifications),
      users: sortSnapshotItems(buckets.users),
      comments: sortSnapshotItems(buckets.comments),
      chats: sortSnapshotItems(buckets.chats),
      lockedPredictions: sortSnapshotItems(buckets.lockedPredictions),
      challenges: sortSnapshotItems(buckets.challenges),
      tribuneReactions: sortSnapshotItems(buckets.tribuneReactions),
      playerRatings: sortSnapshotItems(buckets.playerRatings),
      playerReplies: sortSnapshotItems(buckets.playerReplies),
      clubRatings: sortSnapshotItems(buckets.clubRatings),
      clubSubscriptions: sortSnapshotItems(buckets.clubSubscriptions),
      deletedAutoIds,
    },
  };
}

async function upsertBatchWithFallback(rows: WindayDataRow[], label: string): Promise<RemoteMutationResult> {
  if (rows.length === 0) return { ok: true };
  try {
    const { error } = await supabase.from('winday_data').upsert(rows, { onConflict: 'id' });
    if (!error) {
      setSupabaseStatus('connected');
      return { ok: true };
    }
    const missing = isMissingTableError(error);
    console.warn(`Supabase upsert unavailable (${label}), switching to SQLite fallback:`, error.message);
    const fb = await sqliteUpsertBatch(rows);
    if (fb.ok) {
      setSupabaseStatus('sqlite_fallback');
      return { ok: true };
    }
    setSupabaseStatus(missing ? 'missing_table' : 'error');
    return { ok: false, error: formatSupabaseError(error) };
  } catch (err) {
    console.warn(`Supabase network error (${label}), switching to SQLite fallback:`, err);
    const fb = await sqliteUpsertBatch(rows);
    if (fb.ok) {
      setSupabaseStatus('sqlite_fallback');
      return { ok: true };
    }
    setSupabaseStatus('error');
    return { ok: false, error: err instanceof Error ? err.message : 'Erreur réseau' };
  }
}

async function upsertRow(
  kind: StoreKind,
  id: string,
  payload: unknown
): Promise<RemoteMutationResult> {
  const row: WindayDataRow = {
    id,
    kind,
    payload: payload as Record<string, unknown>,
    created_at: extractCreatedAt(id),
  };
  return upsertBatchWithFallback([row], kind);
}

async function deleteRow(kind: StoreKind, id: string): Promise<RemoteMutationResult> {
  try {
    const { error } = await supabase.from('winday_data').delete().eq('id', id);
    if (!error) {
      setSupabaseStatus('connected');
      return { ok: true };
    }
    const missing = isMissingTableError(error);
    console.warn(`Supabase delete unavailable (${kind}), switching to SQLite fallback:`, error.message);
    const fb = await sqliteDeleteById(id);
    if (fb.ok) {
      setSupabaseStatus('sqlite_fallback');
      return { ok: true };
    }
    setSupabaseStatus(missing ? 'missing_table' : 'error');
    return { ok: false, error: formatSupabaseError(error) };
  } catch (err) {
    console.warn(`Supabase delete network error (${kind}), switching to SQLite fallback:`, err);
    const fb = await sqliteDeleteById(id);
    if (fb.ok) {
      setSupabaseStatus('sqlite_fallback');
      return { ok: true };
    }
    setSupabaseStatus('error');
    return { ok: false, error: err instanceof Error ? err.message : 'Erreur réseau' };
  }
}

export const remoteDb = {
  clearLegacyLocalDb(): void {
    try {
      if (typeof indexedDB !== 'undefined') {
        indexedDB.deleteDatabase('WinDayLocalDB');
      }
    } catch {
      // ignore if IndexedDB is unavailable
    }
  },

  getSupabaseStatus(): SupabaseSyncStatus {
    return currentSupabaseStatus;
  },

  onStatusChange(listener: (status: SupabaseSyncStatus) => void): () => void {
    statusListeners.add(listener);
    listener(currentSupabaseStatus);
    return () => {
      statusListeners.delete(listener);
    };
  },

  subscribeRealtime(onRemoteChange: () => void): () => void {
    const channel = supabase
      .channel('winday-realtime-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'winday_data' },
        () => {
          onRemoteChange();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  },

  async fetchAll(): Promise<FetchAllResult> {
    let supabaseError: { code?: string; message?: string } | null = null;
    try {
      const { data, error } = await supabase
        .from('winday_data')
        .select('id, kind, payload, created_at')
        .neq('kind', 'push_subscriptions')
        .order('created_at', { ascending: false });

      if (!error) {
        setSupabaseStatus('connected');
        const rows = (Array.isArray(data) ? data : []) as WindayDataRow[];
        const { fingerprint, snapshot } = buildSnapshotFromRows(rows);
        if (fingerprint === lastSnapshotFingerprint && lastSnapshotCache) {
          return {
            ok: true,
            changed: false,
            supabaseStatus: 'connected',
            snapshot: lastSnapshotCache,
          };
        }
        lastSnapshotFingerprint = fingerprint;
        lastSnapshotCache = snapshot;
        return {
          ok: true,
          changed: true,
          supabaseStatus: 'connected',
          snapshot,
        };
      }
      supabaseError = error;
    } catch (err) {
      supabaseError = {
        message: err instanceof Error ? err.message : 'Erreur réseau Supabase',
      };
    }

    // Automatic fallback to persistent SQLite database
    const missing = isMissingTableError(supabaseError);
    console.warn('Supabase fetchAll failed, falling back to SQLite:', supabaseError?.message);
    const fb = await sqliteFetchAll();
    if (fb.ok) {
      setSupabaseStatus('sqlite_fallback');
      const { fingerprint, snapshot } = buildSnapshotFromRows(fb.rows);
      const taggedFingerprint = `sqlite:${fingerprint}`;
      if (taggedFingerprint === lastSnapshotFingerprint && lastSnapshotCache) {
        return {
          ok: true,
          changed: false,
          supabaseStatus: 'sqlite_fallback',
          snapshot: lastSnapshotCache,
        };
      }
      lastSnapshotFingerprint = taggedFingerprint;
      lastSnapshotCache = snapshot;
      return {
        ok: true,
        changed: true,
        supabaseStatus: 'sqlite_fallback',
        snapshot,
      };
    }

    const nextStatus: SupabaseSyncStatus = missing ? 'missing_table' : 'error';
    setSupabaseStatus(nextStatus);
    return {
      ok: false,
      error: formatSupabaseError(supabaseError),
      supabaseStatus: nextStatus,
      snapshot: EMPTY_SNAPSHOT,
    };
  },

  async saveMatch(match: Match): Promise<RemoteMutationResult> {
    return upsertRow('matches', match.id, match);
  },

  async saveMatchesBatch(matches: Match[]): Promise<RemoteMutationResult> {
    if (matches.length === 0) return { ok: true };
    const rows = matches.map((m) => ({
      id: m.id,
      kind: 'matches' as StoreKind,
      payload: m as unknown as Record<string, unknown>,
      created_at: extractCreatedAt(m.id),
    }));
    return upsertBatchWithFallback(rows, 'matches_batch');
  },

  async saveDeletedAutoIds(ids: string[]): Promise<RemoteMutationResult> {
    const unique = Array.from(new Set(ids)).slice(-300);
    return upsertRow('settings', 'auto_deleted_ids', { ids: unique });
  },

  async deleteMatch(matchId: string): Promise<RemoteMutationResult> {
    return deleteRow('matches', matchId);
  },

  async saveCoupon(coupon: Coupon): Promise<RemoteMutationResult> {
    return upsertRow('coupons', coupon.id, coupon);
  },

  async saveCouponsBatch(coupons: Coupon[]): Promise<RemoteMutationResult> {
    if (coupons.length === 0) return { ok: true };
    const rows = coupons.map((c) => ({
      id: c.id,
      kind: 'coupons' as StoreKind,
      payload: c as unknown as Record<string, unknown>,
      created_at: extractCreatedAt(c.id),
    }));
    return upsertBatchWithFallback(rows, 'coupons_batch');
  },

  async deleteCoupon(couponId: string): Promise<RemoteMutationResult> {
    return deleteRow('coupons', couponId);
  },

  async saveComment(comment: MatchComment): Promise<RemoteMutationResult> {
    return upsertRow('comments', comment.id, comment);
  },

  async saveNotification(notif: AppNotification): Promise<RemoteMutationResult> {
    return upsertRow('notifications', notif.id, notif);
  },

  async saveAllNotifications(notifs: AppNotification[]): Promise<RemoteMutationResult> {
    if (notifs.length === 0) return { ok: true };
    const rows = notifs.map((n) => ({
      id: n.id,
      kind: 'notifications' as StoreKind,
      payload: n as unknown as Record<string, unknown>,
      created_at: extractCreatedAt(n.id),
    }));
    return upsertBatchWithFallback(rows, 'notifications_batch');
  },

  async clearNotifications(): Promise<RemoteMutationResult> {
    try {
      const { error } = await supabase.from('winday_data').delete().eq('kind', 'notifications');
      if (!error) {
        setSupabaseStatus('connected');
        return { ok: true };
      }
      const missing = isMissingTableError(error);
      const fb = await sqliteClearKind('notifications');
      if (fb.ok) {
        setSupabaseStatus('sqlite_fallback');
        return { ok: true };
      }
      setSupabaseStatus(missing ? 'missing_table' : 'error');
      return { ok: false, error: formatSupabaseError(error) };
    } catch (err) {
      const fb = await sqliteClearKind('notifications');
      if (fb.ok) {
        setSupabaseStatus('sqlite_fallback');
        return { ok: true };
      }
      setSupabaseStatus('error');
      return { ok: false, error: err instanceof Error ? err.message : 'Erreur réseau' };
    }
  },

  async saveRegisteredUser(record: RegisteredUserRecord): Promise<RemoteMutationResult> {
    return upsertRow('users', record.id, record);
  },

  async saveRegisteredUsersBatch(records: RegisteredUserRecord[]): Promise<RemoteMutationResult> {
    if (records.length === 0) return { ok: true };
    const rows = records.map((r) => ({
      id: r.id,
      kind: 'users' as StoreKind,
      payload: r as unknown as Record<string, unknown>,
      created_at: extractCreatedAt(r.id),
    }));
    return upsertBatchWithFallback(rows, 'users_batch');
  },

  async deleteRegisteredUser(userId: string): Promise<RemoteMutationResult> {
    return deleteRow('users', userId);
  },

  async saveChatMessage(msg: ChatMessage): Promise<RemoteMutationResult> {
    return upsertRow('chats', msg.id, msg);
  },

  async saveLockedPrediction(pred: LockedPrediction): Promise<RemoteMutationResult> {
    return upsertRow('locked_predictions', pred.id, pred);
  },

  async saveLockedPredictionsBatch(preds: LockedPrediction[]): Promise<RemoteMutationResult> {
    if (preds.length === 0) return { ok: true };
    const rows = preds.map((p) => ({
      id: p.id,
      kind: 'locked_predictions' as StoreKind,
      payload: p as unknown as Record<string, unknown>,
      created_at: p.lockedAtMs || extractCreatedAt(p.id),
    }));
    return upsertBatchWithFallback(rows, 'locked_predictions_batch');
  },

  async saveChallenge(challenge: FaceOffChallenge): Promise<RemoteMutationResult> {
    return upsertRow('challenges', challenge.id, challenge);
  },

  async saveChallengesBatch(challenges: FaceOffChallenge[]): Promise<RemoteMutationResult> {
    if (challenges.length === 0) return { ok: true };
    const rows = challenges.map((c) => ({
      id: c.id,
      kind: 'challenges' as StoreKind,
      payload: c as unknown as Record<string, unknown>,
      created_at: c.createdAtMs || extractCreatedAt(c.id),
    }));
    return upsertBatchWithFallback(rows, 'challenges_batch');
  },

  async saveTribuneReaction(reaction: TribuneReaction): Promise<RemoteMutationResult> {
    return upsertRow('tribune_reactions', reaction.id, reaction);
  },

  async savePlayerRating(vote: PlayerRatingVote): Promise<RemoteMutationResult> {
    return upsertRow('player_ratings', vote.id, vote);
  },

  async saveVerifiedPlayerReply(reply: VerifiedPlayerReply): Promise<RemoteMutationResult> {
    return upsertRow('player_replies', reply.id, reply);
  },

  async saveClubRating(vote: ClubRatingVote): Promise<RemoteMutationResult> {
    return upsertRow('club_ratings', vote.id, vote);
  },

  async saveClubSubscription(sub: ClubSubscription): Promise<RemoteMutationResult> {
    return upsertRow('club_subscriptions', sub.id, sub);
  },

  async deleteClubSubscription(subId: string): Promise<RemoteMutationResult> {
    return deleteRow('club_subscriptions', subId);
  },
};

const SESSION_KEY = 'winday_auth_session_v1';
const GUIDE_KEY = 'winday_robot_guide_seen_v1';
const FAVORITES_KEY = 'winday_favorites_v1';

export const sessionStore = {
  load(): {
    isAuthenticated: boolean;
    user: UserProfile | null;
    hasSeenRobotGuide: boolean;
    favoriteMatchIds: string[];
  } {
    try {
      const rawSession = localStorage.getItem(SESSION_KEY);
      const parsed = rawSession
        ? (JSON.parse(rawSession) as { isAuthenticated?: boolean; user?: UserProfile })
        : null;
      const rawFavs = localStorage.getItem(FAVORITES_KEY);
      const favs = rawFavs ? (JSON.parse(rawFavs) as string[]) : [];
      const seenGuide = localStorage.getItem(GUIDE_KEY) === 'true';
      return {
        isAuthenticated: Boolean(parsed?.isAuthenticated && parsed?.user),
        user: parsed?.user || null,
        hasSeenRobotGuide: seenGuide,
        favoriteMatchIds: Array.isArray(favs) ? favs : [],
      };
    } catch {
      return {
        isAuthenticated: false,
        user: null,
        hasSeenRobotGuide: false,
        favoriteMatchIds: [],
      };
    }
  },

  saveAuth(isAuthenticated: boolean, user?: UserProfile): void {
    try {
      if (!isAuthenticated) {
        const current = this.load();
        localStorage.setItem(
          SESSION_KEY,
          JSON.stringify({ isAuthenticated: false, user: user ?? current.user })
        );
      } else if (user) {
        localStorage.setItem(SESSION_KEY, JSON.stringify({ isAuthenticated: true, user }));
      }
    } catch {
      // ignore storage errors
    }
  },

  saveUser(user: UserProfile): void {
    try {
      const current = this.load();
      localStorage.setItem(
        SESSION_KEY,
        JSON.stringify({ isAuthenticated: current.isAuthenticated, user })
      );
    } catch {
      // ignore
    }
  },

  saveFavorites(favoriteMatchIds: string[]): void {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favoriteMatchIds));
    } catch {
      // ignore
    }
  },

  saveRobotGuideSeen(seen: boolean): void {
    try {
      localStorage.setItem(GUIDE_KEY, seen ? 'true' : 'false');
    } catch {
      // ignore
    }
  },
};
