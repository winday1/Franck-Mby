import crypto from 'crypto';
import * as webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';

export type ServerNotificationCategory = 'goals' | 'ratings' | 'chat' | 'prematch' | 'general';

export interface ServerNotificationPreferences {
  goals: boolean;
  ratings: boolean;
  chat: boolean;
  prematch: boolean;
  general: boolean;
}

export interface PushSubscriptionPayload {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface StoredPushSubscriber {
  id: string;
  subscription: PushSubscriptionPayload;
  userId: string;
  userName: string;
  favoriteClub?: string;
  favoritePlayers?: string[];
  prefs: ServerNotificationPreferences;
  updatedAtMs: number;
}

export interface DispatchPushInput {
  category: ServerNotificationCategory;
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  tag?: string;
  excludeUserId?: string;
  targetUserIds?: string[];
  data?: {
    category?: ServerNotificationCategory;
    matchId?: string;
    targetTab?: 'accueil' | 'scores' | 'chat' | 'profil';
    playerName?: string;
    clubName?: string;
    senderId?: string;
    team1?: string;
    team2?: string;
  };
}

export interface LiveGoalEventPayload {
  id: string;
  espnEventId: string;
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  scorer?: string;
  clock: string;
  title: string;
  body: string;
  createdAtMs: number;
}

const DEFAULT_PREFS: ServerNotificationPreferences = {
  goals: true,
  ratings: true,
  chat: true,
  prematch: true,
  general: false,
};

const SUPABASE_URL =
  process.env.SUPABASE_URL || 'https://xifjvazmwursycldeuiq.supabase.co';
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY || 'sb_publishable_rAeoCi9LRMj3bqhmgZu2fw_7BZqG181';

const serverSupabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let vapidKeys: { publicKey: string; privateKey: string } | null = null;
let vapidInitPromise: Promise<{ publicKey: string; privateKey: string }> | null = null;
const subscribersMap = new Map<string, StoredPushSubscriber>();
let subscribersHydrated = false;

const recentGoalEvents: LiveGoalEventPayload[] = [];
const lastScoreByEventId = new Map<
  string,
  { homeScore: number; awayScore: number; homeTeam: string; awayTeam: string }
>();
let goalWatcherStarted = false;
let baselinePopulated = false;

function hashEndpoint(endpoint: string): string {
  return `psub_${crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 24)}`;
}

function normalizePrefs(raw?: Partial<ServerNotificationPreferences>): ServerNotificationPreferences {
  return {
    goals: raw?.goals !== undefined ? Boolean(raw.goals) : DEFAULT_PREFS.goals,
    ratings: raw?.ratings !== undefined ? Boolean(raw.ratings) : DEFAULT_PREFS.ratings,
    chat: raw?.chat !== undefined ? Boolean(raw.chat) : DEFAULT_PREFS.chat,
    prematch: raw?.prematch !== undefined ? Boolean(raw.prematch) : DEFAULT_PREFS.prematch,
    general: raw?.general !== undefined ? Boolean(raw.general) : DEFAULT_PREFS.general,
  };
}

async function ensureVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  if (vapidKeys) return vapidKeys;
  if (vapidInitPromise) return vapidInitPromise;

  vapidInitPromise = (async () => {
    const envPub = process.env.VAPID_PUBLIC_KEY?.trim();
    const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
    if (envPub && envPriv) {
      vapidKeys = { publicKey: envPub, privateKey: envPriv };
      webpush.setVapidDetails('mailto:support@wescore.app', envPub, envPriv);
      return vapidKeys;
    }

    try {
      const { data } = await serverSupabase
        .from('winday_data')
        .select('payload')
        .eq('id', 'wescore_vapid_keys')
        .maybeSingle();

      const payload = (data?.payload || null) as
        | { publicKey?: string; privateKey?: string }
        | null;
      if (payload?.publicKey && payload?.privateKey) {
        vapidKeys = { publicKey: payload.publicKey, privateKey: payload.privateKey };
        webpush.setVapidDetails(
          'mailto:support@wescore.app',
          vapidKeys.publicKey,
          vapidKeys.privateKey
        );
        return vapidKeys;
      }
    } catch {
      // Fall back to fresh key generation below
    }

    const generated = webpush.generateVAPIDKeys();
    vapidKeys = { publicKey: generated.publicKey, privateKey: generated.privateKey };
    webpush.setVapidDetails('mailto:support@wescore.app', vapidKeys.publicKey, vapidKeys.privateKey);

    try {
      await serverSupabase.from('winday_data').upsert(
        {
          id: 'wescore_vapid_keys',
          kind: 'settings',
          payload: vapidKeys,
          created_at: Date.now(),
        },
        { onConflict: 'id' }
      );
    } catch {
      // Non-fatal if persistence unavailable
    }

    return vapidKeys;
  })();

  try {
    return await vapidInitPromise;
  } finally {
    vapidInitPromise = null;
  }
}

async function hydrateSubscribersIfNeeded(): Promise<void> {
  if (subscribersHydrated) return;
  subscribersHydrated = true;
  try {
    const { data } = await serverSupabase
      .from('winday_data')
      .select('id, payload')
      .eq('kind', 'push_subscriptions');

    if (Array.isArray(data)) {
      for (const row of data) {
        const sub = row.payload as unknown as StoredPushSubscriber;
        if (sub?.id && sub?.subscription?.endpoint && sub?.subscription?.keys?.p256dh) {
          subscribersMap.set(sub.id, {
            ...sub,
            prefs: normalizePrefs(sub.prefs),
          });
        }
      }
    }
  } catch {
    // Non-fatal
  }
}

export async function getVapidPublicKey(): Promise<string> {
  const keys = await ensureVapidKeys();
  return keys.publicKey;
}

export async function savePushSubscriber(input: {
  subscription: PushSubscriptionPayload;
  userId: string;
  userName: string;
  favoriteClub?: string;
  favoritePlayers?: string[];
  prefs?: Partial<ServerNotificationPreferences>;
}): Promise<{ ok: boolean; id: string }> {
  await hydrateSubscribersIfNeeded();
  const id = hashEndpoint(input.subscription.endpoint);
  const record: StoredPushSubscriber = {
    id,
    subscription: input.subscription,
    userId: input.userId.trim() || 'anon',
    userName: input.userName.trim() || 'Supporter',
    favoriteClub: input.favoriteClub?.trim() || undefined,
    favoritePlayers: Array.isArray(input.favoritePlayers)
      ? input.favoritePlayers.slice(0, 20)
      : undefined,
    prefs: normalizePrefs(input.prefs),
    updatedAtMs: Date.now(),
  };

  subscribersMap.set(id, record);
  try {
    await serverSupabase.from('winday_data').upsert(
      {
        id,
        kind: 'push_subscriptions',
        payload: record,
        created_at: record.updatedAtMs,
      },
      { onConflict: 'id' }
    );
  } catch {
    // Kept in memory
  }

  return { ok: true, id };
}

export async function updatePushSubscriberPreferences(input: {
  endpoint?: string;
  userId?: string;
  favoriteClub?: string;
  favoritePlayers?: string[];
  prefs?: Partial<ServerNotificationPreferences>;
}): Promise<{ ok: boolean; updated: number }> {
  await hydrateSubscribersIfNeeded();
  let updatedCount = 0;

  for (const [id, rec] of subscribersMap.entries()) {
    const matchByEndpoint = input.endpoint && rec.subscription.endpoint === input.endpoint;
    const matchByUserId =
      input.userId && rec.userId.trim().toLowerCase() === input.userId.trim().toLowerCase();
    if (!matchByEndpoint && !matchByUserId) continue;

    const next: StoredPushSubscriber = {
      ...rec,
      favoriteClub:
        input.favoriteClub !== undefined ? input.favoriteClub.trim() || undefined : rec.favoriteClub,
      favoritePlayers:
        input.favoritePlayers !== undefined ? input.favoritePlayers : rec.favoritePlayers,
      prefs: input.prefs ? normalizePrefs({ ...rec.prefs, ...input.prefs }) : rec.prefs,
      updatedAtMs: Date.now(),
    };
    subscribersMap.set(id, next);
    updatedCount++;
    try {
      await serverSupabase.from('winday_data').upsert(
        {
          id,
          kind: 'push_subscriptions',
          payload: next,
          created_at: next.updatedAtMs,
        },
        { onConflict: 'id' }
      );
    } catch {
      // Non-fatal
    }
  }

  return { ok: true, updated: updatedCount };
}

export async function removePushSubscriber(endpoint: string): Promise<{ ok: boolean }> {
  await hydrateSubscribersIfNeeded();
  const id = hashEndpoint(endpoint);
  subscribersMap.delete(id);
  try {
    await serverSupabase.from('winday_data').delete().eq('id', id);
  } catch {
    // Non-fatal
  }
  return { ok: true };
}

function isSubscriberAllowedForDispatch(
  sub: StoredPushSubscriber,
  input: DispatchPushInput
): boolean {
  if (input.excludeUserId && sub.userId.toLowerCase() === input.excludeUserId.trim().toLowerCase()) {
    return false;
  }

  if (input.targetUserIds && input.targetUserIds.length > 0) {
    const allowedSet = new Set(input.targetUserIds.map((u) => u.trim().toLowerCase()));
    if (!allowedSet.has(sub.userId.trim().toLowerCase())) {
      return false;
    }
  }

  const prefs = sub.prefs || DEFAULT_PREFS;
  if (input.category === 'goals') return prefs.goals;
  if (input.category === 'ratings') return prefs.ratings;
  if (input.category === 'chat') return prefs.chat;
  if (input.category === 'prematch') return prefs.prematch;
  return prefs.general;
}

export async function dispatchPushNotification(
  input: DispatchPushInput
): Promise<{ sent: number; failed: number }> {
  await ensureVapidKeys();
  await hydrateSubscribersIfNeeded();

  const targets = Array.from(subscribersMap.values()).filter((sub) =>
    isSubscriberAllowedForDispatch(sub, input)
  );
  if (targets.length === 0) {
    return { sent: 0, failed: 0 };
  }

  const payloadJson = JSON.stringify({
    title: input.title,
    body: input.body,
    icon: input.icon || '/pwa-192x192.png',
    badge: input.badge || '/wescore-badge.png',
    tag: input.tag || `wescore_${input.category}_${Date.now()}`,
    category: input.category,
    timestamp: Date.now(),
    data: {
      category: input.category,
      ...(input.data || {}),
    },
  });

  let sent = 0;
  let failed = 0;

  await Promise.allSettled(
    targets.map(async (sub) => {
      try {
        await webpush.sendNotification(sub.subscription, payloadJson, {
          TTL: input.category === 'goals' ? 120 : 3600,
          urgency: input.category === 'goals' || input.category === 'chat' ? 'high' : 'normal',
        });
        sent++;
      } catch (err: unknown) {
        failed++;
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          subscribersMap.delete(sub.id);
          void serverSupabase.from('winday_data').delete().eq('id', sub.id);
        }
      }
    })
  );

  return { sent, failed };
}

export function getRecentGoalEvents(sinceMs: number): LiveGoalEventPayload[] {
  return recentGoalEvents.filter((g) => g.createdAtMs > sinceMs);
}

// Fast <3s Live Goal Watcher across top soccer scoreboards
const GOAL_WATCH_FEEDS = [
  'https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard',
  'https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/scoreboard',
  'https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard',
  'https://site.api.espn.com/apis/site/v2/sports/soccer/esp.1/scoreboard',
  'https://site.api.espn.com/apis/site/v2/sports/soccer/fra.1/scoreboard',
];

async function fetchJsonFast<T>(url: string, timeoutMs = 2000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'WeScoreLiveGoalWatcher/1.0' },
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

async function pollLiveGoalsOnce(): Promise<void> {
  const results = await Promise.allSettled(
    GOAL_WATCH_FEEDS.map((url) =>
      fetchJsonFast<{
        events?: Array<{
          id?: string;
          status?: { displayClock?: string; type?: { state?: string; shortDetail?: string } };
          competitions?: Array<{
            league?: { name?: string };
            details?: Array<{
              scoringPlay?: boolean;
              clock?: { displayValue?: string };
              athletesInvolved?: Array<{ displayName?: string; shortName?: string }>;
            }>;
            competitors?: Array<{
              homeAway?: string;
              score?: string;
              team?: { shortDisplayName?: string; displayName?: string };
            }>;
          }>;
        }>;
      }>(url, 2100)
    )
  );

  const seenInThisPoll = new Set<string>();

  for (const r of results) {
    if (r.status !== 'fulfilled' || !r.value?.events) continue;
    for (const ev of r.value.events) {
      if (!ev.id || seenInThisPoll.has(ev.id)) continue;
      seenInThisPoll.add(ev.id);

      const state = ev.status?.type?.state;
      if (state !== 'in') continue;

      const comp = ev.competitions?.[0];
      const home = comp?.competitors?.find((c) => c.homeAway === 'home') || comp?.competitors?.[0];
      const away = comp?.competitors?.find((c) => c.homeAway === 'away') || comp?.competitors?.[1];
      if (!home || !away) continue;

      const homeTeam = home.team?.shortDisplayName || home.team?.displayName || '';
      const awayTeam = away.team?.shortDisplayName || away.team?.displayName || '';
      const homeScore = Number(home.score ?? 0);
      const awayScore = Number(away.score ?? 0);
      if (!homeTeam || !awayTeam || !Number.isFinite(homeScore) || !Number.isFinite(awayScore)) {
        continue;
      }

      const prev = lastScoreByEventId.get(ev.id);
      lastScoreByEventId.set(ev.id, { homeScore, awayScore, homeTeam, awayTeam });

      if (!baselinePopulated || !prev) continue;

      // Detect live goal!
      if (homeScore > prev.homeScore || awayScore > prev.awayScore) {
        const clock =
          (ev.status?.type?.shortDetail || ev.status?.displayClock || 'En direct').trim();
        const scoringPlays = (comp?.details || []).filter((d) => d.scoringPlay);
        const latestGoal = scoringPlays[scoringPlays.length - 1];
        const scorer =
          latestGoal?.athletesInvolved?.[0]?.shortName ||
          latestGoal?.athletesInvolved?.[0]?.displayName;
        const goalClock = latestGoal?.clock?.displayValue || clock;

        const nowMs = Date.now();
        const goalTitle = `⚽ BUT ! ${homeTeam} ${homeScore}-${awayScore} ${awayTeam}`;
        const goalBody = scorer
          ? `${scorer} vient de marquer à la ${goalClock} - Clique pour voir la réaction dans le chat`
          : `But marqué à la ${goalClock} - Clique pour voir la réaction dans le chat`;

        const goalEvt: LiveGoalEventPayload = {
          id: `goal_${ev.id}_${homeScore}_${awayScore}`,
          espnEventId: ev.id,
          league: comp?.league?.name || 'Football',
          homeTeam,
          awayTeam,
          homeScore,
          awayScore,
          scorer,
          clock: goalClock,
          title: goalTitle,
          body: goalBody,
          createdAtMs: nowMs,
        };

        if (!recentGoalEvents.some((g) => g.id === goalEvt.id)) {
          recentGoalEvents.unshift(goalEvt);
          if (recentGoalEvents.length > 40) recentGoalEvents.length = 40;

          void dispatchPushNotification({
            category: 'goals',
            title: goalTitle,
            body: goalBody,
            icon: '/pwa-192x192.png',
            tag: goalEvt.id,
            data: {
              category: 'goals',
              targetTab: 'chat',
              team1: homeTeam,
              team2: awayTeam,
            },
          });
        }
      }
    }
  }

  baselinePopulated = true;
}

export function startLiveGoalWatcher(): void {
  if (goalWatcherStarted) return;
  goalWatcherStarted = true;
  void ensureVapidKeys();
  void hydrateSubscribersIfNeeded();
  void pollLiveGoalsOnce();

  // Poll every 2.5 seconds for <3s live goal alert latency
  setInterval(() => {
    void pollLiveGoalsOnce();
  }, 2500);
}
