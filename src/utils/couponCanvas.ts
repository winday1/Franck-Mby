import { Coupon, Match, formatSportWithEmoji, getCouponNumber } from '../types';
import { getInitials } from './logo';
import { isMatchDemoLocked } from './demo';

export interface CouponCanvasOptions {
  userIsVip: boolean;
  authorName?: string;
  showAuthor?: boolean;
  isDemo?: boolean;
  demoUnlockedIds?: Set<string>;
}

export interface GeneratedCouponImage {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  if (words.length === 0 || (words.length === 1 && !words[0])) return [''];

  const lines: string[] = [];
  let currentLine = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(testLine).width <= maxWidth) {
      currentLine = testLine;
    } else {
      if (currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        // Single long word truncation
        let truncated = word;
        while (truncated.length > 1 && ctx.measureText(`${truncated}…`).width > maxWidth) {
          truncated = truncated.slice(0, -1);
        }
        lines.push(`${truncated}…`);
        currentLine = '';
      }

      if (lines.length === maxLines) {
        break;
      }
    }
  }

  if (currentLine && lines.length < maxLines) {
    lines.push(currentLine);
  } else if (currentLine && lines.length === maxLines) {
    // Append ellipsis to last line if overflowed
    let last = lines[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[maxLines - 1] = last.endsWith('…') ? last : `${last}…`;
  }

  return lines;
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let result = text;
  while (result.length > 1 && ctx.measureText(`${result}…`).width > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result}…`;
}

function loadLocalLogo(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function getMatchTimeLabel(match: Match): string {
  if (match.status === 'won' || match.status === 'lost') {
    if (match.resolvedDate && match.resolvedTime) {
      return `FIN · ${match.resolvedDate} ${match.resolvedTime}`;
    }
    return `FIN · ${match.time}`;
  }
  if (match.isLive) {
    return 'EN DIRECT';
  }
  if (match.isPreMatch) {
    return `AVANT-MATCH · ${match.time}`;
  }
  return `${match.date} · ${match.time}`;
}

export async function renderCouponToCanvas(
  canvas: HTMLCanvasElement,
  coupon: Coupon,
  options: CouponCanvasOptions
): Promise<void> {
  const width = 1080;
  const paddingX = 56;
  const contentWidth = width - paddingX * 2;
  const matchCount = coupon.matches.length;

  const headerHeight = 148;
  const summarySectionHeight = options.showAuthor && options.authorName ? 276 : 236;
  const matchCardHeight = 166;
  const matchGap = 18;
  const matchesBlockHeight =
    matchCount > 0 ? matchCount * matchCardHeight + (matchCount - 1) * matchGap : 180;
  const footerHeight = 128;

  const computedHeight =
    headerHeight + summarySectionHeight + matchesBlockHeight + footerHeight + 60;
  const height = Math.max(920, computedHeight);

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Impossible d’initialiser le canevas HTML 2D.');
  }

  // 1. Background
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#09090B');
  bgGrad.addColorStop(0.5, '#111114');
  bgGrad.addColorStop(1, '#09090B');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle top-left & bottom-right ambient glows
  const topGlow = ctx.createRadialGradient(140, 110, 10, 140, 110, 440);
  topGlow.addColorStop(0, 'rgba(255, 45, 0, 0.22)');
  topGlow.addColorStop(1, 'rgba(255, 45, 0, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, width, height);

  const bottomGlow = ctx.createRadialGradient(width - 140, height - 120, 10, width - 140, height - 120, 460);
  bottomGlow.addColorStop(0, 'rgba(255, 122, 0, 0.18)');
  bottomGlow.addColorStop(1, 'rgba(255, 122, 0, 0)');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative grid pattern
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < width; gx += 72) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = 0; gy < height; gy += 72) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }

  // Top gradient accent bar
  const accentGrad = ctx.createLinearGradient(0, 0, width, 0);
  accentGrad.addColorStop(0, '#FF2D00');
  accentGrad.addColorStop(1, '#FF7A00');
  ctx.fillStyle = accentGrad;
  ctx.fillRect(0, 0, width, 14);

  // 2. Header Brand
  let y = 52;
  const logoImg = await loadLocalLogo('/assets/aistudio/IMG-20261130-WA1460_cdd03570.jpg');
  const logoSize = 76;

  ctx.save();
  drawRoundedRect(ctx, paddingX, y, logoSize, logoSize, 20);
  ctx.clip();
  if (logoImg) {
    ctx.drawImage(logoImg, paddingX, y, logoSize, logoSize);
  } else {
    ctx.fillStyle = accentGrad;
    ctx.fillRect(paddingX, y, logoSize, logoSize);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 34px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WD', paddingX + logoSize / 2, y + logoSize / 2 + 2);
  }
  ctx.restore();

  // Logo border
  ctx.strokeStyle = 'rgba(255, 122, 0, 0.6)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, paddingX, y, logoSize, logoSize, 20);
  ctx.stroke();

  // Brand title & subtitle
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 38px system-ui, -apple-system, sans-serif';
  ctx.fillText('WinDay', paddingX + logoSize + 20, y + 6);

  ctx.fillStyle = '#FF7A00';
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(`SYNTHÈSE DU COUPON · Coupon Nº${getCouponNumber(coupon)}`, paddingX + logoSize + 20, y + 50);

  // Header right badges (date + overall coupon state)
  const wonCount = coupon.matches.filter((m) => m.status === 'won').length;
  const lostCount = coupon.matches.filter((m) => m.status === 'lost').length;
  const allWon = matchCount > 0 && wonCount === matchCount;
  const hasLost = lostCount > 0;

  const statusLabel = allWon ? 'COUPON GAGNANT' : hasLost ? 'COUPON TERMINÉ' : 'TICKET COMBINÉ';
  const statusBg = allWon
    ? 'rgba(0, 200, 83, 0.16)'
    : hasLost
    ? 'rgba(239, 68, 68, 0.16)'
    : 'rgba(255, 122, 0, 0.16)';
  const statusBorder = allWon
    ? 'rgba(0, 200, 83, 0.55)'
    : hasLost
    ? 'rgba(239, 68, 68, 0.55)'
    : 'rgba(255, 122, 0, 0.55)';
  const statusColor = allWon ? '#00E676' : hasLost ? '#F87171' : '#FF8A00';

  ctx.font = '800 18px system-ui, -apple-system, sans-serif';
  const badgeTextW = ctx.measureText(statusLabel).width;
  const badgeW = badgeTextW + 36;
  const badgeH = 40;
  const badgeX = width - paddingX - badgeW;

  ctx.fillStyle = statusBg;
  ctx.strokeStyle = statusBorder;
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, badgeX, y + 4, badgeW, badgeH, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = statusColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(statusLabel, badgeX + badgeW / 2, y + 4 + badgeH / 2 + 1);

  ctx.fillStyle = '#A1A1AA';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(`Publié le ${coupon.createdAt}`, width - paddingX, y + 54);

  // Divider line
  y += logoSize + 30;
  ctx.strokeStyle = '#27272A';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(paddingX, y);
  ctx.lineTo(width - paddingX, y);
  ctx.stroke();

  // 3. Coupon Title & KPI Summary
  y += 28;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 36px system-ui, -apple-system, sans-serif';
  const titleLines = wrapTextLines(ctx, coupon.title, contentWidth, 2);
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, paddingX, y + idx * 44);
  });
  y += titleLines.length * 44 + 10;

  if (options.showAuthor && options.authorName) {
    ctx.fillStyle = '#A1A1AA';
    ctx.font = '600 20px system-ui, -apple-system, sans-serif';
    const authorText = options.userIsVip
      ? `Partagé par ${options.authorName} · Membre VIP`
      : `Partagé par ${options.authorName}`;
    ctx.fillText(authorText, paddingX, y);
    y += 34;
  }

  y += 10;
  const totalPoints =
    coupon.totalPoints ?? coupon.matches.reduce((sum, m) => sum + (Number(m.points) || 0), 0);

  const kpiGap = 18;
  const kpiWidth = (contentWidth - kpiGap * 2) / 3;
  const kpiHeight = 104;

  const kpis = [
    {
      label: matchCount > 0 ? 'SÉLECTIONS' : 'BOOKMAKER',
      value:
        matchCount > 0
          ? `${matchCount} Match${matchCount > 1 ? 's' : ''}`
          : coupon.bookmaker || 'Code Pari',
      color: '#FFFFFF',
      highlight: false,
    },
    {
      label: coupon.bookingCode ? 'CODE DE PARI' : 'TOTAL POINTS',
      value: coupon.bookingCode
        ? coupon.isVip && !options.userIsVip
          ? 'VIP'
          : coupon.bookingCode
        : `${totalPoints} pts`,
      color: '#FF7A00',
      highlight: false,
    },
    {
      label: 'COTE TOTALE',
      value: coupon.totalOdds,
      color: '#FFFFFF',
      highlight: true,
    },
  ];

  kpis.forEach((kpi, index) => {
    const kx = paddingX + index * (kpiWidth + kpiGap);
    if (kpi.highlight) {
      const kpiGrad = ctx.createLinearGradient(kx, y, kx + kpiWidth, y + kpiHeight);
      kpiGrad.addColorStop(0, 'rgba(255, 45, 0, 0.25)');
      kpiGrad.addColorStop(1, 'rgba(255, 122, 0, 0.22)');
      ctx.fillStyle = kpiGrad;
      ctx.strokeStyle = 'rgba(255, 122, 0, 0.65)';
    } else {
      ctx.fillStyle = '#18181B';
      ctx.strokeStyle = '#27272A';
    }
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, kx, y, kpiWidth, kpiHeight, 20);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = kpi.highlight ? '#FFB26B' : '#A1A1AA';
    ctx.font = '700 17px system-ui, -apple-system, sans-serif';
    ctx.fillText(kpi.label, kx + 22, y + 20);

    ctx.fillStyle = kpi.color;
    ctx.font = '900 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateText(ctx, kpi.value, kpiWidth - 44), kx + 22, y + 48);
  });

  // 4. Match Cards or Code-Only Banner
  y += kpiHeight + 28;

  if (matchCount === 0) {
    const codeCardH = 166;
    ctx.fillStyle = '#161619';
    ctx.strokeStyle = 'rgba(255, 122, 0, 0.5)';
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, paddingX, y, contentWidth, codeCardH, 22);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FF7A00';
    ctx.font = '800 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `CODE DE PARI · ${(coupon.bookmaker || 'WINDAY').toUpperCase()}`,
      width / 2,
      y + 44
    );

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 44px system-ui, -apple-system, sans-serif';
    const shownCode =
      coupon.isVip && !options.userIsVip
        ? 'RÉSERVÉ VIP'
        : coupon.bookingCode || `Coupon Nº${getCouponNumber(coupon)}`;
    ctx.fillText(truncateText(ctx, shownCode, contentWidth - 80), width / 2, y + 102);

    if (coupon.description) {
      ctx.fillStyle = '#A1A1AA';
      ctx.font = '600 17px system-ui, -apple-system, sans-serif';
      ctx.fillText(truncateText(ctx, coupon.description, contentWidth - 80), width / 2, y + 142);
    }
  }

  coupon.matches.forEach((match, idx) => {
    const cy = y + idx * (matchCardHeight + matchGap);
    const demoLocked = isMatchDemoLocked(
      match,
      Boolean(options.isDemo),
      options.demoUnlockedIds || new Set<string>()
    );
    const isLocked = demoLocked || (match.isVip && !options.userIsVip);
    const isWon = match.status === 'won';
    const isLost = match.status === 'lost';

    // Card container
    ctx.fillStyle = '#161619';
    ctx.strokeStyle = isWon
      ? 'rgba(0, 200, 83, 0.45)'
      : isLost
      ? 'rgba(239, 68, 68, 0.45)'
      : '#27272A';
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, paddingX, cy, contentWidth, matchCardHeight, 22);
    ctx.fill();
    ctx.stroke();

    // Left accent strip inside match card
    ctx.save();
    drawRoundedRect(ctx, paddingX, cy, 8, matchCardHeight, 4);
    ctx.fillStyle = isWon ? '#00C853' : isLost ? '#EF4444' : accentGrad;
    ctx.fill();
    ctx.restore();

    // Top row: Sport + League + Time/Status Pill
    const innerX = paddingX + 28;
    const metaY = cy + 20;

    const timeLabel = getMatchTimeLabel(match);
    ctx.font = '800 16px system-ui, -apple-system, sans-serif';
    const timePillW = ctx.measureText(timeLabel).width + 24;
    const timePillH = 30;

    ctx.fillStyle =
      match.isLive && match.status === 'pending'
        ? 'rgba(255, 45, 0, 0.2)'
        : 'rgba(39, 39, 42, 0.9)';
    ctx.strokeStyle =
      match.isLive && match.status === 'pending' ? 'rgba(255, 45, 0, 0.6)' : '#3F3F46';
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, innerX, metaY, timePillW, timePillH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = match.isLive && match.status === 'pending' ? '#FF5232' : '#E4E4E7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(timeLabel, innerX + timePillW / 2, metaY + timePillH / 2 + 1);

    // Sport · League text
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#A1A1AA';
    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    const leagueText = `${formatSportWithEmoji(match.sport)} · ${match.league}`;
    const leagueX = innerX + timePillW + 14;
    const maxLeagueW = contentWidth - (leagueX - paddingX) - 180;
    ctx.fillText(truncateText(ctx, leagueText, Math.max(120, maxLeagueW)), leagueX, metaY + 15);

    // Match Result / VIP tag on top-right
    if (isWon || isLost) {
      const resLabel = isWon ? 'GAGNÉ' : 'PERDU';
      const resW = 104;
      const resX = paddingX + contentWidth - 24 - resW;
      ctx.fillStyle = isWon ? 'rgba(0, 200, 83, 0.18)' : 'rgba(239, 68, 68, 0.18)';
      ctx.strokeStyle = isWon ? '#00C853' : '#EF4444';
      ctx.lineWidth = 1;
      drawRoundedRect(ctx, resX, metaY, resW, timePillH, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isWon ? '#00E676' : '#F87171';
      ctx.font = '800 15px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(resLabel, resX + resW / 2, metaY + timePillH / 2 + 1);
    } else if (match.isVip) {
      const vipW = 74;
      const vipX = paddingX + contentWidth - 24 - vipW;
      ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
      ctx.lineWidth = 1;
      drawRoundedRect(ctx, vipX, metaY, vipW, timePillH, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FBBF24';
      ctx.font = '800 15px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('VIP', vipX + vipW / 2, metaY + timePillH / 2 + 1);
    }

    // Middle / Bottom Section inside card: Teams + Pick/Odds/Points
    const teamsY = cy + 72;
    const badgeCircleR = 24;

    // Team 1 badge
    const t1CenterX = innerX + badgeCircleR;
    const t1CenterY = teamsY + badgeCircleR;
    ctx.fillStyle = accentGrad;
    ctx.beginPath();
    ctx.arc(t1CenterX, t1CenterY, badgeCircleR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 16px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getInitials(match.team1), t1CenterX, t1CenterY + 1);

    // Team names block
    const rightBlockW = 280;
    const namesX = t1CenterX + badgeCircleR + 16;
    const maxTeamsTextW = contentWidth - (namesX - paddingX) - rightBlockW - 24;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 25px system-ui, -apple-system, sans-serif';
    const matchupLine = demoLocked
      ? 'Match verrouillé (Compte requis)'
      : `${match.team1}  vs  ${match.team2}`;
    ctx.fillText(truncateText(ctx, matchupLine, maxTeamsTextW), namesX, teamsY + 14);

    // Sub-line: score or initials summary
    ctx.fillStyle = '#A1A1AA';
    ctx.font = '600 17px system-ui, -apple-system, sans-serif';
    const subInfo =
      demoLocked
        ? 'Créez un compte pour débloquer'
        : !isLocked && match.score && match.score !== 'À venir'
        ? `${match.isPreMatch && match.status === 'pending' ? 'Score exact' : 'Score'} : ${match.score}`
        : `${getInitials(match.team1)} vs ${getInitials(match.team2)}`;
    ctx.fillText(truncateText(ctx, subInfo, maxTeamsTextW), namesX, teamsY + 46);

    // Right Block: Pick badge + Odds + Points
    const pickText = demoLocked
      ? 'COMPTE REQUIS'
      : isLocked
      ? 'PRONOSTIC VIP'
      : match.prediction || match.score;
    const pickBoxW = 246;
    const pickBoxH = 44;
    const pickBoxX = paddingX + contentWidth - 24 - pickBoxW;
    const pickBoxY = cy + 68;

    if (isLocked) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)';
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, pickBoxX, pickBoxY, pickBoxW, pickBoxH, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FCA5A5';
    } else {
      ctx.fillStyle = accentGrad;
      drawRoundedRect(ctx, pickBoxX, pickBoxY, pickBoxW, pickBoxH, 12);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
    }

    ctx.font = '800 20px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      truncateText(ctx, pickText, pickBoxW - 24),
      pickBoxX + pickBoxW / 2,
      pickBoxY + pickBoxH / 2 + 1
    );

    // Odds + Points below pick badge
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    const metaRightX = pickBoxX + pickBoxW;
    const metaRightY = pickBoxY + pickBoxH + 10;

    if (match.points !== undefined && match.points > 0) {
      ctx.fillStyle = '#FF7A00';
      ctx.font = '800 18px system-ui, -apple-system, sans-serif';
      const ptsStr = `+${match.points} pts`;
      const ptsW = ctx.measureText(ptsStr).width;
      ctx.fillText(ptsStr, metaRightX, metaRightY);

      ctx.fillStyle = '#D4D4D8';
      ctx.font = '700 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Cote ${match.odds}  ·`, metaRightX - ptsW - 10, metaRightY);
    } else {
      ctx.fillStyle = '#D4D4D8';
      ctx.font = '700 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Cote ${match.odds}`, metaRightX, metaRightY);
    }
  });

  // 5. Footer Banner
  const footerY = height - footerHeight;
  ctx.fillStyle = '#121215';
  ctx.strokeStyle = '#27272A';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, paddingX, footerY, contentWidth, 84, 20);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('WinDay · Pronostics & Combinés', paddingX + 26, footerY + 18);

  ctx.fillStyle = '#A1A1AA';
  ctx.font = '600 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('Image générée pour partage sur les réseaux sociaux', paddingX + 26, footerY + 48);

  const footerBadgeText = `Cote ${coupon.totalOdds} · ${totalPoints} pts`;
  ctx.font = '800 20px system-ui, -apple-system, sans-serif';
  const fBadgeW = ctx.measureText(footerBadgeText).width + 36;
  const fBadgeH = 44;
  const fBadgeX = paddingX + contentWidth - 22 - fBadgeW;
  const fBadgeY = footerY + 20;

  ctx.fillStyle = accentGrad;
  drawRoundedRect(ctx, fBadgeX, fBadgeY, fBadgeW, fBadgeH, 12);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(footerBadgeText, fBadgeX + fBadgeW / 2, fBadgeY + fBadgeH / 2 + 1);
}

export async function generateCouponImage(
  coupon: Coupon,
  options: CouponCanvasOptions,
  targetCanvas?: HTMLCanvasElement | null
): Promise<GeneratedCouponImage> {
  const canvas = targetCanvas || document.createElement('canvas');
  await renderCouponToCanvas(canvas, coupon, options);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) {
        resolve(result);
      } else {
        reject(new Error('Impossible de convertir le canevas en image PNG.'));
      }
    }, 'image/png');
  });

  return {
    dataUrl,
    blob,
    width: canvas.width,
    height: canvas.height,
  };
}

export function downloadCouponImage(dataUrl: string, couponTitle: string): void {
  const safeSlug = couponTitle
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `winday-coupon-${safeSlug || 'prono'}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function copyCouponImageToClipboard(blob: Blob): Promise<boolean> {
  try {
    if (
      typeof ClipboardItem !== 'undefined' &&
      navigator.clipboard &&
      navigator.clipboard.write
    ) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function nativeShareCouponImage(
  blob: Blob,
  coupon: Coupon
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (typeof navigator === 'undefined' || !navigator.share) {
    return 'unsupported';
  }

  const file = new File([blob], `winday-coupon-${coupon.id}.png`, { type: 'image/png' });
  const totalPts =
    coupon.totalPoints ?? coupon.matches.reduce((sum, m) => sum + (Number(m.points) || 0), 0);

  const shareData: ShareData = {
    title: `WinDay - ${coupon.title}`,
    text: `Coupon WinDay : ${coupon.title} · Cote Totale ${coupon.totalOdds} (${totalPts} pts)`,
    files: [file],
  };

  if (navigator.canShare && !navigator.canShare({ files: [file] })) {
    return 'unsupported';
  }

  try {
    await navigator.share(shareData);
    return 'shared';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}
