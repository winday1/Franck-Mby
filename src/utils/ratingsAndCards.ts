import {
  ClubRatingVote,
  ClubSubscription,
  PlayerRatingVote,
  PlayerVotePhase,
} from '../types';

export function normalizeEntityKey(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

export function buildDeterministicPlayerVoteId(
  phase: PlayerVotePhase,
  matchId: string,
  playerName: string,
  userKey: string
): string {
  return `pvote_${phase}_${normalizeEntityKey(matchId)}_${normalizeEntityKey(playerName)}_${normalizeEntityKey(userKey || 'anon')}`;
}

export function buildDeterministicClubVoteId(
  clubName: string,
  userKey: string,
  matchId?: string
): string {
  const scope = matchId ? normalizeEntityKey(matchId) : 'general';
  return `cvote_${scope}_${normalizeEntityKey(clubName)}_${normalizeEntityKey(userKey || 'anon')}`;
}

export function buildClubSubscriptionId(clubName: string, userKey: string): string {
  return `csub_${normalizeEntityKey(clubName)}_${normalizeEntityKey(userKey || 'anon')}`;
}

export function buildVerifiedReplyId(matchId: string, playerName: string): string {
  return `preply_${normalizeEntityKey(matchId)}_${normalizeEntityKey(playerName)}`;
}

export function extractMatchClockMinute(clockStr?: string): number {
  if (!clockStr) return 0;
  const low = clockStr.toLowerCase();
  if (low.includes('half') || low.includes('mi-temps') || low === 'ht') return 45;
  if (low.includes('fin') || low === 'ft') return 90;
  const match = clockStr.match(/(\d{1,3})/);
  return match ? parseInt(match[1], 10) || 0 : 0;
}

export interface PlayerAggregatedStats {
  wescoreNote: number | null; // null if 0 votes yet
  displayNote: number; // wescoreNote ?? fallbackRating
  totalFans: number;
  verdictCount: number;
  liveCount: number;
  preCount: number;
  evolutionDelta: number | null; // e.g. +0.4 or -0.2
  techniqueAvg: number;
  mentalAvg: number;
  impactAvg: number;
  preExpectationAvg: number | null;
  votes: PlayerRatingVote[];
}

export function computePlayerAggregatedStats(
  playerName: string,
  allVotes: PlayerRatingVote[],
  fallbackRating = 7.0
): PlayerAggregatedStats {
  const pKey = normalizeEntityKey(playerName);
  const votes = allVotes
    .filter((v) => v.playerKey === pKey || normalizeEntityKey(v.playerName) === pKey)
    .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));

  const verdictVotes = votes.filter((v) => v.phase === 'verdict');
  const liveVotes = votes.filter((v) => v.phase === 'live60');
  const preVotes = votes.filter((v) => v.phase === 'pre');

  // Official fan rating uses verdict + live votes (verdict weighted 1.2x if mixed, or pure verdict when verdicts exist)
  const officialPool = verdictVotes.length > 0 ? verdictVotes : liveVotes;

  // Deduplicate fan count by userId across match verdicts/live
  const uniqueFanIds = new Set(votes.map((v) => `${v.userId.toLowerCase()}::${v.matchId}`));
  const totalFans = uniqueFanIds.size;

  let wescoreNote: number | null = null;
  if (officialPool.length > 0) {
    const sum = officialPool.reduce((acc, v) => acc + v.overallScore, 0);
    wescoreNote = Number((sum / officialPool.length).toFixed(1));
  } else if (preVotes.length > 0) {
    const sum = preVotes.reduce((acc, v) => acc + v.overallScore, 0);
    wescoreNote = Number((sum / preVotes.length).toFixed(1));
  }

  const displayNote = wescoreNote ?? Number(fallbackRating.toFixed(1));

  // Sub-axis averages from verdict votes (or officialPool fallback)
  const axisSource = verdictVotes.filter(
    (v) =>
      typeof v.techniqueScore === 'number' &&
      typeof v.mentalScore === 'number' &&
      typeof v.impactScore === 'number'
  );

  const avgOf = (getter: (v: PlayerRatingVote) => number, defVal: number) => {
    if (axisSource.length === 0) return Number(defVal.toFixed(1));
    const total = axisSource.reduce((acc, v) => acc + getter(v), 0);
    return Number((total / axisSource.length).toFixed(1));
  };

  const techniqueAvg = avgOf((v) => v.techniqueScore ?? v.overallScore, displayNote);
  const mentalAvg = avgOf((v) => v.mentalScore ?? v.overallScore, Math.max(5, displayNote - 0.2));
  const impactAvg = avgOf((v) => v.impactScore ?? v.overallScore, displayNote);

  // Evolution vs previous match rated by fans
  let evolutionDelta: number | null = null;
  const byMatchMap = new Map<string, { latestMs: number; scores: number[] }>();
  for (const v of officialPool) {
    const entry = byMatchMap.get(v.matchId) || { latestMs: 0, scores: [] };
    entry.latestMs = Math.max(entry.latestMs, v.createdAtMs || 0);
    entry.scores.push(v.overallScore);
    byMatchMap.set(v.matchId, entry);
  }
  const matchAverages = Array.from(byMatchMap.values())
    .sort((a, b) => b.latestMs - a.latestMs)
    .map((m) => m.scores.reduce((acc, s) => acc + s, 0) / m.scores.length);

  if (matchAverages.length >= 2) {
    evolutionDelta = Number((matchAverages[0] - matchAverages[1]).toFixed(1));
  }

  const preExpectationAvg =
    preVotes.length > 0
      ? Number((preVotes.reduce((acc, v) => acc + v.overallScore, 0) / preVotes.length).toFixed(1))
      : null;

  return {
    wescoreNote,
    displayNote,
    totalFans,
    verdictCount: verdictVotes.length,
    liveCount: liveVotes.length,
    preCount: preVotes.length,
    evolutionDelta,
    techniqueAvg,
    mentalAvg,
    impactAvg,
    preExpectationAvg,
    votes,
  };
}

export interface ClubAggregatedStats {
  overallAvg: number | null;
  ambianceAvg: number | null;
  attackAvg: number | null;
  defenseAvg: number | null;
  coachAvg: number | null;
  totalVotes: number;
  subscriberCount: number;
  votes: ClubRatingVote[];
}

export function computeClubAggregatedStats(
  clubName: string,
  allVotes: ClubRatingVote[],
  allSubs: ClubSubscription[]
): ClubAggregatedStats {
  const cKey = normalizeEntityKey(clubName);
  const votes = allVotes
    .filter((v) => v.clubKey === cKey || normalizeEntityKey(v.clubName) === cKey)
    .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));

  const subs = allSubs.filter(
    (s) => s.clubKey === cKey || normalizeEntityKey(s.clubName) === cKey
  );

  const avg = (getter: (v: ClubRatingVote) => number) => {
    if (votes.length === 0) return null;
    return Number((votes.reduce((acc, v) => acc + getter(v), 0) / votes.length).toFixed(1));
  };

  return {
    overallAvg: avg((v) => v.overallScore),
    ambianceAvg: avg((v) => v.ambianceScore),
    attackAvg: avg((v) => v.attackScore),
    defenseAvg: avg((v) => v.defenseScore),
    coachAvg: avg((v) => v.coachScore),
    totalVotes: votes.length,
    subscriberCount: subs.length,
    votes,
  };
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 3500);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function renderSuperWeScoreStoryDataUrl(params: {
  playerName: string;
  clubName: string;
  position?: string;
  jersey?: string;
  note: number;
  totalFans: number;
  evolutionDelta: number | null;
  techniqueAvg: number;
  mentalAvg: number;
  impactAvg: number;
  photoUrl?: string;
  isMotm?: boolean;
  isVerifiedPlayer?: boolean;
}): Promise<string> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#071426');
  bg.addColorStop(0.45, '#0F294A');
  bg.addColorStop(1, '#050A14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Accent radial glow
  const glow = ctx.createRadialGradient(W / 2, 420, 40, W / 2, 420, 520);
  glow.addColorStop(0, 'rgba(56, 189, 248, 0.35)');
  glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Outer Gold / Sky Card Frame
  drawRoundedRect(ctx, 48, 48, W - 96, H - 96, 48);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Top WeScore brand + logo
  const logoImg = await loadImageSafe('/assets/aistudio/Image_December_06__2026_-_10_28AM_6a71b173');
  if (logoImg) {
    ctx.save();
    drawRoundedRect(ctx, 96, 92, 72, 72, 18);
    ctx.clip();
    ctx.drawImage(logoImg, 96, 92, 72, 72);
    ctx.restore();
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 42px system-ui, -apple-system, sans-serif';
  ctx.fillText('WeScore', logoImg ? 188 : 96, 142);

  // Super WeScore Pill
  drawRoundedRect(ctx, W - 410, 96, 314, 58, 29);
  ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
  ctx.fill();
  ctx.strokeStyle = '#FBBF24';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#FDE68A';
  ctx.font = '800 24px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    params.isMotm ? '★ HOMME DU MATCH' : '★ SUPER WESCORE',
    W - 253,
    134
  );

  // Player Portrait Circle
  const cx = W / 2;
  const cy = 370;
  const radius = 148;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 10, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
  ctx.fill();
  ctx.strokeStyle = '#FBBF24';
  ctx.lineWidth = 6;
  ctx.stroke();

  const photoImg = params.photoUrl ? await loadImageSafe(params.photoUrl) : null;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  if (photoImg) {
    ctx.drawImage(photoImg, cx - radius, cy - radius, radius * 2, radius * 2);
  } else {
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    const initials = params.playerName
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0] || '')
      .join('')
      .toUpperCase();
    ctx.fillStyle = '#38BDF8';
    ctx.font = '900 92px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(initials || 'WS', cx, cy + 32);
  }
  ctx.restore();

  // Player Name + Club + Jersey/Pos
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 62px system-ui, -apple-system, sans-serif';
  ctx.fillText(params.playerName.toUpperCase(), W / 2, 595);

  ctx.fillStyle = '#7DD3FC';
  ctx.font = '700 30px system-ui, -apple-system, sans-serif';
  const metaParts = [
    params.clubName,
    params.position || '',
    params.jersey ? `#${params.jersey}` : '',
  ].filter(Boolean);
  ctx.fillText(metaParts.join(' · '), W / 2, 645);

  // Big Score Box
  drawRoundedRect(ctx, 110, 695, W - 220, 235, 36);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#FBBF24';
  ctx.font = '900 118px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${params.note.toFixed(1)} / 10`, W / 2, 825);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  const fanLabel =
    params.totalFans > 0
      ? `Noté par ${params.totalFans.toLocaleString('fr-FR')} fan${params.totalFans > 1 ? 's' : ''} sur WeScore`
      : 'Note officielle WeScore';
  const evoLabel =
    params.evolutionDelta !== null
      ? `   ·   ${params.evolutionDelta >= 0 ? '🔺 +' : '🔻 '}${params.evolutionDelta.toFixed(1)}`
      : '';
  ctx.fillText(`${fanLabel}${evoLabel}`, W / 2, 888);

  // 3 FIFA-style bars
  const bars = [
    { label: 'Technique', value: params.techniqueAvg, color: '#38BDF8' },
    { label: 'Mental / Combativité', value: params.mentalAvg, color: '#FBBF24' },
    { label: 'Impact dans le match', value: params.impactAvg, color: '#34D399' },
  ];

  let barY = 985;
  for (const bar of bars) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '700 26px system-ui, -apple-system, sans-serif';
    ctx.fillText(bar.label, 120, barY);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${bar.value.toFixed(1)} / 10`, W - 120, barY);

    drawRoundedRect(ctx, 120, barY + 18, W - 240, 22, 11);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();

    const fillW = Math.max(40, ((W - 240) * Math.min(10, Math.max(0, bar.value))) / 10);
    drawRoundedRect(ctx, 120, barY + 18, fillW, 22, 11);
    ctx.fillStyle = bar.color;
    ctx.fill();

    barY += 92;
  }

  // Footer slogan
  ctx.textAlign = 'center';
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    params.isVerifiedPlayer
      ? '✓ Joueur Vérifié par WeScore · Note des fans en direct'
      : 'Note réelle des supporters · Partagez sur WeScore',
    W / 2,
    H - 78
  );

  return canvas.toDataURL('image/png');
}
