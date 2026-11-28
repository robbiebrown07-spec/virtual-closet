import { useEffect, useState } from 'react';

export function useCountUp(target: number, durationMs = 520): number {
  const [value, setValue] = useState(target);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let raf = 0;
    const start = performance.now();
    const effDuration = reduced ? 0 : durationMs;

    const tick = (now: number) => {
      if (effDuration <= 0) {
        setValue(target);
        return;
      }
      const elapsed = now - start;
      const t = Math.min(1, elapsed / effDuration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);

  return value;
}
