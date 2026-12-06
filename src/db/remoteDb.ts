import { supabase } from './supabase';
import {
  AppNotification,
  ChatMessage,
  Coupon,
  Match,
  MatchComment,
  RegisteredUserRecord,
  UserProfile,
} from '../types';

export type StoreKind =
  | 'matches'
  | 'coupons'
  | 'notifications'
  | 'users'
  | 'settings'
  | 'comments'
  | 'chats';
export type SupabaseSyncStatus = 'checking' | 'connected' | 'missing_table' | 'error';

export interface RemoteDbSnapshot {
  matches: Match[];
  coupons: Coupon[];
  notifications: AppNotification[];
  users: RegisteredUserRecord[];
  comments: MatchComment[];
  chats: ChatMessage[];
  deletedAutoIds: string[];
}

export interface RemoteMutationResult {
  ok: boolean;
  error?: string;
}

export interface FetchAllResult {
  ok: boolean;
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
  deletedAutoIds: [],
};

let currentSupabaseStatus: SupabaseSyncStatus = 'checking';
const statusListeners = new Set<(status: SupabaseSyncStatus) => void>();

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

async function upsertRow(
  kind: StoreKind,
  id: string,
  payload: unknown
): Promise<RemoteMutationResult> {
  const createdAt = extractCreatedAt(id);
  const record = payload as Record<string, unknown>;

  const { error } = await supabase
    .from('winday_data')
    .upsert({ id, kind, payload: record, created_at: createdAt }, { onConflict: 'id' });

  if (error) {
    const missing = isMissingTableError(error);
    setSupabaseStatus(missing ? 'missing_table' : 'error');
    const errMsg = formatSupabaseError(error);
    console.error(`Supabase upsert error (${kind}):`, error);
    return { ok: false, error: errMsg };
  }

  setSupabaseStatus('connected');
  return { ok: true };
}

async function deleteRow(kind: StoreKind, id: string): Promise<RemoteMutationResult> {
  const { error } = await supabase.from('winday_data').delete().eq('id', id);

  if (error) {
    const missing = isMissingTableError(error);
    setSupabaseStatus(missing ? 'missing_table' : 'error');
    const errMsg = formatSupabaseError(error);
    console.error(`Supabase delete error (${kind}):`, error);
    return { ok: false, error: errMsg };
  }

  setSupabaseStatus('connected');
  return { ok: true };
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
    const { data, error } = await supabase
      .from('winday_data')
      .select('id, kind, payload, created_at')
      .order('created_at', { ascending: false });

    if (error) {
      const missing = isMissingTableError(error);
      const nextStatus: SupabaseSyncStatus = missing ? 'missing_table' : 'error';
      setSupabaseStatus(nextStatus);
      console.error('Supabase fetchAll error:', error);
      return {
        ok: false,
        error: formatSupabaseError(error),
        supabaseStatus: nextStatus,
        snapshot: EMPTY_SNAPSHOT,
      };
    }

    setSupabaseStatus('connected');
    const rows = (Array.isArray(data) ? data : []) as WindayDataRow[];

    const buckets: {
      matches: Array<{ item: Match; createdAt: number }>;
      coupons: Array<{ item: Coupon; createdAt: number }>;
      notifications: Array<{ item: AppNotification; createdAt: number }>;
      users: Array<{ item: RegisteredUserRecord; createdAt: number }>;
      comments: Array<{ item: MatchComment; createdAt: number }>;
      chats: Array<{ item: ChatMessage; createdAt: number }>;
    } = {
      matches: [],
      coupons: [],
      notifications: [],
      users: [],
      comments: [],
      chats: [],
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
          buckets.notifications.push({
            item: row.payload as unknown as AppNotification,
            createdAt,
          });
          break;
        case 'users':
          buckets.users.push({
            item: row.payload as unknown as RegisteredUserRecord,
            createdAt,
          });
          break;
        case 'comments':
          buckets.comments.push({
            item: row.payload as unknown as MatchComment,
            createdAt,
          });
          break;
        case 'chats':
          buckets.chats.push({
            item: row.payload as unknown as ChatMessage,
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
      ok: true,
      supabaseStatus: 'connected',
      snapshot: {
        matches: sortSnapshotItems(buckets.matches),
        coupons: sortSnapshotItems(buckets.coupons),
        notifications: sortSnapshotItems(buckets.notifications),
        users: sortSnapshotItems(buckets.users),
        comments: sortSnapshotItems(buckets.comments),
        chats: sortSnapshotItems(buckets.chats),
        deletedAutoIds,
      },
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

    const { error } = await supabase.from('winday_data').upsert(rows, { onConflict: 'id' });
    if (error) {
      const missing = isMissingTableError(error);
      setSupabaseStatus(missing ? 'missing_table' : 'error');
      const errMsg = formatSupabaseError(error);
      console.error('Supabase batch matches upsert error:', error);
      return { ok: false, error: errMsg };
    }

    setSupabaseStatus('connected');
    return { ok: true };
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

    const { error } = await supabase.from('winday_data').upsert(rows, { onConflict: 'id' });
    if (error) {
      const missing = isMissingTableError(error);
      setSupabaseStatus(missing ? 'missing_table' : 'error');
      const errMsg = formatSupabaseError(error);
      console.error('Supabase batch coupons upsert error:', error);
      return { ok: false, error: errMsg };
    }

    setSupabaseStatus('connected');
    return { ok: true };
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

    const { error } = await supabase.from('winday_data').upsert(rows, { onConflict: 'id' });
    if (error) {
      const missing = isMissingTableError(error);
      setSupabaseStatus(missing ? 'missing_table' : 'error');
      return { ok: false, error: formatSupabaseError(error) };
    }

    setSupabaseStatus('connected');
    return { ok: true };
  },

  async clearNotifications(): Promise<RemoteMutationResult> {
    const { error } = await supabase.from('winday_data').delete().eq('kind', 'notifications');
    if (error) {
      const missing = isMissingTableError(error);
      setSupabaseStatus(missing ? 'missing_table' : 'error');
      return { ok: false, error: formatSupabaseError(error) };
    }

    setSupabaseStatus('connected');
    return { ok: true };
  },

  async saveRegisteredUser(record: RegisteredUserRecord): Promise<RemoteMutationResult> {
    return upsertRow('users', record.id, record);
  },

  async deleteRegisteredUser(userId: string): Promise<RemoteMutationResult> {
    return deleteRow('users', userId);
  },

  async saveChatMessage(msg: ChatMessage): Promise<RemoteMutationResult> {
    return upsertRow('chats', msg.id, msg);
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
