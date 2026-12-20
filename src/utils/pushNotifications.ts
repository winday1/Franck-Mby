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
    silent: false,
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

let sharedBellCtx: AudioContext | null = null;
let lastBellPlayedAt = 0;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedBellCtx || sharedBellCtx.state === 'closed') {
    sharedBellCtx = new AudioCtx();
  }
  return sharedBellCtx;
}

if (typeof window !== 'undefined') {
  const unlockAudio = () => {
    try {
      const ctx = getOrCreateAudioContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume();
      }
    } catch {
      // Ignore autoplay unlock errors
    }
  };
  window.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
  window.addEventListener('touchstart', unlockAudio, { once: true, passive: true });
  window.addEventListener('keydown', unlockAudio, { once: true, passive: true });
}

export function playNotificationChime(_category?: NotificationCategory): void {
  const nowMs = Date.now();
  if (nowMs - lastBellPlayedAt < 700) return;

  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    const triggerBell = () => {
      const t0 = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, t0);
      master.gain.linearRampToValueAtTime(0.22, t0 + 0.012);
      master.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.82);
      master.connect(ctx.destination);

      // Classic bright notification bell harmonics (double strike shimmer)
      const partials: Array<{ freq: number; gain: number; delay: number; decay: number }> = [
        { freq: 1318.5, gain: 0.6, delay: 0, decay: 0.72 }, // E6 fundamental
        { freq: 2637.0, gain: 0.25, delay: 0, decay: 0.45 }, // E7 octave overtone
        { freq: 1975.5, gain: 0.35, delay: 0.09, decay: 0.62 }, // B6 second ring
        { freq: 3951.0, gain: 0.12, delay: 0.09, decay: 0.38 }, // B7 sparkle overtone
      ];

      for (const p of partials) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(p.freq, t0 + p.delay);
        g.gain.setValueAtTime(0.0001, t0 + p.delay);
        g.gain.linearRampToValueAtTime(p.gain, t0 + p.delay + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + p.delay + p.decay);
        osc.connect(g);
        g.connect(master);
        osc.start(t0 + p.delay);
        osc.stop(t0 + p.delay + p.decay + 0.03);
      }

      lastBellPlayedAt = Date.now();
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(triggerBell).catch(() => {});
    } else {
      triggerBell();
    }
  } catch {
    // Gracefully ignore audio errors on restricted devices
  }
}
