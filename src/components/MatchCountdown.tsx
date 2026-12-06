import React, { useEffect, useState } from 'react';
import { Match } from '../types';
import {
  LiveFeedMatch,
  MatchTimingState,
  computeMatchTimingState,
  parseMatchTargetMs,
} from '../utils/liveMatchSync';

export { parseMatchTargetMs };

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

export function useSharedNowMs(enabled: boolean): number {
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!enabled) return;
    setNow(Date.now());
    return subscribeClock(setNow);
  }, [enabled]);

  return now;
}

export function useCoarseNowMs(enabled: boolean, intervalMs = 20_000): number {
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!enabled) return;
    setNow(Date.now());
    const timer = setInterval(() => {
      setNow(Date.now());
    }, intervalMs);
    return () => clearInterval(timer);
  }, [enabled, intervalMs]);

  return now;
}

export function useMatchTimingState(
  match: Pick<
    Match,
    'date' | 'time' | 'status' | 'isLive' | 'isPreMatch' | 'sport' | 'team1' | 'team2' | 'resolvedDate' | 'resolvedTime'
  >,
  liveFeed?: LiveFeedMatch[],
  enabled = true
): MatchTimingState {
  const nowMs = useSharedNowMs(enabled && match.status === 'pending');
  return computeMatchTimingState(match, nowMs, liveFeed);
}

export function formatCountdownLabel(
  match: Pick<
    Match,
    'date' | 'time' | 'status' | 'isLive' | 'isPreMatch' | 'sport' | 'team1' | 'team2' | 'resolvedDate' | 'resolvedTime'
  >,
  nowMs: number,
  options?: { demoLocked?: boolean; showResolvedDate?: boolean; liveFeed?: LiveFeedMatch[] }
): string {
  if (options?.demoLocked) return '--:--';

  const timing = computeMatchTimingState(match, nowMs, options?.liveFeed);
  if (timing.isFinished && options?.showResolvedDate === false) {
    return match.time;
  }
  return timing.displayClock;
}

interface MatchCountdownProps {
  match: Pick<
    Match,
    'date' | 'time' | 'status' | 'isLive' | 'isPreMatch' | 'sport' | 'team1' | 'team2' | 'resolvedDate' | 'resolvedTime'
  >;
  liveFeed?: LiveFeedMatch[];
  demoLocked?: boolean;
  showResolvedDate?: boolean;
  className?: string;
}

export function MatchCountdown({
  match,
  liveFeed,
  demoLocked = false,
  showResolvedDate = true,
  className = '',
}: MatchCountdownProps) {
  const isPending = match.status === 'pending' && !demoLocked;
  const nowMs = useSharedNowMs(isPending);

  if (demoLocked) {
    return <span className={`tabular-nums ${className}`}>--:--</span>;
  }

  const timing = computeMatchTimingState(match, nowMs, liveFeed);

  if (timing.phase === 'halftime') {
    return (
      <span
        className={`inline-flex items-center px-1.5 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/50 text-amber-300 font-black text-[10px] tracking-tight ${className}`}
      >
        Half-time
      </span>
    );
  }

  if (timing.phase === 'live') {
    return (
      <span className={`tabular-nums text-[#38BDF8] font-black ${className}`}>
        {timing.displayClock}
      </span>
    );
  }

  if (timing.phase === 'finished') {
    const label =
      showResolvedDate !== false && match.resolvedDate && match.resolvedTime
        ? `${match.resolvedDate} • ${match.resolvedTime}`
        : match.time;
    return <span className={`tabular-nums ${className}`}>{label}</span>;
  }

  return (
    <span className={`tabular-nums text-[#7DD3FC] font-bold ${className}`}>
      {timing.displayClock}
    </span>
  );
}
