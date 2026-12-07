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

// power3.out
const easeOutCubic = (x: number): number => 1 - Math.pow(1 - x, 3);

// power3.inOut
const easeInOutCubic = (x: number): number =>
  x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);

const isSameRect = (a: InsetRect, b: InsetRect): boolean =>
  Math.abs(a.t - b.t) < 0.5 &&
  Math.abs(a.r - b.r) < 0.5 &&
  Math.abs(a.b - b.b) < 0.5 &&
  Math.abs(a.l - b.l) < 0.5;

const formatInset = (rect: InsetRect, radius: number): string =>
  `inset(${rect.t.toFixed(2)}px ${rect.r.toFixed(2)}px ${rect.b.toFixed(2)}px ${rect.l.toFixed(2)}px round ${radius}px)`;

/**
 * Computes the inset of `target` relative to `container` (works cleanly for both
 * horizontal strips and vertical sidebars, even inside scrolled ancestors).
 */
export function measureRelativeInset(
  container: HTMLElement,
  target: HTMLElement
): InsetRect {
  const cw = container.offsetWidth || container.clientWidth;
  const ch = container.offsetHeight || container.clientHeight;
  const cRect = container.getBoundingClientRect();
  const tRect = target.getBoundingClientRect();

  const left = tRect.left - cRect.left + container.scrollLeft;
  const top = tRect.top - cRect.top + container.scrollTop;
  const width = tRect.width;
  const height = tRect.height;

  const fullW = Math.max(cw, container.scrollWidth);
  const fullH = Math.max(ch, container.scrollHeight);

  return {
    t: Math.max(0, top),
    r: Math.max(0, fullW - (left + width)),
    b: Math.max(0, fullH - (top + height)),
    l: Math.max(0, left),
  };
}

/**
 * Exact elastic / liquid clip-path inset animation from the reference video:
 *   // The leading edge goes first, the trailing edge catches up
 *   - lead edge:  power3.out   (240ms)
 *   - trail edge: power3.inOut (560ms)
 *   - cross axis: power3.inOut (400ms)
 * Supports both vertical (sidebar) and horizontal (tab bar) movement seamlessly.
 */
export function animateLiquidInset(
  el: HTMLElement,
  from: InsetRect,
  to: InsetRect,
  options: LiquidIndicatorOptions = {},
  onUpdate?: (current: InsetRect) => void,
  onDone?: () => void
): () => void {
  const radius = options.radius ?? 12;
  const leadDuration = options.leadDuration ?? 240;
  const trailDuration = options.trailDuration ?? 560;
  const crossDuration = options.crossDuration ?? 400;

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
  const st: InsetRect = { ...from };
  let rafId = 0;
  let cancelled = false;

  const paint = () => {
    const value = formatInset(st, radius);
    el.style.clipPath = value;
    el.style.setProperty('-webkit-clip-path', value);
  };

  el.style.opacity = '1';
  paint();

  const tick = (now: number) => {
    if (cancelled) return;
    const elapsed = Math.max(0, now - start);

    const pLead = easeOutCubic(clamp01(elapsed / leadDuration));
    const pTrail = easeInOutCubic(clamp01(elapsed / trailDuration));
    const pCross = easeInOutCubic(clamp01(elapsed / crossDuration));

    st[lead] = from[lead] + (to[lead] - from[lead]) * pLead;
    st[trail] = from[trail] + (to[trail] - from[trail]) * pTrail;
    st[cross[0]] = from[cross[0]] + (to[cross[0]] - from[cross[0]]) * pCross;
    st[cross[1]] = from[cross[1]] + (to[cross[1]] - from[cross[1]]) * pCross;

    paint();
    onUpdate?.({ ...st });

    if (elapsed < totalDuration) {
      rafId = requestAnimationFrame(tick);
    } else {
      st.t = to.t;
      st.r = to.r;
      st.b = to.b;
      st.l = to.l;
      paint();
      onUpdate?.({ ...to });
      onDone?.();
    }
  };

  rafId = requestAnimationFrame(tick);

  return () => {
    cancelled = true;
    if (rafId) cancelAnimationFrame(rafId);
  };
}

/**
 * React 19 StrictMode-safe hook that drives a liquid `clip-path: inset(...)` active pill
 * inside `containerRef`.
 *
 * Usage:
 * - Attach `ref={containerRef}` to a `relative` wrapper element.
 * - Render `<span ref={pillRef} aria-hidden="true" className="liquid-pill-bg ..." />` as its first child.
 * - Mark the active item with `data-liquid-active="true"` and give items `relative z-10`.
 */
export function useLiquidIndicator<T extends HTMLElement = HTMLDivElement>(
  activeKey: string | number | null | undefined,
  options: LiquidIndicatorOptions = {}
) {
  const containerRef = useRef<T | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const currentRectRef = useRef<InsetRect | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const isAnimatingRef = useRef<boolean>(false);

  const radius = options.radius ?? 12;
  const leadDuration = options.leadDuration ?? 240;
  const trailDuration = options.trailDuration ?? 560;
  const crossDuration = options.crossDuration ?? 400;

  useLayoutEffect(() => {
    const container = containerRef.current;
    const pill = pillRef.current;
    if (!container || !pill) return;

    // Ignore when container is hidden (e.g., display: none via responsive breakpoint)
    if (container.offsetWidth === 0 && container.offsetHeight === 0) {
      return;
    }

    const activeEl = container.querySelector<HTMLElement>(
      '[data-liquid-active="true"]'
    );

    if (!activeEl) {
      cancelRef.current?.();
      isAnimatingRef.current = false;
      pill.style.opacity = '0';
      currentRectRef.current = null;
      return;
    }

    const nextRect = measureRelativeInset(container, activeEl);
    const prevRect = currentRectRef.current;

    cancelRef.current?.();

    if (!prevRect || isSameRect(prevRect, nextRect)) {
      const value = formatInset(nextRect, radius);
      pill.style.clipPath = value;
      pill.style.setProperty('-webkit-clip-path', value);
      pill.style.opacity = '1';
      currentRectRef.current = nextRect;
      isAnimatingRef.current = false;
    } else {
      isAnimatingRef.current = true;
      cancelRef.current = animateLiquidInset(
        pill,
        prevRect,
        nextRect,
        { radius, leadDuration, trailDuration, crossDuration },
        (live) => {
          currentRectRef.current = live;
        },
        () => {
          isAnimatingRef.current = false;
        }
      );
    }

    return () => {
      cancelRef.current?.();
      isAnimatingRef.current = false;
    };
  }, [activeKey, radius, leadDuration, trailDuration, crossDuration]);

  // Snap cleanly on container resize or webfont load — NEVER interrupt an active animation!
  useEffect(() => {
    const container = containerRef.current;
    const pill = pillRef.current;
    if (!container || !pill) return;

    const snapIfIdle = () => {
      if (isAnimatingRef.current) return;
      if (container.offsetWidth === 0 && container.offsetHeight === 0) return;
      const activeEl = container.querySelector<HTMLElement>(
        '[data-liquid-active="true"]'
      );
      if (!activeEl) return;
      const next = measureRelativeInset(container, activeEl);
      const value = formatInset(next, radius);
      pill.style.clipPath = value;
      pill.style.setProperty('-webkit-clip-path', value);
      pill.style.opacity = '1';
      currentRectRef.current = next;
    };

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(snapIfIdle)
        : null;
    ro?.observe(container);
    window.addEventListener('resize', snapIfIdle);

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(snapIfIdle).catch(() => {});
    }

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', snapIfIdle);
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

    if (typeof IntersectionObserver === 'undefined') {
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
      { rootMargin: '0px 0px -40px 0px', threshold: 0.04 }
    );

    targets.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < viewportH * 0.94) {
        el.classList.add('is-revealed');
      } else {
        io.observe(el);
      }
    });

    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
