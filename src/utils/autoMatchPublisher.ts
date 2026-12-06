import { Coupon, Match, isExactScoreMatch } from '../types';

interface AutoSyncApiResponse {
  ok: boolean;
  matches?: Match[];
  coupons?: Coupon[];
  generatedAt?: string;
  source?: string;
  error?: string;
}

export interface AutoSyncDiffResult {
  toUpsert: Match[];
  couponsToUpsert: Coupon[];
  addedCount: number;
  updatedCount: number;
  settledCount: number;
  addedCouponsCount: number;
  source: string;
}

const LOCAL_DELETED_AUTO_KEY = 'winday_deleted_auto_ids_v1';

export function loadLocalDeletedAutoIds(): string[] {
  try {
    const raw = localStorage.getItem(LOCAL_DELETED_AUTO_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function saveLocalDeletedAutoIds(ids: string[]): void {
  try {
    localStorage.setItem(LOCAL_DELETED_AUTO_KEY, JSON.stringify(Array.from(new Set(ids)).slice(-300)));
  } catch {
    // ignore storage errors
  }
}

function normalizeTeamKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(fc|cf|sc|ac|as|us|ss|rc|cd|ud|sd|afc|rb)\b/g, ' ')
    .replace(/[^a-z0-9]/g, '');
}

function makeFixtureSignature(
  m: Pick<Match, 'date' | 'team1' | 'team2' | 'prediction' | 'isExactScore' | 'isPreMatch' | 'score'>
): string {
  const exactTag = isExactScoreMatch(m as Match) ? 'exact' : 'main';
  return `${m.date}|${normalizeTeamKey(m.team1)}|${normalizeTeamKey(m.team2)}|${exactTag}`;
}

export async function fetchAndComputeAutoMatchUpdates(
  existingMatches: Match[],
  existingCoupons: Coupon[],
  deletedAutoIds: string[]
): Promise<AutoSyncDiffResult> {
  const tzOffset = new Date().getTimezoneOffset();
  const res = await fetch(`/api/matches/auto-sync?tzOffset=${encodeURIComponent(String(tzOffset))}`);
  if (!res.ok) {
    throw new Error(`Erreur serveur (${res.status})`);
  }
  const data = (await res.json()) as AutoSyncApiResponse;
  if (!data.ok || !Array.isArray(data.matches)) {
    throw new Error(data.error || 'Flux auto indisponible');
  }

  const deletedSet = new Set(deletedAutoIds);
  const existingById = new Map(existingMatches.map((m) => [m.id, m]));
  const manualSignatures = new Set(
    existingMatches
      .filter((m) => !m.isAuto && !m.id.startsWith('auto_'))
      .map((m) => makeFixtureSignature(m))
  );

  const toUpsert: Match[] = [];
  let addedCount = 0;
  let updatedCount = 0;
  let settledCount = 0;

  for (const incoming of data.matches) {
    if (deletedSet.has(incoming.id)) continue;

    const existing = existingById.get(incoming.id);
    if (!existing) {
      // Do not duplicate a match already added manually by Admin for that day
      if (manualSignatures.has(makeFixtureSignature(incoming))) {
        continue;
      }
      toUpsert.push(incoming);
      addedCount++;
      continue;
    }

    // Preserve any match manually edited by Admin
    if (existing.adminEdited) {
      continue;
    }

    // Only update pending matches when status/live/score/time changes cleanly
    if (existing.status === 'pending') {
      const becameSettled = incoming.status === 'won' || incoming.status === 'lost';
      const changedLive = Boolean(existing.isLive) !== Boolean(incoming.isLive);
      const changedScore =
        (incoming.isLive || becameSettled) && existing.score !== incoming.score;
      const changedAnalysis =
        !existing.analysisNote && Boolean(incoming.analysisNote);

      if (becameSettled || changedLive || changedScore || changedAnalysis) {
        const merged: Match = {
          ...existing,
          date: incoming.date,
          time: incoming.time,
          isLive: incoming.isLive,
          isPreMatch: incoming.isPreMatch,
          score: incoming.isLive || becameSettled ? incoming.score : existing.score,
          status: incoming.status,
          resolvedDate: becameSettled ? incoming.resolvedDate : existing.resolvedDate,
          resolvedTime: becameSettled ? incoming.resolvedTime : existing.resolvedTime,
          analysisNote: incoming.analysisNote || existing.analysisNote,
        };
        toUpsert.push(merged);
        updatedCount++;
        if (becameSettled) settledCount++;
      }
    }
  }

  // Build updated map of all latest matches so auto-coupons embed live/settled match state
  const latestMatchMap = new Map<string, Match>(existingMatches.map((m) => [m.id, m]));
  for (const m of toUpsert) {
    latestMatchMap.set(m.id, m);
  }

  const couponsToUpsert: Coupon[] = [];
  let addedCouponsCount = 0;
  const existingCouponsById = new Map(existingCoupons.map((c) => [c.id, c]));
  const incomingCoupons = Array.isArray(data.coupons) ? data.coupons : [];

  for (const incomingCoupon of incomingCoupons) {
    if (deletedSet.has(incomingCoupon.id)) continue;

    const syncedMatches = incomingCoupon.matches.map(
      (cm) => latestMatchMap.get(cm.id) || cm
    );

    const existingCoupon = existingCouponsById.get(incomingCoupon.id);
    if (!existingCoupon) {
      couponsToUpsert.push({
        ...incomingCoupon,
        matches: syncedMatches,
        isAuto: true,
      });
      addedCouponsCount++;
      continue;
    }

    // Refresh embedded match states on existing auto-coupons if any embedded match updated
    let anyChanged = false;
    const refreshedMatches = existingCoupon.matches.map((cm) => {
      const latest = latestMatchMap.get(cm.id);
      if (
        latest &&
        (latest.status !== cm.status ||
          latest.score !== cm.score ||
          Boolean(latest.isLive) !== Boolean(cm.isLive))
      ) {
        anyChanged = true;
        return latest;
      }
      return cm;
    });

    if (anyChanged) {
      couponsToUpsert.push({
        ...existingCoupon,
        matches: refreshedMatches,
      });
    }
  }

  return {
    toUpsert,
    couponsToUpsert,
    addedCount,
    updatedCount,
    settledCount,
    addedCouponsCount,
    source: data.source || 'WeScore Live',
  };
}
