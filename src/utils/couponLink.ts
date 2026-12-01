import { Coupon } from '../types';

function toBase64Url(str: string): string {
  const utf8Bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < utf8Bytes.length; i++) {
    binary += String.fromCharCode(utf8Bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(base64Url: string): string {
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function buildCouponShareUrl(coupon: Coupon): string {
  const payload = toBase64Url(JSON.stringify(coupon));
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/?coupon=${encodeURIComponent(coupon.id)}&c=${payload}`;
}

export function parseSharedCouponFromUrl(localCoupons: Coupon[]): Coupon | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const couponId = params.get('coupon');
  const encoded = params.get('c');

  if (!couponId && !encoded) return null;

  if (couponId) {
    const found = localCoupons.find((c) => c.id === couponId);
    if (found) return found;
  }

  if (encoded) {
    try {
      const json = fromBase64Url(encoded);
      const parsed = JSON.parse(json) as Coupon;
      if (parsed && parsed.id && parsed.title && Array.isArray(parsed.matches)) {
        return parsed;
      }
    } catch (err) {
      console.error('Failed to decode shared coupon URL:', err);
    }
  }

  return null;
}

export function clearCouponUrlParams(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  url.searchParams.delete('coupon');
  url.searchParams.delete('c');
  window.history.replaceState({}, '', url.toString());
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.vibrate) {
    navigator.vibrate(50);
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
