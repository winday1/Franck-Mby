import {
  AppNotification,
  Coupon,
  Match,
  RegisteredUserRecord,
  UserProfile,
  VipPaymentRequest,
} from '../types';

const DB_NAME = 'WinDayLocalDB';
const DB_VERSION = 3;

const STORES = {
  MATCHES: 'matches',
  COUPONS: 'coupons',
  NOTIFICATIONS: 'notifications',
  VIP_REQUESTS: 'vipRequests',
  USERS: 'users',
  KV: 'kv',
} as const;

export interface LocalDbSnapshot {
  matches: Match[];
  coupons: Coupon[];
  notifications: AppNotification[];
  vipRequests: VipPaymentRequest[];
  users: RegisteredUserRecord[];
  user: UserProfile | null;
  isAuthenticated: boolean;
  favoriteMatchIds: string[];
  hasSeenRobotGuide: boolean;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.MATCHES)) {
        db.createObjectStore(STORES.MATCHES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.COUPONS)) {
        db.createObjectStore(STORES.COUPONS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.NOTIFICATIONS)) {
        db.createObjectStore(STORES.NOTIFICATIONS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.VIP_REQUESTS)) {
        db.createObjectStore(STORES.VIP_REQUESTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.USERS)) {
        db.createObjectStore(STORES.USERS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.KV)) {
        db.createObjectStore(STORES.KV, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore<T>(storeName: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteFromStore(storeName: string, key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function clearStore(storeName: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getKv<T>(key: string): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.KV, 'readonly');
    const store = tx.objectStore(STORES.KV);
    const req = store.get(key);
    req.onsuccess = () => {
      const result = req.result as { key: string; value: T } | undefined;
      resolve(result ? result.value : null);
    };
    req.onerror = () => reject(req.error);
  });
}

async function setKv<T>(key: string, value: T): Promise<void> {
  await putInStore(STORES.KV, { key, value });
}

export const localDb = {
  async loadSnapshot(): Promise<LocalDbSnapshot> {
    try {
      const [matches, coupons, notifications, vipRequests, users, user, isAuth, favorites, seenGuide] =
        await Promise.all([
          getAllFromStore<Match>(STORES.MATCHES),
          getAllFromStore<Coupon>(STORES.COUPONS),
          getAllFromStore<AppNotification>(STORES.NOTIFICATIONS),
          getAllFromStore<VipPaymentRequest>(STORES.VIP_REQUESTS),
          getAllFromStore<RegisteredUserRecord>(STORES.USERS),
          getKv<UserProfile>('userProfile'),
          getKv<boolean>('isAuthenticated'),
          getKv<string[]>('favoriteMatchIds'),
          getKv<boolean>('hasSeenRobotGuide'),
        ]);

      return {
        matches: matches.reverse(),
        coupons: coupons.reverse(),
        notifications: notifications.reverse(),
        vipRequests: vipRequests.reverse(),
        users: users.reverse(),
        user,
        isAuthenticated: Boolean(isAuth && user),
        favoriteMatchIds: favorites || [],
        hasSeenRobotGuide: Boolean(seenGuide),
      };
    } catch (err) {
      console.error('LocalDB load error:', err);
      return {
        matches: [],
        coupons: [],
        notifications: [],
        vipRequests: [],
        users: [],
        user: null,
        isAuthenticated: false,
        favoriteMatchIds: [],
        hasSeenRobotGuide: false,
      };
    }
  },

  async saveMatch(match: Match): Promise<void> {
    try {
      await putInStore(STORES.MATCHES, match);
    } catch (err) {
      console.error('LocalDB saveMatch error:', err);
    }
  },

  async deleteMatch(matchId: string): Promise<void> {
    try {
      await deleteFromStore(STORES.MATCHES, matchId);
    } catch (err) {
      console.error('LocalDB deleteMatch error:', err);
    }
  },

  async saveCoupon(coupon: Coupon): Promise<void> {
    try {
      await putInStore(STORES.COUPONS, coupon);
    } catch (err) {
      console.error('LocalDB saveCoupon error:', err);
    }
  },

  async deleteCoupon(couponId: string): Promise<void> {
    try {
      await deleteFromStore(STORES.COUPONS, couponId);
    } catch (err) {
      console.error('LocalDB deleteCoupon error:', err);
    }
  },

  async saveNotification(notif: AppNotification): Promise<void> {
    try {
      await putInStore(STORES.NOTIFICATIONS, notif);
    } catch (err) {
      console.error('LocalDB saveNotification error:', err);
    }
  },

  async saveAllNotifications(notifs: AppNotification[]): Promise<void> {
    try {
      await Promise.all(notifs.map((n) => putInStore(STORES.NOTIFICATIONS, n)));
    } catch (err) {
      console.error('LocalDB saveAllNotifications error:', err);
    }
  },

  async clearNotifications(): Promise<void> {
    try {
      await clearStore(STORES.NOTIFICATIONS);
    } catch (err) {
      console.error('LocalDB clearNotifications error:', err);
    }
  },

  async saveVipRequest(req: VipPaymentRequest): Promise<void> {
    try {
      await putInStore(STORES.VIP_REQUESTS, req);
    } catch (err) {
      console.error('LocalDB saveVipRequest error:', err);
    }
  },

  async deleteVipRequest(reqId: string): Promise<void> {
    try {
      await deleteFromStore(STORES.VIP_REQUESTS, reqId);
    } catch (err) {
      console.error('LocalDB deleteVipRequest error:', err);
    }
  },

  async saveRegisteredUser(record: RegisteredUserRecord): Promise<void> {
    try {
      await putInStore(STORES.USERS, record);
    } catch (err) {
      console.error('LocalDB saveRegisteredUser error:', err);
    }
  },

  async deleteRegisteredUser(userId: string): Promise<void> {
    try {
      await deleteFromStore(STORES.USERS, userId);
    } catch (err) {
      console.error('LocalDB deleteRegisteredUser error:', err);
    }
  },

  async saveUser(user: UserProfile): Promise<void> {
    try {
      await setKv('userProfile', user);
    } catch (err) {
      console.error('LocalDB saveUser error:', err);
    }
  },

  async saveAuth(isAuthenticated: boolean): Promise<void> {
    try {
      await setKv('isAuthenticated', isAuthenticated);
    } catch (err) {
      console.error('LocalDB saveAuth error:', err);
    }
  },

  async saveFavorites(favoriteMatchIds: string[]): Promise<void> {
    try {
      await setKv('favoriteMatchIds', favoriteMatchIds);
    } catch (err) {
      console.error('LocalDB saveFavorites error:', err);
    }
  },

  async saveRobotGuideSeen(seen: boolean): Promise<void> {
    try {
      await setKv('hasSeenRobotGuide', seen);
    } catch (err) {
      console.error('LocalDB saveRobotGuideSeen error:', err);
    }
  },
};
