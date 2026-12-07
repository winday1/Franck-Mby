import {
  DEFAULT_NOTIFICATION_PREFS,
  NotificationCategory,
  NotificationPreferences,
} from '../types';

export const WESCORE_PUSH_ICON = '/assets/aistudio/IMG-20261207-WA6567_bbc78773.jpg';
export const WESCORE_PUSH_BADGE = '/wescore-badge.png';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function getReadyServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) {
      return existing;
    }
    // Wait briefly for VitePWA registration, otherwise register sw-push.js directly
    const raceTimeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 2200));
    const ready = await Promise.race([navigator.serviceWorker.ready, raceTimeout]);
    if (ready) return ready;
    return await navigator.serviceWorker.register('/sw-push.js', { scope: '/' });
  } catch {
    return null;
  }
}

export async function subscribeToWeScorePush(params: {
  userId: string;
  userName: string;
  favoriteClub?: string;
  favoritePlayers?: string[];
  prefs?: NotificationPreferences;
}): Promise<{
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  error?: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ok: false,
      permission: 'unsupported',
      subscribed: false,
      error: 'Navigateur non compatible avec les notifications système.',
    };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = Notification.permission;
    }
  }

  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      subscribed: false,
      error:
        permission === 'denied'
          ? 'Notifications bloquées par votre navigateur. Activez-les dans les paramètres du site.'
          : 'Autorisation non accordée.',
    };
  }

  const reg = await getReadyServiceWorker();
  if (!reg || !('pushManager' in reg)) {
    return {
      ok: true,
      permission,
      subscribed: false,
    };
  }

  try {
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const keyRes = await fetch('/api/push/vapid-public-key');
      const keyJson = (await keyRes.json()) as { ok?: boolean; publicKey?: string };
      if (!keyJson.ok || !keyJson.publicKey) {
        return { ok: true, permission, subscribed: false };
      }
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyJson.publicKey),
      });
    }

    const subJson = sub.toJSON();
    await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: subJson,
        userId: params.userId,
        userName: params.userName,
        favoriteClub: params.favoriteClub,
        favoritePlayers: params.favoritePlayers,
        prefs: params.prefs || DEFAULT_NOTIFICATION_PREFS,
      }),
    });

    return { ok: true, permission, subscribed: true };
  } catch (err) {
    return {
      ok: true,
      permission,
      subscribed: false,
      error: err instanceof Error ? err.message : undefined,
    };
  }
}

export async function syncPushPreferencesToServer(params: {
  userId: string;
  userName: string;
  favoriteClub?: string;
  favoritePlayers?: string[];
  prefs: NotificationPreferences;
}): Promise<void> {
  try {
    const reg = await getReadyServiceWorker();
    const sub = reg && 'pushManager' in reg ? await reg.pushManager.getSubscription() : null;
    if (sub) {
      await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscription: sub.toJSON(),
          userId: params.userId,
          userName: params.userName,
          favoriteClub: params.favoriteClub,
          favoritePlayers: params.favoritePlayers,
          prefs: params.prefs,
        }),
      });
      return;
    }

    await fetch('/api/push/preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: params.userId,
        favoriteClub: params.favoriteClub,
        favoritePlayers: params.favoritePlayers,
        prefs: params.prefs,
      }),
    });
  } catch {
    // Non-blocking sync
  }
}

export async function dispatchServerPush(input: {
  category: NotificationCategory;
  title: string;
  body: string;
  icon?: string;
  tag?: string;
  excludeUserId?: string;
  targetUserIds?: string[];
  data?: {
    category?: NotificationCategory;
    matchId?: string;
    targetTab?: 'accueil' | 'scores' | 'chat' | 'profil';
    playerName?: string;
    clubName?: string;
    senderId?: string;
  };
}): Promise<void> {
  try {
    await fetch('/api/push/dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...input,
        icon: input.icon || WESCORE_PUSH_ICON,
      }),
    });
  } catch {
    // Ignore background network failure
  }
}

export async function showSystemNotificationIfGranted(params: {
  title: string;
  body: string;
  icon?: string;
  tag?: string;
  category?: NotificationCategory;
  data?: Record<string, unknown>;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const opts: NotificationOptions = {
    body: params.body,
    icon: params.icon || WESCORE_PUSH_ICON,
    badge: WESCORE_PUSH_BADGE,
    tag: params.tag,
    data: {
      category: params.category || 'general',
      ...(params.data || {}),
    },
  };

  try {
    const reg = await getReadyServiceWorker();
    if (reg && 'showNotification' in reg) {
      await reg.showNotification(params.title, opts);
      return true;
    }
    new Notification(params.title, opts);
    return true;
  } catch {
    return false;
  }
}

export function playNotificationChime(category: NotificationCategory): void {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes =
      category === 'goals'
        ? [587.33, 880, 1174.66] // Energetic Goal fanfare triad
        : category === 'chat'
        ? [783.99, 1046.5] // Crisp WhatsApp-like 2-tone ping
        : category === 'ratings'
        ? [659.25, 987.77] // Bright rating chime
        : [523.25, 659.25]; // Warm pre-match reminder

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = category === 'goals' ? 'triangle' : 'sine';
      const t0 = now + idx * (category === 'goals' ? 0.08 : 0.065);
      const dur = category === 'goals' ? 0.22 : 0.14;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(category === 'goals' ? 0.14 : 0.09, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    });

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore audio context autoplay errors
  }
}
