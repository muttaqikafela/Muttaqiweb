import { useEffect, useLayoutEffect, useRef } from 'react';

export interface InsetRect {
  t: number;
  r: number;
  b: number;
  l: number;
}

export interface LiquidIndicatorOptions {
  /** Border radius in px for the rounded inset pill */
  radius?: number;
  /** Leading edge duration in ms (video default: 240ms, power3.out) */
  leadDuration?: number;
  /** Trailing edge duration in ms (video default: 560ms, power3.inOut) */
  trailDuration?: number;
  /** Cross-axis edge duration in ms (video default: 400ms, power3.inOut) */
  crossDuration?: number;
}

const easeOutCubic = (x: number): number => 1 - Math.pow(1 - x, 3);

const easeInOutCubic = (x: number): number =>
  x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const formatInset = (rect: InsetRect, radius: number): string =>
  `inset(${rect.t.toFixed(2)}px ${rect.r.toFixed(2)}px ${rect.b.toFixed(2)}px ${rect.l.toFixed(2)}px round ${radius}px)`;

/**
 * Computes the inset of `target` relative to `container` (accounting for scroll).
 */
export function measureRelativeInset(
  container: HTMLElement,
  target: HTMLElement
): InsetRect {
  const cw = container.scrollWidth || container.clientWidth;
  const ch = container.scrollHeight || container.clientHeight;
  const cRect = container.getBoundingClientRect();
  const tRect = target.getBoundingClientRect();

  const left = tRect.left - cRect.left + container.scrollLeft;
  const top = tRect.top - cRect.top + container.scrollTop;
  const right = Math.max(0, cw - (left + tRect.width));
  const bottom = Math.max(0, ch - (top + tRect.height));

  return {
    t: Math.max(0, top),
    r: right,
    b: bottom,
    l: Math.max(0, left),
  };
}

/**
 * Elastic / liquid clip-path inset animation:
 * The leading edge moves first (power3.out, 240ms),
 * the trailing edge catches up smoothly (power3.inOut, 560ms),
 * cross-axis edges settle in parallel (power3.inOut, 400ms).
 * Returns a cancel function and tracks live interpolated rect via `onUpdate`.
 */
export function animateLiquidInset(
  el: HTMLElement,
  from: InsetRect,
  to: InsetRect,
  options: LiquidIndicatorOptions = {},
  onUpdate?: (current: InsetRect) => void
): () => void {
  const radius = options.radius ?? 12;
  const leadDuration = options.leadDuration ?? 240;
  const trailDuration = options.trailDuration ?? 560;
  const crossDuration = options.crossDuration ?? 400;

  if (prefersReducedMotion()) {
    el.style.clipPath = formatInset(to, radius);
    el.style.opacity = '1';
    onUpdate?.({ ...to });
    return () => {};
  }

  const vertical = Math.abs(to.t - from.t) > Math.abs(to.l - from.l);
  const fwd = vertical ? to.t > from.t : to.l > from.l;

  const [lead, trail]: [keyof InsetRect, keyof InsetRect] = vertical
    ? fwd
      ? ['b', 't']
      : ['t', 'b']
    : fwd
      ? ['r', 'l']
      : ['l', 'r'];

  const cross: [keyof InsetRect, keyof InsetRect] = vertical
    ? ['l', 'r']
    : ['t', 'b'];

  const start = performance.now();
  const totalDuration = Math.max(leadDuration, trailDuration, crossDuration);
  const current: InsetRect = { ...from };
  let rafId = 0;
  let cancelled = false;

  el.style.opacity = '1';
  el.style.clipPath = formatInset(current, radius);

  const tick = (now: number) => {
    if (cancelled) return;
    const elapsed = now - start;

    const pLead = easeOutCubic(clamp01(elapsed / leadDuration));
    const pTrail = easeInOutCubic(clamp01(elapsed / trailDuration));
    const pCross = easeInOutCubic(clamp01(elapsed / crossDuration));

    current[lead] = from[lead] + (to[lead] - from[lead]) * pLead;
    current[trail] = from[trail] + (to[trail] - from[trail]) * pTrail;
    current[cross[0]] =
      from[cross[0]] + (to[cross[0]] - from[cross[0]]) * pCross;
    current[cross[1]] =
      from[cross[1]] + (to[cross[1]] - from[cross[1]]) * pCross;

    el.style.clipPath = formatInset(current, radius);
    onUpdate?.({ ...current });

    if (elapsed < totalDuration) {
      rafId = requestAnimationFrame(tick);
    } else {
      el.style.clipPath = formatInset(to, radius);
      onUpdate?.({ ...to });
    }
  };

  rafId = requestAnimationFrame(tick);

  return () => {
    cancelled = true;
    if (rafId) cancelAnimationFrame(rafId);
  };
}

/**
 * Hook that drives a liquid `clip-path: inset(...)` active pill inside `containerRef`.
 * Mark the active child element with `data-liquid-active="true"`.
 * Render `<span ref={pillRef} aria-hidden="true" className="liquid-pill-bg ..." />` as a child of `containerRef`.
 */
export function useLiquidIndicator<T extends HTMLElement = HTMLDivElement>(
  activeKey: string | number | null | undefined,
  options: LiquidIndicatorOptions = {}
) {
  const containerRef = useRef<T | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const currentRectRef = useRef<InsetRect | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const prevKeyRef = useRef<string | number | null | undefined>(activeKey);

  const radius = options.radius ?? 12;
  const leadDuration = options.leadDuration ?? 240;
  const trailDuration = options.trailDuration ?? 560;
  const crossDuration = options.crossDuration ?? 400;

  useLayoutEffect(() => {
    const container = containerRef.current;
    const pill = pillRef.current;
    if (!container || !pill) return;

    const activeEl = container.querySelector<HTMLElement>(
      '[data-liquid-active="true"]'
    );

    if (!activeEl) {
      cancelRef.current?.();
      pill.style.opacity = '0';
      currentRectRef.current = null;
      prevKeyRef.current = activeKey;
      return;
    }

    // Ensure the pill spans the full scrollable area of horizontally scrollable containers
    if (container.scrollWidth > container.clientWidth) {
      pill.style.width = `${container.scrollWidth}px`;
    } else {
      pill.style.width = '';
    }

    const nextRect = measureRelativeInset(container, activeEl);
    const prevRect = currentRectRef.current;
    const keyChanged = prevKeyRef.current !== activeKey;
    prevKeyRef.current = activeKey;

    cancelRef.current?.();

    if (!prevRect || !keyChanged) {
      pill.style.clipPath = formatInset(nextRect, radius);
      pill.style.opacity = '1';
      currentRectRef.current = nextRect;
    } else {
      cancelRef.current = animateLiquidInset(
        pill,
        prevRect,
        nextRect,
        { radius, leadDuration, trailDuration, crossDuration },
        (live) => {
          currentRectRef.current = live;
        }
      );
    }

    return () => {
      cancelRef.current?.();
    };
  }, [activeKey, radius, leadDuration, trailDuration, crossDuration]);

  // Snap cleanly on container resize or font load
  useEffect(() => {
    const container = containerRef.current;
    const pill = pillRef.current;
    if (!container || !pill) return;

    const snap = () => {
      const activeEl = container.querySelector<HTMLElement>(
        '[data-liquid-active="true"]'
      );
      if (!activeEl) return;
      if (container.scrollWidth > container.clientWidth) {
        pill.style.width = `${container.scrollWidth}px`;
      } else {
        pill.style.width = '';
      }
      const next = measureRelativeInset(container, activeEl);
      pill.style.clipPath = formatInset(next, radius);
      pill.style.opacity = '1';
      currentRectRef.current = next;
    };

    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(snap) : null;
    ro?.observe(container);
    window.addEventListener('resize', snap);

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(snap).catch(() => {});
    }

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', snap);
    };
  }, [radius]);

  return { containerRef, pillRef };
}

/**
 * Lightweight IntersectionObserver scroll-reveal for `.motion-reveal` elements inside `rootRef`.
 */
export function useScrollReveal(
  rootRef: React.RefObject<HTMLElement | null>,
  deps: readonly unknown[] = []
) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const targets = Array.from(
      root.querySelectorAll<HTMLElement>('.motion-reveal')
    );
    if (targets.length === 0) return;

    if (
      prefersReducedMotion() ||
      typeof IntersectionObserver === 'undefined'
    ) {
      targets.forEach((el) => el.classList.add('is-revealed'));
      return;
    }

    const viewportH = window.innerHeight || 800;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            io.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -48px 0px', threshold: 0.06 }
    );

    targets.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < viewportH * 0.96) {
        el.classList.add('is-revealed');
      } else {
        io.observe(el);
      }
    });

    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
