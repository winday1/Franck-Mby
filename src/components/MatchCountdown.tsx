import React, { useEffect, useState } from 'react';
import { Match } from '../types';

// Single shared 1-second clock across all mounted countdowns
let currentNowMs = Date.now();
let sharedTimer: ReturnType<typeof setInterval> | null = null;
const clockListeners = new Set<(now: number) => void>();

function subscribeClock(listener: (now: number) => void): () => void {
  clockListeners.add(listener);
  if (!sharedTimer) {
    currentNowMs = Date.now();
    sharedTimer = setInterval(() => {
      currentNowMs = Date.now();
      clockListeners.forEach((cb) => cb(currentNowMs));
    }, 1000);
  }
  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size === 0 && sharedTimer) {
      clearInterval(sharedTimer);
      sharedTimer = null;
    }
  };
}

function useSharedNowMs(enabled: boolean): number {
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!enabled) return;
    setNow(Date.now());
    return subscribeClock(setNow);
  }, [enabled]);

  return now;
}

export function parseMatchTargetMs(dateStr?: string, timeStr?: string): number | null {
  if (!dateStr || !timeStr) return null;

  let y = 0;
  let m = 0;
  let d = 0;

  const isoMatch = dateStr.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const frMatch = dateStr.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);

  if (isoMatch) {
    y = Number(isoMatch[1]);
    m = Number(isoMatch[2]);
    d = Number(isoMatch[3]);
  } else if (frMatch) {
    d = Number(frMatch[1]);
    m = Number(frMatch[2]);
    y = Number(frMatch[3]);
  } else {
    return null;
  }

  const timeMatch = timeStr.trim().match(/^(\d{1,2})\s*[:hH]\s*(\d{2})(?:\s*[:]\s*(\d{2}))?$/);
  if (!timeMatch) return null;

  const hh = Number(timeMatch[1]);
  const mm = Number(timeMatch[2]);
  const ss = timeMatch[3] ? Number(timeMatch[3]) : 0;

  if (
    !Number.isFinite(y) ||
    !Number.isFinite(m) ||
    !Number.isFinite(d) ||
    !Number.isFinite(hh) ||
    !Number.isFinite(mm) ||
    hh > 23 ||
    mm > 59
  ) {
    return null;
  }

  const target = new Date(y, m - 1, d, hh, mm, ss, 0).getTime();
  return Number.isNaN(target) ? null : target;
}

export function formatCountdownLabel(
  match: Pick<Match, 'date' | 'time' | 'status' | 'isLive' | 'resolvedDate' | 'resolvedTime'>,
  nowMs: number,
  options?: { demoLocked?: boolean; showResolvedDate?: boolean }
): string {
  if (options?.demoLocked) return '--:--';

  const isFinished = match.status === 'won' || match.status === 'lost';
  if (isFinished) {
    if (options?.showResolvedDate !== false && match.resolvedDate && match.resolvedTime) {
      return `${match.resolvedDate} • ${match.resolvedTime}`;
    }
    return match.time;
  }

  const targetMs = parseMatchTargetMs(match.date, match.time);
  if (targetMs === null) {
    return match.time;
  }

  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return match.isLive ? 'En cours' : '00:00';
  }

  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const pad = (n: number) => String(n).padStart(2, '0');

  if (days > 0) {
    return `${days}j ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

interface MatchCountdownProps {
  match: Pick<Match, 'date' | 'time' | 'status' | 'isLive' | 'resolvedDate' | 'resolvedTime'>;
  demoLocked?: boolean;
  showResolvedDate?: boolean;
  className?: string;
}

export function MatchCountdown({
  match,
  demoLocked = false,
  showResolvedDate = true,
  className = '',
}: MatchCountdownProps) {
  const isPending = match.status === 'pending' && !demoLocked;
  const nowMs = useSharedNowMs(isPending);
  const label = formatCountdownLabel(match, nowMs, {
    demoLocked,
    showResolvedDate,
  });

  const isFinished = match.status === 'won' || match.status === 'lost';
  const isUrgentCountdown = isPending && label !== match.time && label !== '00:00';

  return (
    <span
      className={`tabular-nums ${
        demoLocked || isFinished
          ? ''
          : isUrgentCountdown
          ? 'text-[#FF7A00] font-bold'
          : ''
      } ${className}`}
    >
      {label}
    </span>
  );
}
