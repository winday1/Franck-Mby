import { Match, UserProfile } from '../types';

export function isDemoAccount(user: UserProfile): boolean {
  if (user.isDemo) return true;
  const normalizedName = (user.name || '').trim().toLowerCase();
  const normalizedPhone = (user.whatsapp || '').replace(/\s+/g, '');

  return (
    normalizedName === 'utilisateur démo' ||
    normalizedName === 'utilisateur demo' ||
    normalizedName === 'démo' ||
    normalizedName === 'demo' ||
    normalizedName === 'compte démo' ||
    normalizedName === 'compte demo' ||
    normalizedPhone === '+243000000000'
  );
}

export function getLocalTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isMatchValidatedOrPast(match: Match, todayStr = getLocalTodayKey()): boolean {
  return match.status === 'won' || match.status === 'lost' || match.date < todayStr;
}

export function getDemoUnlockedMatchIds(
  matches: Match[],
  todayStr = getLocalTodayKey()
): Set<string> {
  const unlocked = new Set<string>();
  const activeNonVip = matches.filter(
    (m) => !isMatchValidatedOrPast(m, todayStr) && !m.isVip
  );
  const todayPending = activeNonVip.filter((m) => m.date === todayStr);
  const futurePending = activeNonVip.filter((m) => m.date > todayStr);
  const ordered = [...todayPending, ...futurePending];

  for (const m of ordered) {
    if (unlocked.size >= 2) break;
    unlocked.add(m.id);
  }
  return unlocked;
}

export function isMatchDemoLocked(
  match: Match,
  isDemo: boolean,
  unlockedIds: Set<string>,
  todayStr = getLocalTodayKey()
): boolean {
  if (!isDemo) return false;
  if (isMatchValidatedOrPast(match, todayStr)) return false;
  if (match.isVip) return true;
  return !unlockedIds.has(match.id);
}
