import React, { useEffect, useMemo, useState } from 'react';
import { ShieldCheck, Users, Star, Shield, ChevronRight } from 'lucide-react';
import { LineupPlayer, Match, MatchLineupsResponse } from '../types';
import { TeamLogo } from './TeamLogo';

interface MatchLineupsPitchProps {
  match: Match;
  lineupData?: MatchLineupsResponse | null;
  loading?: boolean;
  onOpenPlayer?: (player: LineupPlayer, clubName: string) => void;
  onOpenClub?: (clubName: string) => void;
}

const clientLineupsCache = new Map<string, MatchLineupsResponse>();

const POSITION_FULL_LABELS: Record<string, string> = {
  G: 'Gardien de but',
  DC: 'Défenseur central',
  DG: 'Arrière gauche',
  DD: 'Arrière droit',
  DEF: 'Défenseur',
  MDC: 'Milieu défensif',
  MC: 'Milieu central',
  MOC: 'Milieu offensif',
  MG: 'Milieu gauche',
  MD: 'Milieu droit',
  MIL: 'Milieu de terrain',
  AG: 'Ailier gauche',
  AD: 'Ailier droit',
  BU: 'Avant-centre',
  ATT: 'Attaquant',
  MJ: 'Meneur de jeu',
  AR: 'Arrière',
  AI: 'Ailier',
  AF: 'Ailier fort',
  P: 'Pivot',
};

export function extractEspnEventId(matchId: string): string {
  const m = matchId.match(/^auto_(?:exact_)?(\d+)_/);
  return m?.[1] || '';
}

export function getMatchLineupsCacheKey(match: Pick<Match, 'id' | 'team1' | 'team2' | 'sport'>): string {
  const eventId = extractEspnEventId(match.id);
  return `${eventId}|${match.team1}|${match.team2}|${match.sport}`;
}

export function getCachedMatchLineups(match: Pick<Match, 'id' | 'team1' | 'team2' | 'sport'>): MatchLineupsResponse | null {
  return clientLineupsCache.get(getMatchLineupsCacheKey(match)) || null;
}

export async function fetchMatchLineupsWithCache(
  match: Pick<Match, 'id' | 'team1' | 'team2' | 'league' | 'sport'>,
  signal?: AbortSignal
): Promise<MatchLineupsResponse | null> {
  const cacheKey = getMatchLineupsCacheKey(match);
  const cached = clientLineupsCache.get(cacheKey);
  if (cached) return cached;

  const eventId = extractEspnEventId(match.id);
  const params = new URLSearchParams({
    team1: match.team1,
    team2: match.team2,
    league: match.league || '',
    sport: match.sport || 'Football',
  });
  if (eventId) params.set('eventId', eventId);

  const res = await fetch(`/api/matches/lineups?${params.toString()}`, { signal });
  if (!res.ok) return null;
  const json = (await res.json()) as MatchLineupsResponse | null;
  if (!json || !json.ok) return null;
  clientLineupsCache.set(cacheKey, json);
  return json;
}

function getPlayerInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

function getFullPositionLabel(pos: string): string {
  const clean = pos.trim().toUpperCase();
  return POSITION_FULL_LABELS[clean] ? `${clean} · ${POSITION_FULL_LABELS[clean]}` : clean;
}

function computeRowTopPercent(
  slotRow: number,
  maxRowIndex: number,
  side: 'home' | 'away',
  sport: string
): number {
  const safeMax = Math.max(1, maxRowIndex);
  const progress = Math.min(1, Math.max(0, slotRow / safeMax));

  if (sport === 'Basketball') {
    if (side === 'home') {
      return 13 + progress * 27;
    }
    return 87 - progress * 27;
  }

  if (side === 'home') {
    return 8.5 + progress * 33.5;
  }
  return 91.5 - progress * 33.5;
}

interface PlayerPortraitProps {
  player: LineupPlayer;
  side: 'home' | 'away';
  sizeClass: string;
  selected?: boolean;
}

function PlayerPortrait({ player, side, sizeClass, selected }: PlayerPortraitProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [player.photoUrl, player.id]);

  const showImg = Boolean(player.photoUrl && !imgFailed);
  const ringClass = selected
    ? 'ring-2 ring-white border-white shadow-[0_0_16px_rgba(255,255,255,0.65)]'
    : side === 'home'
    ? 'border-[#38BDF8] shadow-md'
    : 'border-indigo-400 shadow-md';

  const fallbackBg =
    side === 'home'
      ? 'bg-gradient-to-br from-[#0284C7] to-[#38BDF8] text-white'
      : 'bg-gradient-to-br from-indigo-600 to-violet-900 text-white';

  return (
    <div
      className={`relative rounded-full overflow-hidden border-2 ${sizeClass} ${ringClass} ${
        showImg ? 'bg-zinc-900' : fallbackBg
      } ${player.subbedOutMinute ? 'opacity-75' : ''} flex items-center justify-center shrink-0 select-none`}
    >
      {showImg ? (
        <img
          src={player.photoUrl}
          alt={player.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <span className="text-[11px] font-black tracking-tight">
          {getPlayerInitials(player.name)}
        </span>
      )}
    </div>
  );
}

function PitchPlayerEventBadges({ player }: { player: LineupPlayer }) {
  const hasYellow = (player.yellowCards || 0) > 0;
  const hasRed = (player.redCards || 0) > 0;
  const hasGoal = (player.goals || 0) > 0 && (player.starter || Boolean(player.subbedInMinute));
  const hasSubOut = Boolean(player.subbedOutMinute);
  const hasSubIn = Boolean(player.subbedInMinute);
  const hasVar = Boolean(player.varInvolved);

  if (!hasYellow && !hasRed && !hasGoal && !hasSubOut && !hasSubIn && !hasVar) return null;

  return (
    <>
      {/* Top-left: Yellow / Red Cards or Goal */}
      {(hasYellow || hasRed || hasGoal) && (
        <div className="absolute -top-1.5 -left-2 flex items-center space-x-0.5 pointer-events-none">
          {hasGoal && (
            <span className="px-1 py-[1px] rounded-full bg-emerald-600 text-[8px] font-black text-white shadow border border-white/25 leading-none">
              ⚽{player.goals > 1 ? player.goals : ''}
            </span>
          )}
          {hasYellow && (
            <span
              title="Carton jaune"
              className="w-2.5 h-3.5 rounded-[2px] bg-amber-400 border border-black/40 shadow-sm inline-block"
            />
          )}
          {hasRed && (
            <span
              title="Carton rouge"
              className="w-2.5 h-3.5 rounded-[2px] bg-red-600 border border-white/30 shadow-sm inline-block"
            />
          )}
        </div>
      )}

      {/* Bottom-right: Substitution or VAR tag */}
      {(hasSubOut || hasSubIn || hasVar) && (
        <div className="absolute -bottom-1 -right-2 flex items-center space-x-0.5 pointer-events-none">
          {hasSubOut && (
            <span
              title={
                player.replacedByName
                  ? `Remplacé par ${player.replacedByName} (${player.subbedOutMinute})`
                  : `Sorti (${player.subbedOutMinute})`
              }
              className="px-1 py-[1px] rounded bg-red-950/95 border border-red-400/70 text-[8px] font-black text-red-300 leading-none tabular-nums"
            >
              ↓{player.subbedOutMinute === 'Sorti' ? '' : player.subbedOutMinute}
            </span>
          )}
          {hasSubIn && (
            <span
              title={
                player.replacesName
                  ? `Entré à la place de ${player.replacesName} (${player.subbedInMinute})`
                  : `Entré (${player.subbedInMinute})`
              }
              className="px-1 py-[1px] rounded bg-emerald-950/95 border border-emerald-400/70 text-[8px] font-black text-emerald-300 leading-none tabular-nums"
            >
              ↑{player.subbedInMinute === 'Entré' ? '' : player.subbedInMinute}
            </span>
          )}
          {hasVar && (
            <span className="px-1 py-[1px] rounded bg-sky-600 text-[7px] font-black text-white leading-none">
              VAR
            </span>
          )}
        </div>
      )}
    </>
  );
}

function VerticalTacticalFieldSvg({ sport }: { sport: string }) {
  if (sport === 'Basketball') {
    return (
      <svg
        viewBox="0 0 400 620"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none opacity-35"
        aria-hidden="true"
      >
        <rect x="16" y="16" width="368" height="588" rx="6" fill="none" stroke="white" strokeWidth="2" />
        <line x1="16" y1="310" x2="384" y2="310" stroke="white" strokeWidth="2" />
        <circle cx="200" cy="310" r="48" fill="none" stroke="white" strokeWidth="2" />
        <rect x="136" y="16" width="128" height="118" fill="none" stroke="white" strokeWidth="2" />
        <path d="M 48 16 L 48 92 A 152 152 0 0 0 352 92 L 352 16" fill="none" stroke="white" strokeWidth="2" />
        <rect x="136" y="486" width="128" height="118" fill="none" stroke="white" strokeWidth="2" />
        <path d="M 48 604 L 48 528 A 152 152 0 0 1 352 528 L 352 604" fill="none" stroke="white" strokeWidth="2" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 400 680"
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    >
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((band) => (
        <rect
          key={band}
          x="0"
          y={band * 68}
          width="400"
          height="68"
          fill={band % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)'}
        />
      ))}
      <g stroke="rgba(255,255,255,0.42)" strokeWidth="1.8" fill="none">
        <rect x="16" y="16" width="368" height="648" />
        <line x1="16" y1="340" x2="384" y2="340" />
        <circle cx="200" cy="340" r="50" />
        <circle cx="200" cy="340" r="3" fill="rgba(255,255,255,0.65)" />
        <rect x="92" y="16" width="216" height="96" />
        <rect x="144" y="16" width="112" height="36" />
        <circle cx="200" cy="82" r="2.5" fill="rgba(255,255,255,0.65)" />
        <path d="M 154 112 A 52 52 0 0 0 246 112" />
        <rect x="92" y="568" width="216" height="96" />
        <rect x="144" y="628" width="112" height="36" />
        <circle cx="200" cy="598" r="2.5" fill="rgba(255,255,255,0.65)" />
        <path d="M 154 568 A 52 52 0 0 1 246 568" />
        <path d="M 16 28 A 12 12 0 0 0 28 16" />
        <path d="M 372 16 A 12 12 0 0 0 384 28" />
        <path d="M 16 652 A 12 12 0 0 1 28 664" />
        <path d="M 372 664 A 12 12 0 0 1 384 652" />
      </g>
    </svg>
  );
}

export function MatchLineupsPitch({
  match,
  lineupData,
  loading: externalLoading,
  onOpenPlayer,
  onOpenClub,
}: MatchLineupsPitchProps) {
  const isControlled = lineupData !== undefined || externalLoading !== undefined;
  const cacheKey = getMatchLineupsCacheKey(match);

  const [internalData, setInternalData] = useState<MatchLineupsResponse | null>(
    () => clientLineupsCache.get(cacheKey) || null
  );
  const [internalLoading, setInternalLoading] = useState<boolean>(
    () => !clientLineupsCache.has(cacheKey)
  );
  const [selectedInfo, setSelectedInfo] = useState<{
    player: LineupPlayer;
    side: 'home' | 'away';
    teamName: string;
  } | null>(null);

  useEffect(() => {
    setSelectedInfo(null);
    if (isControlled) return;

    const cached = clientLineupsCache.get(cacheKey);
    if (cached) {
      setInternalData(cached);
      setInternalLoading(false);
      return;
    }

    const controller = new AbortController();
    setInternalLoading(true);

    fetchMatchLineupsWithCache(match, controller.signal)
      .then((json) => {
        if (json) setInternalData(json);
      })
      .catch(() => {
        // Handled cleanly via empty state
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setInternalLoading(false);
        }
      });

    return () => controller.abort();
  }, [cacheKey, isControlled, match]);

  const data = isControlled ? (lineupData ?? null) : internalData;
  const loading = isControlled ? Boolean(externalLoading) : internalLoading;

  const homeMaxRow = useMemo(() => {
    const rows = (data?.home.starters || []).map((p) => p.slotRow);
    return rows.length > 0 ? Math.max(...rows, 1) : 3;
  }, [data?.home.starters]);

  const awayMaxRow = useMemo(() => {
    const rows = (data?.away.starters || []).map((p) => p.slotRow);
    return rows.length > 0 ? Math.max(...rows, 1) : 3;
  }, [data?.away.starters]);

  const hasAnyLineup = Boolean(
    data && (data.home.starters.length > 0 || data.away.starters.length > 0)
  );

  const pitchColorClass =
    match.sport === 'Basketball'
      ? 'from-[#4E2F1A] via-[#5F381E] to-[#3B2212] border-amber-500/30'
      : 'from-[#0E542B] via-[#126636] to-[#0B4624] border-emerald-400/25';

  return (
    <section className="bg-[#121215] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center space-x-2">
          <Users size={16} className="text-[#38BDF8]" />
          <h3 className="text-sm font-bold text-white">Compositions &amp; Postes sur le Terrain</h3>
        </div>
        {data && hasAnyLineup && (
          <span className="inline-flex items-center space-x-1 text-[11px] font-semibold text-emerald-400">
            <ShieldCheck size={13} />
            <span>{data.sourceLabel}</span>
          </span>
        )}
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse">
          <div className="flex items-center justify-between px-1">
            <div className="h-4 w-32 bg-zinc-800 rounded" />
            <div className="h-4 w-24 bg-zinc-800 rounded" />
          </div>
          <div className="w-full h-[540px] sm:h-[620px] rounded-2xl bg-emerald-950/50 border border-white/10 flex items-center justify-center">
            <span className="text-xs text-zinc-400 font-medium">
              Vérification des joueurs exacts de chaque club...
            </span>
          </div>
        </div>
      ) : !hasAnyLineup ? (
        <div className="rounded-xl bg-zinc-900/80 border border-white/[0.06] p-5 text-center space-y-1">
          <p className="text-xs font-semibold text-zinc-300">
            Compositions détaillées non encore publiées pour cette affiche.
          </p>
          <p className="text-[11px] text-zinc-500">
            Les titulaires officiels, remplaçants, cartons et points s&apos;affichent uniquement lorsqu&apos;ils sont vérifiés pour ces clubs exacts.
          </p>
        </div>
      ) : (
        <>
          {/* Home Team Bar (Top of Pitch) */}
          <div className="flex items-center justify-between gap-3 px-1">
            <button
              type="button"
              onClick={() => onOpenClub?.(data!.home.teamName)}
              className="flex items-center space-x-2.5 min-w-0 hover:opacity-85 transition-opacity text-left group"
              title={`Ouvrir la Page Club de ${data!.home.teamName}`}
            >
              <TeamLogo teamName={data!.home.teamName} size="w-6 h-6" />
              <span className="text-xs sm:text-sm font-bold text-white truncate group-hover:text-[#38BDF8]">
                {data!.home.teamName}
              </span>
              {onOpenClub && (
                <Shield size={12} className="text-[#38BDF8] shrink-0 opacity-75 group-hover:opacity-100" />
              )}
            </button>
            <div className="flex items-center space-x-2 shrink-0 text-xs">
              <span className="text-zinc-400">
                {data!.home.isOfficialMatchLineup
                  ? 'Feuille officielle'
                  : data!.home.starters.length > 0
                  ? 'XI du club'
                  : 'En attente'}
              </span>
              {data!.home.starters.length > 0 && (
                <span className="font-black text-[#38BDF8] tabular-nums">
                  {data!.home.formation}
                </span>
              )}
            </div>
          </div>

          {/* Drawn Vertical Tactical Pitch */}
          <div
            className={`relative w-full h-[580px] sm:h-[680px] rounded-2xl overflow-hidden border bg-gradient-to-b ${pitchColorClass} shadow-inner`}
          >
            <VerticalTacticalFieldSvg sport={match.sport} />

            {data!.home.starters.length === 0 && (
              <div className="absolute top-[22%] left-1/2 -translate-x-1/2 -translate-y-1/2 px-3 py-1.5 rounded-xl bg-black/70 border border-white/10 text-[11px] text-zinc-300 font-medium text-center">
                XI de {data!.home.teamName} en attente de confirmation
              </div>
            )}

            {data!.away.starters.length === 0 && (
              <div className="absolute top-[78%] left-1/2 -translate-x-1/2 -translate-y-1/2 px-3 py-1.5 rounded-xl bg-black/70 border border-white/10 text-[11px] text-zinc-300 font-medium text-center">
                XI de {data!.away.teamName} en attente de confirmation
              </div>
            )}

            {/* Home Players (Top Half) */}
            {data!.home.starters.map((player) => {
              const topPct = computeRowTopPercent(player.slotRow, homeMaxRow, 'home', match.sport);
              const leftPct = Math.min(91, Math.max(9, player.slotCol));
              const isSelected =
                selectedInfo?.player.id === player.id && selectedInfo.side === 'home';

              return (
                <button
                  key={`home_${player.id}_${player.position}`}
                  type="button"
                  onClick={() =>
                    setSelectedInfo({
                      player,
                      side: 'home',
                      teamName: data!.home.teamName,
                    })
                  }
                  style={{ top: `${topPct}%`, left: `${leftPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-10 min-w-[46px] min-h-[46px] flex flex-col items-center group focus:outline-none"
                  title={`${player.name} (${player.position}) · ${player.points} pts`}
                >
                  <div className="relative">
                    <PlayerPortrait
                      player={player}
                      side="home"
                      sizeClass="w-9 h-9 sm:w-11 sm:h-11"
                      selected={isSelected}
                    />
                    <PitchPlayerEventBadges player={player} />
                    <span className="absolute -top-1 -right-2 px-1 py-[1px] rounded bg-zinc-950/90 border border-[#38BDF8]/70 text-[9px] font-black text-[#7DD3FC] tabular-nums leading-none">
                      {player.points}
                    </span>
                    <span className="absolute -bottom-1 -left-1.5 px-1 py-[1px] rounded bg-black/90 border border-white/20 text-[8px] font-bold text-zinc-200 tabular-nums leading-none">
                      {player.jersey}
                    </span>
                  </div>
                  <div className="mt-1 px-1.5 py-[2px] rounded bg-black/75 backdrop-blur-sm max-w-[76px] sm:max-w-[94px] text-center">
                    <p className="text-[9px] sm:text-[10px] font-bold text-white truncate leading-tight">
                      {player.shortName}
                    </p>
                    <p className="text-[8px] font-semibold text-emerald-300 leading-none">
                      {player.position} · {player.rating.toFixed(1)}
                    </p>
                  </div>
                </button>
              );
            })}

            {/* Away Players (Bottom Half) */}
            {data!.away.starters.map((player) => {
              const topPct = computeRowTopPercent(player.slotRow, awayMaxRow, 'away', match.sport);
              const leftPct = Math.min(91, Math.max(9, 100 - player.slotCol));
              const isSelected =
                selectedInfo?.player.id === player.id && selectedInfo.side === 'away';

              return (
                <button
                  key={`away_${player.id}_${player.position}`}
                  type="button"
                  onClick={() =>
                    setSelectedInfo({
                      player,
                      side: 'away',
                      teamName: data!.away.teamName,
                    })
                  }
                  style={{ top: `${topPct}%`, left: `${leftPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-10 min-w-[46px] min-h-[46px] flex flex-col items-center group focus:outline-none"
                  title={`${player.name} (${player.position}) · ${player.points} pts`}
                >
                  <div className="relative">
                    <PlayerPortrait
                      player={player}
                      side="away"
                      sizeClass="w-9 h-9 sm:w-11 sm:h-11"
                      selected={isSelected}
                    />
                    <PitchPlayerEventBadges player={player} />
                    <span className="absolute -top-1 -right-2 px-1 py-[1px] rounded bg-zinc-950/90 border border-indigo-400/70 text-[9px] font-black text-indigo-300 tabular-nums leading-none">
                      {player.points}
                    </span>
                    <span className="absolute -bottom-1 -left-1.5 px-1 py-[1px] rounded bg-black/90 border border-white/20 text-[8px] font-bold text-zinc-200 tabular-nums leading-none">
                      {player.jersey}
                    </span>
                  </div>
                  <div className="mt-1 px-1.5 py-[2px] rounded bg-black/75 backdrop-blur-sm max-w-[76px] sm:max-w-[94px] text-center">
                    <p className="text-[9px] sm:text-[10px] font-bold text-white truncate leading-tight">
                      {player.shortName}
                    </p>
                    <p className="text-[8px] font-semibold text-indigo-300 leading-none">
                      {player.position} · {player.rating.toFixed(1)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Away Team Bar (Bottom of Pitch) */}
          <div className="flex items-center justify-between gap-3 px-1">
            <button
              type="button"
              onClick={() => onOpenClub?.(data!.away.teamName)}
              className="flex items-center space-x-2.5 min-w-0 hover:opacity-85 transition-opacity text-left group"
              title={`Ouvrir la Page Club de ${data!.away.teamName}`}
            >
              <TeamLogo teamName={data!.away.teamName} size="w-6 h-6" />
              <span className="text-xs sm:text-sm font-bold text-white truncate group-hover:text-indigo-300">
                {data!.away.teamName}
              </span>
              {onOpenClub && (
                <Shield size={12} className="text-indigo-400 shrink-0 opacity-75 group-hover:opacity-100" />
              )}
            </button>
            <div className="flex items-center space-x-2 shrink-0 text-xs">
              <span className="text-zinc-400">
                {data!.away.isOfficialMatchLineup
                  ? 'Feuille officielle'
                  : data!.away.starters.length > 0
                  ? 'XI du club'
                  : 'En attente'}
              </span>
              {data!.away.starters.length > 0 && (
                <span className="font-black text-indigo-400 tabular-nums">
                  {data!.away.formation}
                </span>
              )}
            </div>
          </div>

          {/* Selected Player Details Strip */}
          {selectedInfo ? (
            <div className="bg-zinc-900/90 border border-white/10 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center space-x-3 min-w-0">
                  <PlayerPortrait
                    player={selectedInfo.player}
                    side={selectedInfo.side}
                    sizeClass="w-12 h-12 sm:w-14 sm:h-14"
                    selected
                  />
                  <div className="min-w-0">
                    <p className="text-sm sm:text-base font-extrabold text-white truncate">
                      {selectedInfo.player.name}
                    </p>
                    <p className="text-xs text-zinc-400 truncate">
                      {selectedInfo.teamName} · Nº{selectedInfo.player.jersey} ·{' '}
                      <span className="text-zinc-200 font-semibold">
                        {getFullPositionLabel(selectedInfo.player.position)}
                      </span>
                    </p>
                    {(selectedInfo.player.subbedOutMinute ||
                      selectedInfo.player.subbedInMinute ||
                      (selectedInfo.player.yellowCards || 0) > 0 ||
                      (selectedInfo.player.redCards || 0) > 0 ||
                      selectedInfo.player.varInvolved) && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[10px] font-bold">
                        {(selectedInfo.player.yellowCards || 0) > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300">
                            🟨 Carton jaune
                          </span>
                        )}
                        {(selectedInfo.player.redCards || 0) > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-red-600/25 border border-red-500/60 text-red-300">
                            🟥 Carton rouge
                          </span>
                        )}
                        {selectedInfo.player.subbedOutMinute && (
                          <span className="px-1.5 py-0.5 rounded bg-red-950/60 border border-red-400/40 text-red-200">
                            ⬇️ Sorti ({selectedInfo.player.subbedOutMinute})
                            {selectedInfo.player.replacedByName
                              ? ` · ⇄ ${selectedInfo.player.replacedByName}`
                              : ''}
                          </span>
                        )}
                        {selectedInfo.player.subbedInMinute && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-950/60 border border-emerald-400/40 text-emerald-200">
                            ⬆️ Entré ({selectedInfo.player.subbedInMinute})
                            {selectedInfo.player.replacesName
                              ? ` · remplace ${selectedInfo.player.replacesName}`
                              : ''}
                          </span>
                        )}
                        {selectedInfo.player.varInvolved && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-sky-300">
                            VAR
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-base sm:text-lg font-black text-[#38BDF8] tabular-nums">
                    {selectedInfo.player.points} pts
                  </div>
                  <div className="text-[11px] font-bold text-emerald-400 tabular-nums">
                    Note {selectedInfo.player.rating.toFixed(1)}/10
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 pt-1 text-center text-xs border-t border-white/[0.06]">
                <div className="py-1.5">
                  <span className="text-[11px] text-zinc-400 block">Matchs</span>
                  <span className="font-bold text-white tabular-nums">
                    {selectedInfo.player.appearances}
                  </span>
                </div>
                <div className="py-1.5">
                  <span className="text-[11px] text-zinc-400 block">
                    {match.sport === 'Basketball' ? 'Pts/Tot' : 'Buts'}
                  </span>
                  <span className="font-bold text-white tabular-nums">
                    {selectedInfo.player.goals}
                  </span>
                </div>
                <div className="py-1.5">
                  <span className="text-[11px] text-zinc-400 block">Passes D.</span>
                  <span className="font-bold text-white tabular-nums">
                    {selectedInfo.player.assists}
                  </span>
                </div>
                <div className="py-1.5">
                  <span className="text-[11px] text-zinc-400 block">
                    {selectedInfo.player.roleGroup === 'GK' ? 'Arrêts' : 'Statut'}
                  </span>
                  <span className="font-bold text-white tabular-nums">
                    {selectedInfo.player.roleGroup === 'GK'
                      ? selectedInfo.player.saves ?? 0
                      : selectedInfo.player.subbedOutMinute
                      ? 'Remplacé'
                      : selectedInfo.player.starter
                      ? 'Titulaire'
                      : selectedInfo.player.subbedInMinute
                      ? 'Entré'
                      : 'Banc'}
                  </span>
                </div>
              </div>

              {onOpenPlayer && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenPlayer(selectedInfo.player, selectedInfo.teamName)}
                    className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-xs font-black inline-flex items-center justify-center space-x-1.5 shadow-lg hover:brightness-105 transition-all"
                  >
                    <Star size={14} className="fill-slate-950" />
                    <span>Voir Carte FIFA &amp; Noter</span>
                    <ChevronRight size={14} />
                  </button>
                  {onOpenClub && (
                    <button
                      type="button"
                      onClick={() => onOpenClub(selectedInfo.teamName)}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold inline-flex items-center space-x-1.5"
                    >
                      <Shield size={13} className="text-[#38BDF8]" />
                      <span>Page Club</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <p className="text-[11px] text-zinc-400 text-center">
              Touchez un joueur sur le terrain ou sur le banc pour voir ses points, cartons, remplacements et détails.
            </p>
          )}

          {/* Substitutes Bench */}
          {(data!.home.substitutes.length > 0 || data!.away.substitutes.length > 0) && (
            <div className="border-t border-white/[0.08] pt-4 space-y-3">
              <h4 className="text-xs font-bold text-zinc-300 uppercase tracking-wider">
                Remplaçants
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { team: data!.home, side: 'home' as const },
                  { team: data!.away, side: 'away' as const },
                ].map(({ team, side }) => (
                  <div key={`${side}_${team.teamName}`} className="space-y-2">
                    <div className="flex items-center space-x-2 text-xs font-semibold text-zinc-300">
                      <TeamLogo teamName={team.teamName} size="w-4 h-4" />
                      <span className="truncate">{team.teamName}</span>
                    </div>
                    {team.substitutes.length === 0 ? (
                      <p className="text-[11px] text-zinc-500">Aucun remplaçant listé</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {team.substitutes.slice(0, 8).map((sub) => (
                          <button
                            key={`sub_${side}_${sub.id}_${sub.name}`}
                            type="button"
                            onClick={() =>
                              setSelectedInfo({
                                player: sub,
                                side,
                                teamName: team.teamName,
                              })
                            }
                            className={`min-h-[44px] flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                              sub.subbedInMinute
                                ? 'bg-emerald-950/35 hover:bg-emerald-900/40 border-emerald-500/35'
                                : 'bg-zinc-900/70 hover:bg-zinc-800/80 border-white/[0.05]'
                            }`}
                          >
                            <div className="flex items-center space-x-2 min-w-0">
                              <div className="relative shrink-0">
                                <PlayerPortrait
                                  player={sub}
                                  side={side}
                                  sizeClass="w-7 h-7"
                                  selected={
                                    selectedInfo?.player.id === sub.id &&
                                    selectedInfo.side === side
                                  }
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="text-[11px] font-semibold text-white truncate flex items-center space-x-1">
                                  <span className="truncate">{sub.shortName}</span>
                                  {(sub.yellowCards || 0) > 0 && (
                                    <span className="inline-block w-1.5 h-2.5 rounded-[1px] bg-amber-400 shrink-0" />
                                  )}
                                  {(sub.redCards || 0) > 0 && (
                                    <span className="inline-block w-1.5 h-2.5 rounded-[1px] bg-red-500 shrink-0" />
                                  )}
                                </p>
                                <p className="text-[10px] text-zinc-400 tabular-nums truncate">
                                  #{sub.jersey} · {sub.position}
                                  {sub.subbedInMinute
                                    ? ` · ↑${sub.subbedInMinute === 'Entré' ? 'Entré' : sub.subbedInMinute}`
                                    : ''}
                                </p>
                              </div>
                            </div>
                            <span className="text-[11px] font-bold text-[#7DD3FC] tabular-nums shrink-0">
                              {sub.points} pts
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
