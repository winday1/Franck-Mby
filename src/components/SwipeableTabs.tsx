import React, { useEffect, useRef } from 'react';

interface SwipeableTabsProps {
  tabs: readonly string[];
  currentTab: string;
  onTabChange: (tab: string) => void;
  children: React.ReactNode[];
  /** Indices of panes that manage their own internal scroll container */
  selfScrollingIndices?: number[];
}

interface GestureState {
  active: boolean;
  isMouse: boolean;
  startX: number;
  startY: number;
  startTime: number;
  width: number;
  direction: 'horizontal' | 'vertical' | null;
  currentDx: number;
}

const TRANSITION_CSS = 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)';

function shouldIgnoreSwipeStart(target: EventTarget | null, boundary: HTMLElement | null): boolean {
  let node = target as HTMLElement | null;
  while (node && node !== boundary) {
    const tag = node.tagName;
    if (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      tag === 'OPTION' ||
      node.dataset.noTabSwipe === 'true'
    ) {
      return true;
    }

    // Allow inner horizontal scrollables (e.g., sport filter pills, charts) to scroll horizontally without flipping tabs
    if (node.scrollWidth > node.clientWidth + 4) {
      const style = window.getComputedStyle(node);
      if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
        return true;
      }
    }

    node = node.parentElement;
  }
  return false;
}

export function SwipeableTabs({
  tabs,
  currentTab,
  onTabChange,
  children,
  selfScrollingIndices = [],
}: SwipeableTabsProps) {
  const activeIndex = Math.max(0, tabs.indexOf(currentTab));
  const containerRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const suppressNextClickRef = useRef(false);

  const gestureRef = useRef<GestureState>({
    active: false,
    isMouse: false,
    startX: 0,
    startY: 0,
    startTime: 0,
    width: 375,
    direction: null,
    currentDx: 0,
  });

  // Sync track position whenever activeIndex changes (e.g. from Navbar click, swipe, or deep action)
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    track.style.transition = TRANSITION_CSS;
    track.style.transform = `translate3d(-${activeIndex * 100}%, 0, 0)`;
  }, [activeIndex]);

  const beginGesture = (clientX: number, clientY: number, isMouse: boolean) => {
    const container = containerRef.current;
    gestureRef.current = {
      active: true,
      isMouse,
      startX: clientX,
      startY: clientY,
      startTime: Date.now(),
      width: container?.clientWidth || window.innerWidth || 375,
      direction: null,
      currentDx: 0,
    };
  };

  const moveGesture = (clientX: number, clientY: number) => {
    const g = gestureRef.current;
    if (!g.active) return;

    const dx = clientX - g.startX;
    const dy = clientY - g.startY;

    if (g.direction === null) {
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);
      if (absDx < 8 && absDy < 8) return;

      if (absDx > absDy * 1.15) {
        g.direction = 'horizontal';
        if (trackRef.current) {
          trackRef.current.style.transition = 'none';
        }
      } else {
        g.direction = 'vertical';
        g.active = false;
        return;
      }
    }

    if (g.direction !== 'horizontal') return;

    const isAtStartEdge = activeIndex === 0 && dx > 0;
    const isAtEndEdge = activeIndex === tabs.length - 1 && dx < 0;
    const effectiveDx = isAtStartEdge || isAtEndEdge ? dx * 0.25 : dx;

    g.currentDx = dx;

    if (trackRef.current) {
      trackRef.current.style.transform = `translate3d(calc(-${activeIndex * 100}% + ${effectiveDx}px), 0, 0)`;
    }
  };

  const finishGesture = () => {
    const g = gestureRef.current;
    if (!g.active) return;
    const wasHorizontal = g.direction === 'horizontal';
    const dx = g.currentDx;
    const dt = Math.max(1, Date.now() - g.startTime);
    const width = g.width;
    const wasMouse = g.isMouse;

    g.active = false;
    g.direction = null;
    g.currentDx = 0;

    if (!wasHorizontal) return;

    if (wasMouse && Math.abs(dx) > 14) {
      suppressNextClickRef.current = true;
      setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 80);
    }

    const velocity = dx / dt; // px per ms
    let targetIndex = activeIndex;

    if ((dx > width * 0.22 || (velocity > 0.3 && dx > 24)) && activeIndex > 0) {
      targetIndex = activeIndex - 1;
    } else if (
      (dx < -width * 0.22 || (velocity < -0.3 && dx < -24)) &&
      activeIndex < tabs.length - 1
    ) {
      targetIndex = activeIndex + 1;
    }

    if (trackRef.current) {
      trackRef.current.style.transition = TRANSITION_CSS;
      trackRef.current.style.transform = `translate3d(-${targetIndex * 100}%, 0, 0)`;
    }

    if (targetIndex !== activeIndex) {
      onTabChange(tabs[targetIndex]);
    }
  };

  // Touch handlers (native smooth 60fps mobile swipe)
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    if (shouldIgnoreSwipeStart(e.target, containerRef.current)) return;
    const t = e.touches[0];
    beginGesture(t.clientX, t.clientY, false);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!gestureRef.current.active || gestureRef.current.isMouse) return;
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    moveGesture(t.clientX, t.clientY);
  };

  const handleTouchEnd = () => {
    if (gestureRef.current.isMouse) return;
    finishGesture();
  };

  // Mouse drag handlers (desktop testing & trackpad drag)
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('button, a, input, textarea, select, label')) return;
    if (shouldIgnoreSwipeStart(e.target, containerRef.current)) return;
    beginGesture(e.clientX, e.clientY, true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!gestureRef.current.active || !gestureRef.current.isMouse) return;
    moveGesture(e.clientX, e.clientY);
  };

  const handleMouseUpOrLeave = () => {
    if (!gestureRef.current.active || !gestureRef.current.isMouse) return;
    finishGesture();
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressNextClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressNextClickRef.current = false;
    }
  };

  return (
    <div
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUpOrLeave}
      onMouseLeave={handleMouseUpOrLeave}
      onClickCapture={handleClickCapture}
      className="w-full h-full overflow-hidden relative"
      style={{ touchAction: 'pan-y' }}
    >
      <div
        ref={trackRef}
        className="flex w-full h-full will-change-transform"
        style={{
          transform: `translate3d(-${activeIndex * 100}%, 0, 0)`,
          transition: TRANSITION_CSS,
          backfaceVisibility: 'hidden',
        }}
      >
        {children.map((child, idx) => {
          const isSelfScrolling = selfScrollingIndices.includes(idx);
          return (
            <section
              key={tabs[idx] ?? idx}
              aria-hidden={idx !== activeIndex}
              className={
                isSelfScrolling
                  ? 'w-full h-full flex-shrink-0 overflow-hidden relative'
                  : 'w-full h-full flex-shrink-0 overflow-y-auto overscroll-y-contain scrollbar-none relative'
              }
            >
              {child}
            </section>
          );
        })}
      </div>
    </div>
  );
}
