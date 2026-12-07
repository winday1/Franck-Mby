import React, { useEffect, useRef, useState } from 'react';

export function usePageSkeleton(
  isExternalLoading = false,
  isActive = true,
  initialRevealMs = 260,
  resetKey?: string | number | boolean | null
): boolean {
  const [isInitialDelay, setIsInitialDelay] = useState<boolean>(Boolean(isActive));
  const revealedForKeyRef = useRef<string | number | boolean | null | undefined>(undefined);
  const hasRevealedOnceRef = useRef(false);

  useEffect(() => {
    if (!isActive) return;

    const keyChanged = resetKey !== undefined && resetKey !== revealedForKeyRef.current;
    if (hasRevealedOnceRef.current && !keyChanged) {
      setIsInitialDelay(false);
      return;
    }

    hasRevealedOnceRef.current = true;
    revealedForKeyRef.current = resetKey;
    setIsInitialDelay(true);

    const timer = setTimeout(() => {
      setIsInitialDelay(false);
    }, initialRevealMs);

    return () => clearTimeout(timer);
  }, [isActive, initialRevealMs, resetKey]);

  return Boolean(isExternalLoading || isInitialDelay);
}

export function MatchListSkeleton({
  theme = 'light',
  cards = 4,
  groups = 2,
}: {
  theme?: 'light' | 'dark';
  cards?: number;
  groups?: number;
}) {
  const barCls = theme === 'dark' ? 'wescore-skeleton-dark' : 'wescore-skeleton';
  const cardCls =
    theme === 'dark'
      ? 'bg-[#121216]/85 border border-white/12'
      : 'bg-white border border-slate-200 shadow-sm';
  const headerCls =
    theme === 'dark'
      ? 'bg-zinc-900/75 border border-white/12'
      : 'bg-slate-50 border border-slate-200/80';
  const dividerCls = theme === 'dark' ? 'border-white/10' : 'border-slate-100';

  const cardsPerGroup = Math.max(1, Math.ceil(cards / Math.max(1, groups)));

  return (
    <div className="space-y-4" aria-busy="true" aria-label="Chargement des matchs">
      {Array.from({ length: groups }).map((_, gIdx) => (
        <div key={`sk-grp-${gIdx}`} className="space-y-2.5">
          <div className={`w-full h-[42px] px-3 rounded-xl flex items-center justify-between ${headerCls}`}>
            <div className="flex items-center space-x-2">
              <div className={`w-5 h-5 rounded-full ${barCls}`} />
              <div className={`h-3 w-32 rounded-md ${barCls}`} />
            </div>
            <div className={`h-3 w-6 rounded-md ${barCls}`} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {Array.from({ length: cardsPerGroup }).map((__, cIdx) => (
              <div
                key={`sk-card-${gIdx}-${cIdx}`}
                className={`p-3.5 rounded-2xl space-y-3 ${cardCls}`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <div className={`w-4 h-4 rounded-full ${barCls}`} />
                    <div className={`h-2.5 w-24 rounded ${barCls}`} />
                  </div>
                  <div className={`h-2.5 w-14 rounded ${barCls}`} />
                </div>

                <div className="flex items-center justify-between gap-2 py-1">
                  <div className="flex items-center space-x-2 w-[38%]">
                    <div className={`w-9 h-9 rounded-full shrink-0 ${barCls}`} />
                    <div className="space-y-1.5 flex-1">
                      <div className={`h-3 w-full rounded ${barCls}`} />
                      <div className={`h-2 w-2/3 rounded ${barCls}`} />
                    </div>
                  </div>

                  <div className={`h-8 w-14 rounded-xl shrink-0 ${barCls}`} />

                  <div className="flex items-center justify-end space-x-2 w-[38%]">
                    <div className="space-y-1.5 flex-1 flex flex-col items-end">
                      <div className={`h-3 w-full rounded ${barCls}`} />
                      <div className={`h-2 w-2/3 rounded ${barCls}`} />
                    </div>
                    <div className={`w-9 h-9 rounded-full shrink-0 ${barCls}`} />
                  </div>
                </div>

                <div className={`flex items-center justify-between pt-2.5 border-t ${dividerCls}`}>
                  <div className={`h-2.5 w-24 rounded ${barCls}`} />
                  <div className={`h-6 w-16 rounded-lg ${barCls}`} />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function HomeTabSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Chargement de l'accueil">
      {/* Live Ticker Strip Skeleton */}
      <div className="flex items-center space-x-2 overflow-hidden">
        {[0, 1, 2].map((i) => (
          <div
            key={`sk-tick-${i}`}
            className="h-9 w-44 rounded-xl bg-slate-50 border border-slate-200 px-3 flex items-center space-x-2 shrink-0"
          >
            <div className="w-2 h-2 rounded-full wescore-skeleton" />
            <div className="h-2.5 w-28 rounded wescore-skeleton" />
          </div>
        ))}
      </div>

      {/* Featured Match Banner Skeleton */}
      <div className="p-4 rounded-2xl border border-slate-200 bg-white shadow-sm space-y-3">
        <div className="flex justify-between items-center">
          <div className="h-3 w-36 rounded wescore-skeleton" />
          <div className="h-3 w-16 rounded wescore-skeleton" />
        </div>
        <div className="flex items-center justify-between py-2">
          <div className="flex flex-col items-center space-y-2 w-1/3">
            <div className="w-12 h-12 rounded-full wescore-skeleton" />
            <div className="h-3 w-20 rounded wescore-skeleton" />
          </div>
          <div className="h-10 w-16 rounded-xl wescore-skeleton" />
          <div className="flex flex-col items-center space-y-2 w-1/3">
            <div className="w-12 h-12 rounded-full wescore-skeleton" />
            <div className="h-3 w-20 rounded wescore-skeleton" />
          </div>
        </div>
        <div className="h-3 w-full rounded wescore-skeleton" />
      </div>

      <MatchListSkeleton theme="light" cards={4} groups={2} />
    </div>
  );
}

export function VestiaireSkeleton({ includeStories = true }: { includeStories?: boolean }) {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Chargement du vestiaire">
      {includeStories && (
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <div className="h-3 w-28 rounded wescore-skeleton" />
            <div className="h-2.5 w-32 rounded wescore-skeleton" />
          </div>
          <div className="flex items-start space-x-3.5 overflow-hidden pb-1">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={`sk-story-${i}`} className="flex flex-col items-center w-[72px] shrink-0 space-y-1.5">
                <div className="w-16 h-16 rounded-full wescore-skeleton" />
                <div className="h-2.5 w-12 rounded wescore-skeleton" />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {[0, 1, 2, 3, 4, 5].map((idx) => (
          <div
            key={`sk-vest-${idx}`}
            className="p-3.5 rounded-2xl bg-white border border-slate-200 flex items-center justify-between gap-3"
          >
            <div className="flex items-center space-x-3 min-w-0 flex-1">
              <div className="w-14 h-14 rounded-full shrink-0 wescore-skeleton" />
              <div className="space-y-2 flex-1 min-w-0">
                <div className="h-3.5 w-32 rounded wescore-skeleton" />
                <div className="h-2.5 w-40 rounded wescore-skeleton" />
                <div className="h-2 w-28 rounded wescore-skeleton" />
              </div>
            </div>
            <div className="h-9 w-20 rounded-xl shrink-0 wescore-skeleton" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChatTabSkeleton({
  mode = 'messages',
}: {
  mode?: 'messages' | 'matchs' | 'tribune';
}) {
  if (mode === 'matchs') {
    return (
      <div className="space-y-2.5" aria-busy="true" aria-label="Chargement des salons de matchs">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={`sk-chat-m-${i}`}
            className="w-full bg-white/95 border border-slate-200 rounded-2xl p-3 space-y-2.5"
          >
            <div className="flex justify-between items-center">
              <div className="h-2.5 w-28 rounded wescore-skeleton" />
              <div className="h-2.5 w-14 rounded wescore-skeleton" />
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="w-7 h-7 rounded-full wescore-skeleton" />
                <div className="h-3 w-24 rounded wescore-skeleton" />
              </div>
              <div className="h-5 w-12 rounded-lg wescore-skeleton" />
              <div className="flex items-center space-x-2">
                <div className="h-3 w-24 rounded wescore-skeleton" />
                <div className="w-7 h-7 rounded-full wescore-skeleton" />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (mode === 'tribune') {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Chargement de la tribune">
        {[0, 1, 2].map((i) => (
          <div
            key={`sk-trib-${i}`}
            className="bg-white/95 border border-slate-200 rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="h-3 w-28 rounded wescore-skeleton" />
              <div className="h-3 w-16 rounded wescore-skeleton" />
            </div>
            <div className="h-12 w-full rounded-xl wescore-skeleton" />
            <div className="flex space-x-2">
              <div className="h-8 flex-1 rounded-xl wescore-skeleton" />
              <div className="h-8 flex-1 rounded-xl wescore-skeleton" />
              <div className="h-8 flex-1 rounded-xl wescore-skeleton" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4" aria-busy="true" aria-label="Chargement des discussions">
      <div className="flex items-start space-x-3.5 overflow-hidden py-1">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={`sk-chat-av-${i}`} className="flex flex-col items-center space-y-1.5 w-16 shrink-0">
            <div className="w-14 h-14 rounded-full wescore-skeleton" />
            <div className="h-2.5 w-12 rounded wescore-skeleton" />
          </div>
        ))}
      </div>

      <div className="space-y-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={`sk-conv-${i}`}
            className="w-full flex items-center space-x-3 p-2.5 rounded-2xl bg-white/85 border border-slate-100"
          >
            <div className="w-12 h-12 rounded-full shrink-0 wescore-skeleton" />
            <div className="flex-1 space-y-2">
              <div className="flex justify-between">
                <div className="h-3.5 w-32 rounded wescore-skeleton" />
                <div className="h-2.5 w-12 rounded wescore-skeleton" />
              </div>
              <div className="h-2.5 w-4/5 rounded wescore-skeleton" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProfileTabSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Chargement du profil">
      {/* User Hero Card Skeleton */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 flex flex-col items-center space-y-3 shadow-sm">
        <div className="w-20 h-20 rounded-full wescore-skeleton" />
        <div className="h-4 w-40 rounded wescore-skeleton" />
        <div className="h-3 w-32 rounded wescore-skeleton" />
        <div className="h-6 w-44 rounded-full wescore-skeleton" />
      </div>

      {/* Notifications Settings Skeleton */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-sm">
        <div className="flex justify-between items-center">
          <div className="h-3.5 w-40 rounded wescore-skeleton" />
          <div className="h-6 w-24 rounded-full wescore-skeleton" />
        </div>
        <div className="h-12 w-full rounded-xl wescore-skeleton" />
        {[0, 1, 2].map((i) => (
          <div key={`sk-pref-${i}`} className="flex items-center justify-between py-1">
            <div className="space-y-1.5 flex-1 pr-4">
              <div className="h-3 w-44 rounded wescore-skeleton" />
              <div className="h-2.5 w-60 rounded wescore-skeleton" />
            </div>
            <div className="w-11 h-6 rounded-full wescore-skeleton shrink-0" />
          </div>
        ))}
      </div>

      {/* Performance Chart Card Skeleton */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-sm">
        <div className="flex justify-between items-center">
          <div className="h-3.5 w-44 rounded wescore-skeleton" />
          <div className="h-5 w-14 rounded wescore-skeleton" />
        </div>
        <div className="h-40 w-full flex items-end justify-between gap-2 px-2 pt-4">
          {[55, 80, 45, 92, 65, 74, 88].map((h, i) => (
            <div
              key={`sk-bar-${i}`}
              className="flex-1 rounded-t-lg wescore-skeleton"
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function MatchDetailSkeleton() {
  return (
    <div className="space-y-4 pb-10" aria-busy="true" aria-label="Chargement du match">
      <div className="h-52 w-full rounded-2xl wescore-skeleton-dark border border-white/10" />
      <div className="h-12 w-full rounded-2xl wescore-skeleton-dark border border-white/10" />
      <div className="p-4 sm:p-5 rounded-2xl border border-white/[0.08] bg-[#121215] space-y-3">
        <div className="h-3.5 w-36 rounded wescore-skeleton-dark" />
        <div className="h-36 w-full rounded-xl wescore-skeleton-dark" />
      </div>
      <div className="p-4 sm:p-5 rounded-2xl border border-white/[0.08] bg-[#121215] space-y-3">
        <div className="h-3.5 w-40 rounded wescore-skeleton-dark" />
        {[0, 1, 2].map((i) => (
          <div key={`sk-md-row-${i}`} className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-full wescore-skeleton-dark shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3 w-32 rounded wescore-skeleton-dark" />
              <div className="h-2.5 w-full rounded wescore-skeleton-dark" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LiveCenterSkeleton({
  tab = 'scores',
}: {
  tab?: 'scores' | 'streaming' | 'gameday';
}) {
  if (tab === 'streaming') {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Chargement des chaînes TV">
        <div className="h-44 w-full rounded-2xl wescore-skeleton-dark border border-white/10" />
        {[0, 1, 2, 3].map((i) => (
          <div
            key={`sk-tv-${i}`}
            className="p-3 rounded-2xl bg-[#161616] border border-zinc-800 flex items-center justify-between gap-3"
          >
            <div className="flex items-center space-x-3 flex-1">
              <div className="w-10 h-10 rounded-xl wescore-skeleton-dark shrink-0" />
              <div className="space-y-1.5 flex-1">
                <div className="h-3 w-36 rounded wescore-skeleton-dark" />
                <div className="h-2.5 w-24 rounded wescore-skeleton-dark" />
              </div>
            </div>
            <div className="h-8 w-20 rounded-xl wescore-skeleton-dark shrink-0" />
          </div>
        ))}
      </div>
    );
  }

  if (tab === 'gameday') {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Chargement du calendrier">
        {[0, 1, 2].map((i) => (
          <div
            key={`sk-gd-${i}`}
            className="p-3.5 rounded-2xl bg-[#161616] border border-zinc-800 space-y-2.5"
          >
            <div className="flex justify-between">
              <div className="h-3.5 w-44 rounded wescore-skeleton-dark" />
              <div className="h-4 w-16 rounded wescore-skeleton-dark" />
            </div>
            <div className="h-2.5 w-32 rounded wescore-skeleton-dark" />
            <div className="h-2.5 w-52 rounded wescore-skeleton-dark" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3" aria-busy="true" aria-label="Chargement des scores live">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={`sk-live-${i}`}
          className="p-3.5 rounded-2xl bg-[#161616] border border-zinc-800 space-y-3"
        >
          <div className="flex justify-between items-center">
            <div className="h-2.5 w-28 rounded wescore-skeleton-dark" />
            <div className="h-2.5 w-14 rounded wescore-skeleton-dark" />
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 w-[38%]">
              <div className="w-8 h-8 rounded-full wescore-skeleton-dark shrink-0" />
              <div className="h-3 w-24 rounded wescore-skeleton-dark" />
            </div>
            <div className="h-7 w-14 rounded-xl wescore-skeleton-dark" />
            <div className="flex items-center justify-end space-x-2 w-[38%]">
              <div className="h-3 w-24 rounded wescore-skeleton-dark" />
              <div className="w-8 h-8 rounded-full wescore-skeleton-dark shrink-0" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function EntityProfileSkeleton({ theme = 'light' }: { theme?: 'light' | 'dark' }) {
  const isDark = theme === 'dark';
  const barCls = isDark ? 'wescore-skeleton-dark' : 'wescore-skeleton';
  const cardCls = isDark
    ? 'bg-[#111827] border border-white/10'
    : 'bg-white border border-slate-200 shadow-sm';
  const heroCls = isDark
    ? 'bg-[#0F2442] border border-amber-400/30 shadow-2xl'
    : 'bg-white border border-slate-200 shadow-sm';

  return (
    <div className="space-y-4" aria-busy="true" aria-label="Chargement du profil">
      <div className={`rounded-3xl p-5 flex items-center space-x-4 ${heroCls}`}>
        <div className={`w-20 h-20 rounded-full shrink-0 ${barCls}`} />
        <div className="space-y-2 flex-1">
          <div className={`h-4 w-40 rounded ${barCls}`} />
          <div className={`h-3 w-28 rounded ${barCls}`} />
          <div className={`h-6 w-32 rounded-xl ${barCls}`} />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <div key={`sk-ep-kpi-${i}`} className={`h-20 rounded-2xl p-3 space-y-2 ${cardCls}`}>
            <div className={`h-2.5 w-16 rounded ${barCls}`} />
            <div className={`h-5 w-12 rounded ${barCls}`} />
          </div>
        ))}
      </div>

      <div className={`rounded-2xl p-4 space-y-3 ${cardCls}`}>
        <div className={`h-3.5 w-36 rounded ${barCls}`} />
        {[0, 1, 2].map((i) => (
          <div key={`sk-ep-row-${i}`} className={`h-12 w-full rounded-xl ${barCls}`} />
        ))}
      </div>
    </div>
  );
}

export function NotificationsSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Chargement des notifications">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={`sk-notif-${i}`}
          className="p-3.5 rounded-2xl border border-zinc-800 bg-[#1A1A1A] flex items-start space-x-3"
        >
          <div className="w-11 h-11 rounded-xl wescore-skeleton-dark shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="flex justify-between">
              <div className="h-3 w-28 rounded wescore-skeleton-dark" />
              <div className="h-2.5 w-12 rounded wescore-skeleton-dark" />
            </div>
            <div className="h-3 w-full rounded wescore-skeleton-dark" />
            <div className="h-2.5 w-2/3 rounded wescore-skeleton-dark" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DirectoryModalSkeleton() {
  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="Chargement de l'annuaire">
      {[0, 1, 2, 3, 4].map((i) => (
        <div
          key={`sk-dir-${i}`}
          className="p-3 rounded-2xl border border-slate-200 bg-white flex items-center justify-between gap-3"
        >
          <div className="flex items-center space-x-3 flex-1">
            <div className="w-11 h-11 rounded-full wescore-skeleton shrink-0" />
            <div className="space-y-1.5 flex-1">
              <div className="h-3.5 w-32 rounded wescore-skeleton" />
              <div className="h-2.5 w-24 rounded wescore-skeleton" />
            </div>
          </div>
          <div className="h-7 w-14 rounded-xl wescore-skeleton shrink-0" />
        </div>
      ))}
    </div>
  );
}
