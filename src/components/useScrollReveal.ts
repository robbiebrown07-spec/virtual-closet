import { useEffect } from 'react';

/**
 * Observe-only NYT-editorial scroll choreography:
 * Reveals [data-reveal] modules and triggers [data-highlight] yellow sweeps
 * as they enter the viewport, strictly respecting prefers-reduced-motion.
 */
export function useScrollReveal(depKey: string): void {
  useEffect(() => {
    const nodes = Array.from(
      document.querySelectorAll<HTMLElement>('[data-reveal], [data-highlight]'),
    );
    if (nodes.length === 0) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || typeof IntersectionObserver === 'undefined') {
      for (const el of nodes) el.classList.add('is-visible');
      return;
    }

    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );

    for (const el of nodes) obs.observe(el);
    return () => obs.disconnect();
  }, [depKey]);
}
