import { supabase } from './supabase';
import {
  AppNotification,
  Coupon,
  Match,
  RegisteredUserRecord,
  UserProfile,
  VipPaymentRequest,
} from '../types';

export interface RemoteDbSnapshot {
  matches: Match[];
  coupons: Coupon[];
  notifications: AppNotification[];
  vipRequests: VipPaymentRequest[];
  users: RegisteredUserRecord[];
}

export const remoteDb = {
  async fetchAll(): Promise<RemoteDbSnapshot> {
    try {
      const [matchesRes, couponsRes, notifsRes, vipRes, usersRes] = await Promise.all([
        supabase.from('matches').select('*'),
        supabase.from('coupons').select('*'),
        supabase.from('notifications').select('*'),
        supabase.from('vip_requests').select('*'),
        supabase.from('users').select('*'),
      ]);

      return {
        matches: (matchesRes.data as Match[]) || [],
        coupons: (couponsRes.data as Coupon[]) || [],
        notifications: (notifsRes.data as AppNotification[]) || [],
        vipRequests: (vipRes.data as VipPaymentRequest[]) || [],
        users: (usersRes.data as RegisteredUserRecord[]) || [],
      };
    } catch (err) {
      console.error('RemoteDB fetch error:', err);
      return { matches: [], coupons: [], notifications: [], vipRequests: [], users: [] };
    }
  },

  async saveMatch(match: Match): Promise<void> {
    try {
      await supabase.from('matches').upsert(match);
    } catch (err) {
      console.error('Supabase saveMatch error:', err);
    }
  },

  async deleteMatch(matchId: string): Promise<void> {
    try {
      await supabase.from('matches').delete().eq('id', matchId);
    } catch (err) {
      console.error('Supabase deleteMatch error:', err);
    }
  },

  async saveCoupon(coupon: Coupon): Promise<void> {
    try {
      await supabase.from('coupons').upsert(coupon);
    } catch (err) {
      console.error('Supabase saveCoupon error:', err);
    }
  },

  async deleteCoupon(couponId: string): Promise<void> {
    try {
      await supabase.from('coupons').delete().eq('id', couponId);
    } catch (err) {
      console.error('Supabase deleteCoupon error:', err);
    }
  },

  async saveNotification(notif: AppNotification): Promise<void> {
    try {
      await supabase.from('notifications').upsert(notif);
    } catch (err) {
      console.error('Supabase saveNotification error:', err);
    }
  },

  async saveAllNotifications(notifs: AppNotification[]): Promise<void> {
    try {
      for (const n of notifs) {
        await supabase.from('notifications').upsert(n);
      }
    } catch (err) {
      console.error('Supabase saveAllNotifications error:', err);
    }
  },

  async clearNotifications(): Promise<void> {
    try {
      // Delete all notifications
      const { data } = await supabase.from('notifications').select('id');
      if (data && data.length > 0) {
        const ids = data.map((d: any) => d.id);
        await supabase.from('notifications').delete().in('id', ids);
      }
    } catch (err) {
      console.error('Supabase clearNotifications error:', err);
    }
  },

  async saveVipRequest(req: VipPaymentRequest): Promise<void> {
    try {
      await supabase.from('vip_requests').upsert(req);
    } catch (err) {
      console.error('Supabase saveVipRequest error:', err);
    }
  },

  async deleteVipRequest(reqId: string): Promise<void> {
    try {
      await supabase.from('vip_requests').delete().eq('id', reqId);
    } catch (err) {
      console.error('Supabase deleteVipRequest error:', err);
    }
  },

  async saveRegisteredUser(record: RegisteredUserRecord): Promise<void> {
    try {
      await supabase.from('users').upsert(record);
    } catch (err) {
      console.error('Supabase saveRegisteredUser error:', err);
    }
  },

  async deleteRegisteredUser(userId: string): Promise<void> {
    try {
      await supabase.from('users').delete().eq('id', userId);
    } catch (err) {
      console.error('Supabase deleteRegisteredUser error:', err);
    }
  },
};
