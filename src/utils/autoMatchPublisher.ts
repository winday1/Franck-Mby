import { Match, isExactScoreMatch } from '../types';

interface AutoSyncApiResponse {
  ok: boolean;
  matches?: Match[];
  generatedAt?: string;
  source?: string;
  error?: string;
}

export interface AutoSyncDiffResult {
  toUpsert: Match[];
  addedCount: number;
  updatedCount: number;
  settledCount: number;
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

function makeFixtureSignature(m: Pick<Match, 'date' | 'team1' | 'team2' | 'prediction' | 'isExactScore' | 'isPreMatch' | 'score'>): string {
  const exactTag = isExactScoreMatch(m as Match) ? 'exact' : 'main';
  return `${m.date}|${normalizeTeamKey(m.team1)}|${normalizeTeamKey(m.team2)}|${exactTag}`;
}

export async function fetchAndComputeAutoMatchUpdates(
  existingMatches: Match[],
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
          besoccerUrl: incoming.besoccerUrl || existing.besoccerUrl,
        };
        toUpsert.push(merged);
        updatedCount++;
        if (becameSettled) settledCount++;
      }
    }
  }

  return {
    toUpsert,
    addedCount,
    updatedCount,
    settledCount,
    source: data.source || 'BeSoccer',
  };
}
